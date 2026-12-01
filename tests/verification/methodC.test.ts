// Method C, the tributary-area hand check (P-27, EQ-28), against Methods A and B (class M/Q).
import { describe, expect, it } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { exampleInputs, exampleWithGirder, exampleMajorBulkhead, exampleMajorBulkheadWebs, exampleDeckGrillage, exampleParsanejadSG1, exampleMethodCheck } from '../../src/engine/example';
import { expectRel, TOL } from './tolerances';

const aud10 = (r: ReturnType<typeof runCalculation>) => r.audits.find((a) => a.id === 'AUD-10')!;

describe('One family: C = A = B (the methods line up)', () => {
  for (const end of ['SS', 'FF'] as const)
    it(`stiffeners ${end}, pressure only: identical utilisations; hand value M = p s L²/8 (SS)`, () => {
      const e = exampleMethodCheck();
      e.stiffeners.endCondition = end;
      const r = runCalculation(e);
      for (const row of r.methods!.rows) {
        expectRel(row.UC, row.UB, TOL.T0);
        expectRel(row.UA, row.UB, TOL.T0);
      }
      if (end === 'SS') {
        const m = r.members[0]!;
        expectRel(m.sol.Mmax.value, (r.p_MPa * 500 * 2000 ** 2) / 8, TOL.T0);
      }
      expect(aud10(r).pass).toBe(true);
    });
});

describe('Stiffeners hinged at a girder: C = A for the stiffeners (both simple spans on a rigid girder)', () => {
  const e = exampleWithGirder();
  e.girders!.stiffenerConnection = 'hinged';
  e.loadPathOrder = 'declared';
  const r = runCalculation(e);
  it('stiffener utilisations identical; spans 1000 + 1000 mm', () => {
    for (const row of r.methods!.rows.filter((x) => x.family === 'stiffener')) {
      expectRel(row.UC, row.UA, TOL.T0);
      expect(row.spansC).toEqual([1000, 1000]);
    }
  });
  it('the girder receives the same total load in C as in A (T0); C spreads it, A applies point loads', () => {
    const g = r.methods!.rows.find((x) => x.family === 'girder')!;
    expectRel(g.receivedC_N, r.comparison!.girderLoads[0]!.A, TOL.T0);
  });
  it('a very stiff girder: B tends to A, and C stays within a few per cent of A on the girder', () => {
    const s = structuredClone(e);
    s.girders!.section = { type: 'T', hw_mm: 3000, tw_mm: 60, bf_mm: 1000, tf_mm: 100 };
    const rs = runCalculation(s);
    const g = rs.methods!.rows.find((x) => x.family === 'girder')!;
    expect(Math.abs(g.UB / g.UA - 1)).toBeLessThan(0.01);
    expect(Math.abs(g.UC / g.UA - 1)).toBeLessThan(0.05);
  });
});

describe('Continuous stiffeners over a girder: what C misses', () => {
  it('C takes each 1000 mm span as simply supported, M = wL²/8 sagging; continuity (A, B) puts the peak over the support instead', () => {
    const r = runCalculation(exampleWithGirder());
    const row = r.methods!.rows.find((x) => x.family === 'stiffener')!;
    expect(row.spansC).toEqual([1000, 1000]);
    // A two-span continuous beam has |M| = wL²/8 over the support, the same magnitude as C's midspan moment
    // but hogging, so the governing fibre differs: C and A need not agree, and the report says so.
    expect(row.UC).toBeGreaterThan(0);
  });
});

describe('AUD-10: Method C closes exactly (each reaction goes to one supporter)', () => {
  for (const [name, mk] of [['SG-1', exampleParsanejadSG1], ['deck grillage', exampleDeckGrillage], ['major bulkhead (circle)', exampleMajorBulkhead], ['major bulkhead with vertical webs', exampleMajorBulkheadWebs], ['minor bulkhead', exampleInputs]] as const)
    it(name, () => {
      const r = runCalculation(mk());
      expect(aud10(r).pass, String(aud10(r).residual)).toBe(true);
      expectRel(r.methods!.cToBoundary_N + r.methods!.edge_N, r.methods!.applied_N, 1e-9);
    });
});

describe('SG-1: C is the classic hand answer', () => {
  const r = runCalculation(exampleParsanejadSG1());
  it('longitudinals span 48 in between the stiffer transverses (five simple spans)', () => {
    const row = r.methods!.rows.find((x) => x.family === 'stiffener')!;
    expect(row.spansC.map((x) => Math.round(x))).toEqual([1219, 1219, 1219, 1219, 1219]);
  });
  it('an inner transverse receives p × (four 24 in strips) × 48 in, by hand', () => {
    const t2 = r.methods!.rows.find((x) => x.member === r.layout!.transverses[1]!.name)!;
    expectRel(t2.receivedC_N, r.p_MPa * 4 * 609.6 * 1219.2, TOL.T0);
  });
});
