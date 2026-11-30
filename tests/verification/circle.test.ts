// Stage 3: circular boundary (major bulkhead). Proposal 03 §5.5: B11, V-C2, V-C3, V-C4,
// V-E2E3 (hand checks with chords), plus conservation, crossing logic, short-chord warning,
// controlled errors and the v2 → v3 project-file migration.
import { describe, it, expect } from 'vitest';
import { runCalculation, type CalcResult } from '../../src/engine/run';
import { chord, stripArea, buildLayout, GeometryError } from '../../src/engine/geometry';
import { exampleMajorBulkhead } from '../../src/engine/example';
import { parseProject } from '../../src/engine/project';
import { reportDocument } from '../../src/report/report';
import { fmt } from '../../src/engine/record';
import type { ProjectInputs } from '../../src/engine/types';
import { TOL, expectRel, expectSig } from './tolerances';

const R = 3500;
const clone = (x: ProjectInputs): ProjectInputs => JSON.parse(JSON.stringify(x));
const allAuditsPass = (r: CalcResult) => {
  expect(r.status === 'PASS' || r.status === 'FAIL', `status ${r.status}: ${JSON.stringify(r.inputErrors)}`).toBe(true);
  for (const a of r.audits) expect(a.pass, a.title).toBe(true);
};
/** One-level circle: stiffeners only. */
const oneLevel = (): ProjectInputs => {
  const e = exampleMajorBulkhead();
  e.girders = null;
  return e;
};

/** Independent route for EQ-31 (V-C3): composite Simpson in θ with d = R sin θ, so the
 *  integrand 2√(R² − d²) dd = 2R² cos²θ dθ is smooth even at the circle edge. */
function stripAreaNumeric(Rr: number, d1: number, d2: number, n = 2000): number {
  const t1 = Math.asin(Math.max(-1, Math.min(1, d1 / Rr)));
  const t2 = Math.asin(Math.max(-1, Math.min(1, d2 / Rr)));
  const h = (t2 - t1) / n;
  const f = (t: number) => 2 * Rr * Rr * Math.cos(t) ** 2;
  let s = f(t1) + f(t2);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(t1 + i * h);
  return (s * h) / 3;
}

describe('B11 chord of a circular boundary (class G/Q/X)', () => {
  it('seed values: d = 0 → 7000.000; 1500 → 6324.555; 3000 → 3605.551', () => {
    expectSig(chord(R, 0), 7000.0, 7);
    expectSig(chord(R, 1500), 6324.555, 7);
    expectSig(chord(R, 3000), 3605.551, 7);
  });
  it('d = R (degenerate) and d > R give a controlled error, not 0 or NaN', () => {
    expect(() => chord(R, R)).toThrow(GeometryError);
    expect(() => chord(R, 3600)).toThrow(GeometryError);
    expect(() => chord(R, -3600)).toThrow(GeometryError);
  });
  it('V-C4: c(d) = c(−d) and c decreases monotonically with |d|', () => {
    let prev = Infinity;
    for (let d = 0; d < R; d += 125) {
      expect(chord(R, -d)).toBe(chord(R, d));
      expect(chord(R, d)).toBeLessThan(prev);
      prev = chord(R, d);
    }
  });
  it('engine spans use the chord, not the diameter (A-10)', () => {
    const lay = buildLayout(exampleMajorBulkhead());
    for (const sl of lay.stiffeners) expectRel(sl.span, chord(R, sl.pos), TOL.T0);
    for (const gl of lay.girders) expectRel(gl.span, chord(R, gl.pos), TOL.T0);
    expect(lay.stiffeners[0]!.span).toBeLessThan(2 * R);
  });
});

describe('V-C3 strip area (EQ-31) against independent numerical integration (class G, T0′)', () => {
  const cases: [number, number][] = [
    [-300, 300],
    [2700, 3250],
    [3250, 3500],
    [-3500, -3100],
    [1000, 1001],
  ];
  for (const [d1, d2] of cases)
    it(`${d1} to ${d2} mm`, () => {
      expectRel(stripArea(R, d1, d2), stripAreaNumeric(R, d1, d2), TOL.T0p);
    });
  it('whole circle = πR²; half circle = πR²/2', () => {
    expectRel(stripArea(R, -R, R), Math.PI * R * R, TOL.T0);
    expectRel(stripArea(R, 0, R), (Math.PI * R * R) / 2, TOL.T0);
  });
});

describe('V-C2 Σ strip areas + outer segments = πR² (class G/Q, T3)', () => {
  const layouts: [string, (e: ProjectInputs) => void][] = [
    ['stiffener on centre line, s = 600', () => {}],
    ['centre line between stiffeners', (e) => ((e.boundary as { stiffenerOnCentreline: boolean }).stiffenerOnCentreline = false)],
    ['R not a multiple of s (s = 700, R = 3333)', (e) => {
      e.stiffeners.spacing_mm = 700;
      (e.boundary as { radius_mm: number }).radius_mm = 3333;
    }],
  ];
  for (const [name, mutate] of layouts)
    it(name, () => {
      const e = oneLevel();
      mutate(e);
      const lay = buildLayout(e);
      const sum = lay.stiffeners.reduce((a, s) => a + s.strip!.area, 0) + lay.edge.areaLo + lay.edge.areaHi;
      expectRel(sum, Math.PI * lay.R! ** 2, TOL.T3);
      const r = runCalculation(e);
      allAuditsPass(r);
      expect(r.audits.find((a) => a.id === 'AUD-04')!.title).toContain('πR²');
    });
  it('stiffeners are symmetric about the centre line', () => {
    for (const on of [true, false]) {
      const e = oneLevel();
      (e.boundary as { stiffenerOnCentreline: boolean }).stiffenerOnCentreline = on;
      const xs = buildLayout(e).stiffeners.map((s) => s.pos);
      xs.forEach((x, i) => expect(x).toBeCloseTo(-xs[xs.length - 1 - i]!, 9));
      expect(xs.includes(0)).toBe(on);
    }
  });
});

describe('V-E2E3 hand check, one level, centre stiffener (class M/Q, T0′)', () => {
  // Independent hand calculation: strip −300…+300 mm; A by numerical integration; c = 2R;
  // simply supported: w = pA/c, R_A = wc/2, M_max = wc²/8 (Roark 7th Table 8.1 case 2e).
  const e = oneLevel();
  const r = runCalculation(e);
  const p = 0.1;
  const A = stripAreaNumeric(R, -300, 300);
  const c = 2 * R;
  const w = (p * A) / c;
  const m = r.members.find((mm) => mm.stiffeners.includes(6))!;
  it('stiffener 6 is on the centre line with chord 2R', () => {
    expect(r.layout!.stiffeners[5]!.pos).toBe(0);
    expectRel(m.sol.L, c, TOL.T0);
  });
  it('line load, reactions and midspan moment', () => {
    expectRel((m.loads[0] as { w: number }).w, w, TOL.T0p);
    expectRel(m.sol.RA, (w * c) / 2, TOL.T0p);
    expectRel(m.sol.Mmax.value, (w * c * c) / 8, TOL.T0p);
  });
  it('symmetric stiffeners (±x) form one group with identical results', () => {
    const pair = r.members.find((mm) => mm.stiffeners.includes(1))!;
    expect(pair.stiffeners).toEqual([1, 11]);
  });
});

describe('Conservation against p·πR² (class Q, T3)', () => {
  const cases: [string, (e: ProjectInputs) => void][] = [
    ['one level', (e) => (e.girders = null)],
    ['two levels, continuous', () => {}],
    ['two levels, hinged', (e) => (e.girders!.stiffenerConnection = 'hinged')],
    ['two levels, fixed ends everywhere', (e) => {
      e.stiffeners.endCondition = 'FF';
      e.girders!.endCondition = 'FF';
    }],
    ['centre line between stiffeners, three girders', (e) => {
      (e.boundary as { stiffenerOnCentreline: boolean }).stiffenerOnCentreline = false;
      e.girders!.positions_mm = [-2000, 0, 2000];
    }],
  ];
  for (const [name, mutate] of cases)
    it(name, () => {
      const e = exampleMajorBulkhead();
      mutate(e);
      const r = runCalculation(e);
      allAuditsPass(r);
      expectRel(r.ledger[0]!.value_N, 0.1 * Math.PI * R * R, TOL.T3);
      const toHull = r.ledger.filter((l) => l.label.includes('hull')).reduce((a, l) => a + l.value_N, 0);
      expectRel(toHull, r.ledger[0]!.value_N, TOL.T3);
    });
  it('with equipment on a stiffener, on the plating (inner and outer strips) and on a girder', () => {
    const e = exampleMajorBulkhead();
    e.memberLoads = [{ kind: 'point', stiffener: 3, P_N: 20_000, x_mm: 2000, factor: 1.5, label: 'Pump' }];
    e.plateLoads = [{ P_N: 30_000, x1_mm: 2700, x2_mm: 3300, y1_mm: -500, y2_mm: 500, factor: 1.2, label: 'Skid' }];
    e.girderLoads = [{ kind: 'point', girder: 2, P_N: 15_000, x_mm: 1000, factor: 1, label: 'Bracket' }];
    const r = runCalculation(e);
    allAuditsPass(r);
    expectRel(r.ledger[0]!.value_N, 0.1 * Math.PI * R * R + 30_000 + 36_000 + 15_000, TOL.T3);
    // Footprint over the outer segment (x > 3250): 50 mm of 600 mm goes straight to the hull.
    expectRel(r.edgeLoad_N - 0.1 * (r.layout!.edge.areaLo + r.layout!.edge.areaHi), 36_000 * (50 / 600), TOL.T0);
  });
});

describe('Two levels on a circle: crossings and Method A hand check (class Q/M)', () => {
  it('a girder near the hull is crossed only by stiffeners whose chords reach it (EQ-32)', () => {
    const e = exampleMajorBulkhead();
    e.girders!.positions_mm = [0, 3300];
    const lay = buildLayout(e);
    const half = Math.sqrt(R * R - 3300 * 3300); // 1166 mm
    const g = lay.girders[1]!;
    expectRel(g.span, 2 * half, TOL.T0);
    expect(g.crossings.map((c) => lay.members[c]!.name)).toEqual(["Vertical stiffener 5", "Vertical stiffener 6", "Vertical stiffener 7"]); // x = −600, 0, 600
    expect(lay.stiffeners[0]!.crossings.map((c) => lay.members[c]!.name)).toEqual(["Horizontal girder 1"]);
    allAuditsPass(runCalculation(e));
  });
  it('a girder crossed by no stiffener is reported (EQ-W15) and the run stays valid', () => {
    const e = exampleMajorBulkhead();
    (e.boundary as { stiffenerOnCentreline: boolean }).stiffenerOnCentreline = false;
    e.girders!.positions_mm = [0, 3490];
    const r = runCalculation(e);
    allAuditsPass(r);
    expect(r.layout!.girders[1]!.crossings).toEqual([]);
    expect(r.warnings.some((w) => w.id === 'EQ-W15' && w.target === 'Horizontal girder 2')).toBe(true);
  });
  it('Method A, hinged stiffeners: girder load = Σ w_k (l_below + l_above)/2 from chords', () => {
    const e = exampleMajorBulkhead();
    e.girders!.stiffenerConnection = 'hinged';
    const r = runCalculation(e);
    // Hand: each stiffener is a chain of SS spans; girder at y = −1200 takes half of the span below and above.
    let expected = 0;
    for (const sl of r.layout!.stiffeners) {
      const half = Math.sqrt(R * R - sl.pos * sl.pos);
      const w = (0.1 * stripAreaNumeric(R, sl.strip!.lo, sl.strip!.hi)) / (2 * half);
      expected += (w * ((-1200 + half) + 2400)) / 2;
    }
    expectRel(r.comparison!.girderLoads[0]!.A, expected, TOL.T0p);
    expectRel(r.comparison!.girderLoads[1]!.A, expected, TOL.T0p);
  });
  it('Method B tends to Method A as the girders become rigid', () => {
    const e = exampleMajorBulkhead();
    e.girders!.section = { type: 'T', hw_mm: 4000, tw_mm: 80, bf_mm: 1500, tf_mm: 150 };
    const r = runCalculation(e);
    allAuditsPass(r);
    for (const c of r.comparison!.girderLoads) expectRel(c.B, c.A, 2e-3);
  });
});

describe('EQ-W6 short chord near the boundary (class S)', () => {
  it('outer stiffener chord < 2 s raises the applicability warning and qualifies the verdict', () => {
    const e = oneLevel();
    e.stiffeners.spacing_mm = 1150; // outer stiffener at x = 3450: c = 1179 mm < 2300 mm
    e.criteria = { fBending: 100, fShear: 100, fPlate: 100, memberDeflectionRatio: 1, plateDeflectionRatio: null };
    const r = runCalculation(e);
    allAuditsPass(r);
    const w = r.warnings.find((x) => x.id === 'EQ-W6')!;
    expect(w.kind).toBe('applicability');
    expect(w.target).toContain('Vertical stiffeners 1, 7');
    expect(r.verdict).toContain('OUTSIDE VALIDATED RANGE');
  });
  it('the example has no short-chord warning', () => {
    expect(runCalculation(exampleMajorBulkhead()).warnings.some((x) => x.id === 'EQ-W6')).toBe(false);
  });
});

describe('Controlled errors for circular geometry (B14, class X)', () => {
  const cases: [string, (e: ProjectInputs) => void][] = [
    ['girder offset |y| = R (chord would be zero)', (e) => (e.girders!.positions_mm = [0, 3500])],
    ['girder offset |y| > R', (e) => (e.girders!.positions_mm = [-3600])],
    ['zero radius', (e) => ((e.boundary as { radius_mm: number }).radius_mm = 0)],
    ['half spacing ≥ R with the centre line between stiffeners', (e) => {
      (e.boundary as { stiffenerOnCentreline: boolean }).stiffenerOnCentreline = false;
      e.stiffeners.spacing_mm = 7000;
    }],
    ['point load beyond the chord of stiffener 1 (3606 mm)', (e) => (e.memberLoads = [{ kind: 'point', stiffener: 1, P_N: 1, x_mm: 4000, factor: 1 }])],
    ['girder load beyond the girder chord', (e) => (e.girderLoads = [{ kind: 'point', girder: 1, P_N: 1, x_mm: 7000, factor: 1 }])],
    ['footprint corner outside the circle', (e) => (e.plateLoads = [{ P_N: 1, x1_mm: 3000, x2_mm: 3400, y1_mm: 1000, y2_mm: 1500, factor: 1 }])],
    ['footprint beyond the end of a stiffener it loads', (e) => (e.plateLoads = [{ P_N: 1, x1_mm: 2900, x2_mm: 3100, y1_mm: 1700, y2_mm: 1850, factor: 1 }])],
    ['major bulkhead with a rectangular boundary', (e) => (e.boundary = { shape: 'rectangle', width_mm: 3000, span_mm: 2000 })],
  ];
  for (const [name, mutate] of cases)
    it(name, () => {
      const e = clone(exampleMajorBulkhead());
      mutate(e);
      const r = runCalculation(e);
      expect(r.status).toBe('INPUT ERROR');
      expect(r.inputErrors.length).toBeGreaterThan(0);
      expect(r.checks).toHaveLength(0);
    });
});

describe('V-U2 fault injection on a circular run (class S)', () => {
  for (const id of ['AUD-01', 'AUD-04', 'AUD-05'])
    it(id, () => {
      const r = runCalculation(exampleMajorBulkhead(), { faultInject: id });
      expect(r.status).toBe('CALCULATION INVALID');
      expect(r.governing).toBeNull();
    });
});

describe('V-R1/V-R2 report for a major bulkhead', () => {
  const r = runCalculation(exampleMajorBulkhead());
  const html = reportDocument(r, new Date('2026-11-26T12:00:00Z'));
  it('every step result and check appears as formatted from the record', () => {
    for (const g of r.groups) for (const s of g.steps) if (s.result) expect(html).toContain(fmt(s.result.value));
    for (const c of r.checks) expect(html).toContain(fmt(c.U, 3));
  });
  it('states the circular geometry, the chord table and the circle idealisations', () => {
    expect(html).toContain('Major bulkhead, circular boundary');
    expect(html).toContain('Member geometry (circular boundary');
    for (const sl of r.layout!.stiffeners) expect(html).toContain(fmt(sl.span, 5));
    for (const id of ['P-18', 'P-19', 'P-20', 'EQ-30', 'EQ-31', 'EQ-33']) expect(html).toContain(id);
  });
});

describe('V-R3 migration of a frozen schema-v2 project file', () => {
  // Frozen fixture: a v2 file exactly as Stage 2 (v0.2.0) saved it (B12b geometry). Do not edit.
  const v2 = `{
  "format": "grillage-tool-project",
  "schemaVersion": 2,
  "savedWith": "0.2.0",
  "savedAt": "2026-11-25T23:00:00.000Z",
  "inputs": {
    "structureType": "minorBulkhead",
    "title": "Frozen v2 fixture",
    "panel": { "width_mm": 3000, "span_mm": 2000 },
    "plate": { "t_mm": 8, "edgeCondition": "clamped" },
    "material": { "E_MPa": 200000, "nu": 0.3, "rho_kg_m3": 7850, "sigmaY_MPa": 355 },
    "pressure": { "value": 100, "unit": "kPa", "side": "plate" },
    "stiffeners": {
      "spacing_mm": 500, "endCondition": "SS",
      "section": { "type": "T", "hw_mm": 150, "tw_mm": 8, "bf_mm": 60, "tf_mm": 10 },
      "effectiveBreadth": { "method": "faulkner" }
    },
    "memberLoads": [],
    "girders": {
      "positions_mm": [1000], "endCondition": "SS",
      "section": { "type": "T", "hw_mm": 350, "tw_mm": 10, "bf_mm": 150, "tf_mm": 15 },
      "effectiveBreadth": { "method": "faulkner" }, "stiffenerConnection": "continuous"
    },
    "girderLoads": [],
    "plateLoads": [],
    "criteria": { "fBending": 0.8, "fShear": 0.8, "fPlate": 0.8, "memberDeflectionRatio": 250, "plateDeflectionRatio": null }
  },
  "notes": ""
}`;
  it('loads, is migrated from v2 to a rectangular boundary, and reproduces B12b', () => {
    const r = parseProject(v2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(2);
    expect(r.inputs.boundary).toEqual({ shape: 'rectangle', width_mm: 3000, span_mm: 2000 });
    expect('panel' in r.inputs).toBe(false);
    const c = runCalculation(r.inputs);
    allAuditsPass(c);
    expectRel(c.comparison!.girderLoads[0]!.A, 312_500, TOL.T0p);
  });
  it('a major bulkhead round-trips through save and load', async () => {
    const { serialiseProject } = await import('../../src/engine/project');
    const inp = exampleMajorBulkhead();
    const back = parseProject(serialiseProject(inp));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.inputs).toEqual(inp);
  });
});

describe('Crossings at the hull (EQ-W16, class S)', () => {
  it('a girder meeting a stiffener within 1 mm of the hull is not connected to it, and this is reported', () => {
    const e = exampleMajorBulkhead();
    e.girders!.positions_mm = [Math.sqrt(R * R - 3000 * 3000) - 0.5];
    const r = runCalculation(e);
    allAuditsPass(r);
    expect(r.layout!.droppedCrossings).toEqual([{ a: 'Vertical stiffener 1', b: 'Horizontal girder 1' }, { a: 'Vertical stiffener 11', b: 'Horizontal girder 1' }]);
    expect(r.layout!.stiffeners[0]!.crossings).toEqual([]);
    expect(r.warnings.filter((w) => w.id === 'EQ-W16')).toHaveLength(2);
  });
});
