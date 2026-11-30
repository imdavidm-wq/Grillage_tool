// Transverse stiffeners as a third member family (proposal 03 V-H3: three-level path on a
// rectangle, to separate the hierarchy from the circle), the load-sharing alternative, the
// circular three-level example, and the v3 → v4 project-file migration.
import { describe, it, expect } from 'vitest';
import { runCalculation, type CalcResult } from '../../src/engine/run';
import { transversePositions, buildLayout } from '../../src/engine/geometry';
import { exampleWithGirder, exampleMajorBulkheadThreeLevel, exampleMajorBulkhead } from '../../src/engine/example';
import { parseProject, serialiseProject } from '../../src/engine/project';
import { reportDocument } from '../../src/report/report';
import type { ProjectInputs } from '../../src/engine/types';
import { TOL, expectRel } from './tolerances';

const allAuditsPass = (r: CalcResult) => {
  expect(r.status === 'PASS' || r.status === 'FAIL', `status ${r.status}: ${JSON.stringify(r.inputErrors)}`).toBe(true);
  for (const a of r.audits) expect(a.pass, a.title).toBe(true);
};

/** Invented rectangle 3000 × 2000, girder at y = 1000, stiffeners at x = 750, 1500, 2250,
 *  transverses at spacing ≤ 400 → two per bay at y = 333.3, 666.7, 1333.3, 1666.7; p = 0.1 MPa. */
function rect3(connection: 'continuous' | 'intercostal' = 'continuous'): ProjectInputs {
  const e = exampleWithGirder();
  e.stiffeners.spacing_mm = 750;
  e.transverses = {
    spacing_mm: 400,
    endCondition: 'SS',
    section: { type: 'T', hw_mm: 120, tw_mm: 8, bf_mm: 60, tf_mm: 10 },
    effectiveBreadth: { method: 'faulkner' },
    connection,
  };
  e.plateSpansTo = 'transverses';
  return e;
}

const p = 0.1;
const sT = 1000 / 3; // transverse (and girder) strip width
const w = p * sT; // line load on a transverse, N/mm
const l = 750; // transverse span between stiffeners

describe('Transverse positions: each bay divided equally (class S)', () => {
  it('rectangle with a girder at mid-height, spacing ≤ 400', () => {
    const ys = transversePositions(rect3());
    [1000 / 3, 2000 / 3, 4000 / 3, 5000 / 3].forEach((y, i) => expectRel(ys[i]!, y, TOL.T0));
    expect(ys).toHaveLength(4);
  });
  it('circle: bays run to the hull at ±R', () => {
    const ys = transversePositions(exampleMajorBulkheadThreeLevel());
    // girders at ±1200: outer bays 2300 → 4 parts of 575; middle bay 2400 → 4 parts of 600
    expect(ys).toHaveLength(9);
    expectRel(ys[0]!, -3500 + 575, TOL.T0);
    expectRel(ys[4]!, 0, TOL.T0, 1);
  });
});

describe('V-H3 three-level series path on a rectangle: hand check of Method A (class Q/M)', () => {
  const r = runCalculation(rect3());
  const lay = r.layout!;
  it('all audits pass; levels are transverses → stiffeners → girders', () => {
    allAuditsPass(r);
    expect(r.comparison!.levels).toEqual(['transverse', 'stiffener', 'girder']);
  });
  it('strips: transverses and the girder each take a 333.3 mm strip; edge strips 166.7 mm to the boundary', () => {
    for (const m of [...lay.transverses, ...lay.girders]) expectRel(m.strip!.bEq, sT, TOL.T0);
    expect(lay.stiffeners.every((m) => m.strip === null)).toBe(true);
    expectRel(r.edgeLoad_N, p * 2 * (sT / 2) * 3000, TOL.T0);
  });
  it('girder receives 8/3 of the transverse reactions on each continuous stiffener (four-span transverse: 11/28, 32/28, 26/28 wl)', () => {
    // Transverse: continuous over 4 equal spans of 750 on rigid supports → interior reactions 32/28, 26/28, 32/28 · wl.
    // Stiffener: two equal spans continuous over the girder, point loads P at L/3 and 2L/3 of each span:
    // by symmetry each span is propped (fixed at the girder): end reaction = (14/27 + 4/27) P = 2/3 P, so the girder takes 8/3 P.
    const expected = (8 / 3) * w * l * ((32 + 26 + 32) / 28);
    expectRel(r.comparison!.girderLoads[0]!.A, expected, TOL.T0p);
    // Girder end reactions = load from stiffeners + its own strip pressure.
    const g = r.comparison!.girderA[0]!;
    expectRel(g.RA + g.RB, expected + p * sT * 3000, TOL.T0p);
  });
  it('stiffener end reactions in Method A: 2/3 P at each of the two ends', () => {
    // P = load from one transverse; each span carries two (2P), each end takes 2/3 P.
    const P = (k: number) => w * l * ([32, 26, 32][k]! / 28);
    expectRel(r.comparison!.stiffenerEndsA_N, [0, 1, 2].reduce((s, k) => s + 2 * (2 / 3) * P(k), 0), TOL.T0p);
  });
  it('intercostal transverses: every stiffener takes w·l from each transverse', () => {
    const ri = runCalculation(rect3('intercostal'));
    allAuditsPass(ri);
    expectRel(ri.comparison!.girderLoads[0]!.A, (8 / 3) * w * l * 3, TOL.T0p);
  });
  it('ledger closes: boundary reactions + edge strips = applied (Method B)', () => {
    const toBoundary = r.ledger.filter((x) => x.label.startsWith('→') || x.label.startsWith('Edge')).reduce((s, x) => s + x.value_N, 0);
    expectRel(toBoundary, 600_000, TOL.T3);
  });
  it('Method B → Method A as each level becomes much stiffer than the one it supports (convergence)', () => {
    // Series supports are rigid only relative to the supported member: transverse ≪ stiffener ≪ girder.
    const gap = (scale: number) => {
      const e = rect3();
      e.stiffeners.section = { type: 'T', hw_mm: 500 * scale, tw_mm: 10 * scale, bf_mm: 200 * scale, tf_mm: 20 * scale };
      e.girders!.section = { type: 'T', hw_mm: 4000 * scale, tw_mm: 70 * scale, bf_mm: 1300 * scale, tf_mm: 130 * scale };
      const rr = runCalculation(e);
      allAuditsPass(rr);
      const c = rr.comparison!.girderLoads[0]!;
      return Math.abs(c.B - c.A) / c.A;
    };
    const g1 = gap(1);
    const g3 = gap(3);
    expect(g3).toBeLessThan(g1);
    expect(g3).toBeLessThan(5e-3);
  });
});

describe('Plating spans to the stiffeners: transverses only share load (class Q/S)', () => {
  const withT = rect3();
  withT.plateSpansTo = 'stiffeners';
  // The fixed order by member type is what this case tests (transverses outside Method A).
  withT.loadPathOrder = 'declared';
  withT.stiffeners.spacing_mm = 500;
  // Transverses also bound the girder's attached plating (its breadth falls from 1000 to 333 mm),
  // which changes the girder itself; a fixed girder b_e isolates the load-sharing effect.
  withT.girders!.effectiveBreadth = { method: 'user', user_mm: 300 };
  const noT = { ...JSON.parse(JSON.stringify(withT)), transverses: null } as ProjectInputs;
  const r = runCalculation(withT);
  const r0 = runCalculation(noT);
  it('all audits pass; Method A is identical to the run without transverses', () => {
    allAuditsPass(r);
    expect(r.comparison!.levels).toEqual(['stiffener', 'girder']);
    expectRel(r.comparison!.girderLoads[0]!.A, r0.comparison!.girderLoads[0]!.A, TOL.T0);
    expect(r.warnings.some((x) => x.id === 'EQ-W17')).toBe(true);
    expect(r.comparison!.rows.filter((row) => row.member.startsWith('Transverse')).every((row) => row.UA === 0)).toBe(true);
  });
  it('very flexible transverses: Method B tends to the run without them', () => {
    const e = JSON.parse(JSON.stringify(withT)) as ProjectInputs;
    e.transverses!.section = { type: 'flat', h_mm: 1, t_mm: 1 };
    const rr = runCalculation(e);
    allAuditsPass(rr);
    expectRel(rr.comparison!.girderLoads[0]!.B, r0.comparison!.girderLoads[0]!.B, 1e-3);
  });
});

describe('Three-level major bulkhead (circle) closes against p·πR² (class Q, T3)', () => {
  for (const [name, mutate] of [
    ['continuous transverses', () => {}],
    ['intercostal transverses, fixed ends', (e: ProjectInputs) => {
      e.transverses!.connection = 'intercostal';
      e.transverses!.endCondition = 'FF';
    }],
    ['hinged stiffeners at the girders, footprint and equipment', (e: ProjectInputs) => {
      e.girders!.stiffenerConnection = 'hinged';
      e.plateLoads = [{ P_N: 30_000, x1_mm: -400, x2_mm: 400, y1_mm: 100, y2_mm: 500, factor: 1.2 }];
      e.memberLoads = [{ kind: 'point', stiffener: 2, P_N: 10_000, x_mm: 2000, factor: 1 }];
    }],
  ] as [string, (e: ProjectInputs) => void][])
    it(name, () => {
      const e = exampleMajorBulkheadThreeLevel();
      mutate(e);
      const r = runCalculation(e);
      allAuditsPass(r);
      const applied = r.ledger[0]!.value_N;
      const toHull = r.ledger.filter((x) => x.label.includes('hull')).reduce((s, x) => s + x.value_N, 0);
      expectRel(toHull, applied, TOL.T3);
    });
  it('V-C2 holds for strips across y (transverses + girders) as well', () => {
    const lay = buildLayout(exampleMajorBulkheadThreeLevel());
    expect(lay.pressureDir).toBe('h');
    const sum = lay.members.reduce((s, m) => s + (m.strip?.area ?? 0), 0) + lay.edge.areaLo + lay.edge.areaHi;
    expectRel(sum, Math.PI * 3500 ** 2, TOL.T3);
  });
  it('report states the load path, P-21 and the transverse inputs', () => {
    const r = runCalculation(exampleMajorBulkheadThreeLevel());
    const html = reportDocument(r);
    expect(html).toContain('3 levels in series (transverse stiffeners → vertical stiffeners → horizontal girders)');
    expect(html).toContain('P-21');
    expect(html).toContain('Transverse stiffeners');
  });
});

describe('Controlled errors for transverse inputs (class X)', () => {
  const cases: [string, (e: ProjectInputs) => void][] = [
    ['plating spans to transverses, but there are none', (e) => {
      e.transverses = null;
      e.plateSpansTo = 'transverses';
    }],
    ['spacing larger than every bay (no transverse fits)', (e) => (e.transverses!.spacing_mm = 5000)],
    ['zero spacing', (e) => (e.transverses!.spacing_mm = 0)],
    ['bad connection', (e) => ((e.transverses as unknown as Record<string, unknown>).connection = 'welded')],
  ];
  for (const [name, mutate] of cases)
    it(name, () => {
      const e = rect3();
      mutate(e);
      expect(runCalculation(e).status).toBe('INPUT ERROR');
    });
});

describe('V-R3 schema v4: migration from v3 and round trip', () => {
  it('a v3 file (Stage 3 major bulkhead) gains no transverses and gives the same results', () => {
    const inp = exampleMajorBulkhead();
    const v3 = JSON.parse(serialiseProject(inp)) as Record<string, unknown>;
    v3.schemaVersion = 3;
    const i3 = v3.inputs as Record<string, unknown>;
    delete i3.transverses;
    delete i3.plateSpansTo;
    delete i3.loadPathOrder;
    const r = parseProject(JSON.stringify(v3));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(3);
    // v3 → v4 → v5: the plating spans to the stiffeners and the fixed (declared) order is kept.
    expect(r.inputs).toEqual({ ...inp, plateSpansTo: 'stiffeners', loadPathOrder: 'declared', quickDesign: null });
  });
  it('three-level project round-trips', () => {
    const inp = exampleMajorBulkheadThreeLevel();
    const back = parseProject(serialiseProject(inp));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.inputs).toEqual(inp);
  });
});
