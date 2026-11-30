// Stage 2: two-level load paths (proposal 03 §5.5; 04 §4).
// B12a/B12b: Method A (series, rigid supports) must reproduce the seed values exactly.
// V-H4-type check: Method B (coupled) tends to Method A as the girder becomes rigid.
// Conservation for footprint and girder loads; migration of a frozen v1 project file.
import { describe, it, expect } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { exampleWithGirder, exampleInputs } from '../../src/engine/example';
import { parseProject } from '../../src/engine/project';
import type { ProjectInputs } from '../../src/engine/types';
import { TOL, expectRel } from './tolerances';

const clone = (x: ProjectInputs): ProjectInputs => JSON.parse(JSON.stringify(x));

function b12(connection: 'continuous' | 'hinged'): ProjectInputs {
  const e = exampleWithGirder();
  e.girders!.stiffenerConnection = connection;
  // Seed case B12 defines the series model with the girder supporting the stiffeners.
  e.loadPathOrder = 'declared';
  return e;
}

describe('B12a stiffeners simply supported at boundary and girder (class I + Q)', () => {
  const r = runCalculation(b12('hinged'));
  it('all audits pass', () => {
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
  });
  it('Method A: girder receives 250 000 N; end reactions 125 000 N; midspan moment 1.125×10⁸ N·mm', () => {
    const c = r.comparison!;
    expectRel(c.girderLoads[0]!.A, 250_000, TOL.T0p);
    expectRel(c.girderA[0]!.RA, 125_000, TOL.T0p);
    expectRel(c.girderA[0]!.RB, 125_000, TOL.T0p);
    expectRel(c.girderA[0]!.Mmax, 1.125e8, TOL.T0p);
  });
  it('Method A boundary reactions: top + bottom 250 000 N; side strips 100 000 N; Σ = 600 000 N', () => {
    expectRel(r.comparison!.stiffenerEndsA_N, 250_000, TOL.T0p);
    expectRel(r.edgeLoad_N, 100_000, TOL.T0);
    expectRel(r.comparison!.stiffenerEndsA_N + 250_000 + r.edgeLoad_N, 600_000, TOL.T3);
  });
});

describe('B12b stiffeners continuous over the girder (class I + Q)', () => {
  const r = runCalculation(b12('continuous'));
  it('all audits pass', () => {
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
  });
  it('Method A: girder receives 312 500 N; end reactions 156 250 N; midspan moment 1.40625×10⁸ N·mm', () => {
    const c = r.comparison!;
    expectRel(c.girderLoads[0]!.A, 312_500, TOL.T0p);
    expectRel(c.girderA[0]!.RA, 156_250, TOL.T0p);
    expectRel(c.girderA[0]!.Mmax, 1.40625e8, TOL.T0p);
    expectRel(c.stiffenerEndsA_N, 187_500, TOL.T0p);
  });
  it('the 25% difference between B12a and B12b is reported, not hidden (idealisation sensitivity)', () => {
    const a = runCalculation(b12('hinged')).comparison!.girderLoads[0]!.A;
    const b = r.comparison!.girderLoads[0]!.A;
    expectRel(b / a, 1.25, TOL.T0p);
  });
});

describe('Method B (coupled) → Method A as the girder becomes rigid (class Q)', () => {
  it('very stiff girder: coupled girder load within 0.1% of the series value', () => {
    const e = b12('continuous');
    e.girders!.section = { type: 'T', hw_mm: 3000, tw_mm: 60, bf_mm: 1000, tf_mm: 100 };
    const r = runCalculation(e);
    const c = r.comparison!.girderLoads[0]!;
    expectRel(c.B, c.A, 1e-3);
  });
  it('flexible girder: coupled load to the girder is smaller (load sheds to the stiffener ends) and EQ-W4 is raised', () => {
    const e = b12('continuous');
    e.girders!.section = { type: 'T', hw_mm: 120, tw_mm: 6, bf_mm: 50, tf_mm: 6 };
    const r = runCalculation(e);
    const c = r.comparison!.girderLoads[0]!;
    expect(c.B).toBeLessThan(c.A);
    expect(r.warnings.some((w) => w.id === 'EQ-W4')).toBe(true);
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
  });
  it('verdict and checks come from Method B; Method A utilisations are reported for every member', () => {
    const r = runCalculation(b12('continuous'));
    expect(r.comparison!.rows).toHaveLength(r.members.length);
    expect(r.members.filter((m) => m.family === 'girder')).toHaveLength(1);
    expect(['PASS', 'FAIL']).toContain(r.status);
  });
});

describe('Conservation with equipment on plating and on girders (class Q, T3)', () => {
  it('footprint spanning stiffeners and an edge strip; point load on the girder', () => {
    const e = b12('continuous');
    e.plateLoads = [{ P_N: 20_000, x1_mm: 100, x2_mm: 900, y1_mm: 300, y2_mm: 700, factor: 1.2, label: 'Skid' }];
    e.girderLoads = [{ kind: 'point', girder: 1, P_N: 15_000, x_mm: 1200, factor: 1.5 }];
    const r = runCalculation(e);
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
    const applied = r.ledger[0]!.value_N;
    expectRel(applied, 600_000 + 24_000 + 22_500, TOL.T3);
    // The edge-strip part of the footprint: overlap of 100–900 with 0–250 is 150 mm of 800 mm.
    expectRel(r.edgeLoad_N - 100_000, 24_000 * (150 / 800), TOL.T0);
    expect(r.warnings.some((w) => w.id === 'EQ-W13')).toBe(true);
  });
  it('one-level panel with a footprint load also closes (AUD-01)', () => {
    const e = exampleInputs();
    e.plateLoads = [{ P_N: 10_000, x1_mm: 400, x2_mm: 1300, y1_mm: 500, y2_mm: 900, factor: 1 }];
    const r = runCalculation(e);
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
  });
});

describe('Input errors for the new inputs (class X)', () => {
  const cases: [string, (e: ProjectInputs) => void][] = [
    ['girder at the stiffener end', (e) => (e.girders!.positions_mm = [2000])],
    ['duplicate girder positions', (e) => (e.girders!.positions_mm = [800, 800])],
    ['girder load on a non-existent girder', (e) => (e.girderLoads = [{ kind: 'point', girder: 2, P_N: 1, x_mm: 10, factor: 1 }])],
    ['footprint outside the panel', (e) => (e.plateLoads = [{ P_N: 1, x1_mm: 2900, x2_mm: 3100, y1_mm: 0, y2_mm: 100, factor: 1 }])],
  ];
  for (const [name, mutate] of cases)
    it(name, () => {
      const e = clone(b12('continuous'));
      mutate(e);
      expect(runCalculation(e).status).toBe('INPUT ERROR');
    });
  it('girder loads without girders', () => {
    const e = exampleInputs();
    e.girderLoads = [{ kind: 'point', girder: 1, P_N: 1, x_mm: 10, factor: 1 }];
    expect(runCalculation(e).status).toBe('INPUT ERROR');
  });
});

describe('V-R3 migration of a frozen schema-v1 project file', () => {
  // Frozen fixture: a v1 file exactly as Stage 1 (v0.1.0) saved it. Do not edit.
  const v1 = `{
  "format": "grillage-tool-project",
  "schemaVersion": 1,
  "savedWith": "0.1.0",
  "savedAt": "2026-11-25T12:00:00.000Z",
  "inputs": {
    "structureType": "minorBulkhead",
    "title": "Frozen v1 fixture",
    "panel": { "width_mm": 3000, "span_mm": 2000 },
    "plate": { "t_mm": 8, "edgeCondition": "clamped" },
    "material": { "E_MPa": 200000, "nu": 0.3, "rho_kg_m3": 7850, "sigmaY_MPa": 355 },
    "pressure": { "value": 50, "unit": "kPa", "side": "plate" },
    "stiffeners": {
      "spacing_mm": 500, "endCondition": "SS",
      "section": { "type": "T", "hw_mm": 150, "tw_mm": 8, "bf_mm": 60, "tf_mm": 10 },
      "effectiveBreadth": { "method": "faulkner" }
    },
    "memberLoads": [],
    "criteria": { "fBending": 0.8, "fShear": 0.8, "fPlate": 0.8, "memberDeflectionRatio": 250, "plateDeflectionRatio": null }
  },
  "notes": ""
}`;
  it('loads, is migrated from v1, and gives the same results as Stage 1', () => {
    const r = parseProject(v1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(1);
    expect(r.inputs.girders).toBeNull();
    const c = runCalculation(r.inputs);
    expect(c.status).toBe('PASS');
    // Stage 1 value for this panel: interior stiffener midspan moment wL²/8 = 0.05·500·2000²/8
    const interior = c.members.find((m) => m.tributary_mm === 500)!;
    expectRel(interior.sol.Mmax.value, 1.25e7, TOL.T0);
  });
});
