// Stage 4: crossing primaries (vertical girders), P-26 Method A primary level, EQ-W20 (class M/Q/I).
import { describe, expect, it } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { exampleWithGirder, exampleMajorBulkhead } from '../../src/engine/example';
import type { ProjectInputs } from '../../src/engine/types';
import { expectRel, TOL } from './tolerances';

const allAuditsPass = (r: ReturnType<typeof runCalculation>) => {
  expect(r.status === 'PASS' || r.status === 'FAIL', JSON.stringify(r.inputErrors)).toBe(true);
  for (const a of r.audits) expect(a.pass, a.title).toBe(true);
};

/** Minor bulkhead 3000 × 2000 with a horizontal girder at y = 1000 and a vertical girder at x = 1500. */
function crossing(): ProjectInputs {
  const e = exampleWithGirder();
  e.vgirders = { positions_mm: [1500], endCondition: 'SS', section: { type: 'T', hw_mm: 300, tw_mm: 10, bf_mm: 120, tf_mm: 15 }, effectiveBreadth: { method: 'full' } };
  e.girders!.effectiveBreadth = { method: 'full' };
  return e;
}

describe('Vertical girders: geometry and EQ-W20', () => {
  it('a vertical girder on a stiffener line replaces that stiffener; the rest are renumbered', () => {
    const r = runCalculation(crossing());
    allAuditsPass(r);
    expect(r.layout!.stiffeners.map((m) => m.pos)).toEqual([500, 1000, 2000, 2500]);
    expect(r.layout!.replacedStiffeners_mm).toEqual([1500]);
    expect(r.warnings.some((w) => w.id === 'EQ-W20')).toBe(true);
  });
  it('a vertical girder just off a stiffener line is an input error (narrow bay)', () => {
    const e = crossing();
    e.vgirders!.positions_mm = [1530];
    const r = runCalculation(e);
    expect(r.status).toBe('INPUT ERROR');
    expect(r.inputErrors[0]!.message).toMatch(/30 mm from the stiffener at x = 1500/);
  });
  it('a vertical girder clear of the stiffeners keeps all of them', () => {
    const e = crossing();
    e.vgirders!.positions_mm = [1250];
    const r = runCalculation(e);
    allAuditsPass(r);
    expect(r.layout!.stiffeners).toHaveLength(5);
    expect(r.warnings.some((w) => w.id === 'EQ-W20')).toBe(false);
  });
});

describe('Replacement invariant (class I, T0)', () => {
  it('a vertical girder with the stiffener section, ends and b_e at a stiffener position reproduces the run without it', () => {
    const base = exampleWithGirder();
    base.stiffeners.effectiveBreadth = { method: 'full' };
    base.girders!.effectiveBreadth = { method: 'full' };
    const withVG: ProjectInputs = structuredClone(base);
    withVG.vgirders = { positions_mm: [1500], endCondition: base.stiffeners.endCondition, section: base.stiffeners.section, effectiveBreadth: { method: 'full' } };
    const r0 = runCalculation(base);
    const r1 = runCalculation(withVG);
    allAuditsPass(r1);
    const byPos = (r: typeof r0) =>
      r.layout!.members
        .filter((m) => m.dir === 'v')
        .sort((a, b) => a.pos - b.pos)
        .map((m) => r.members.find((mm) => mm.name === m.name)!);
    const a = byPos(r0);
    const b = byPos(r1);
    expect(b).toHaveLength(a.length);
    a.forEach((m, i) => {
      expectRel(b[i]!.sol.vmax.value, m.sol.vmax.value, TOL.T0);
      expectRel(b[i]!.sol.Mmax.value, m.sol.Mmax.value, TOL.T0);
    });
    const g0 = r0.members.find((m) => m.family === 'girder')!;
    const g1 = r1.members.find((m) => m.family === 'girder')!;
    expectRel(g1.sol.Mmax.value, g0.sol.Mmax.value, TOL.T0);
    expect(r1.governing!.U).toBeCloseTo(r0.governing!.U, 10);
  });
});

describe('P-26 Method A primary level = crossing-beam split (B9 form, class M)', () => {
  it('point load at the crossing, no pressure: girders share P in proportion to I/L³ (both SS)', () => {
    const e = crossing();
    e.pressure.value = 0;
    const P = 100_000;
    e.girderLoads = [{ kind: 'point', girder: 1, P_N: P, x_mm: 1500, factor: 1 }];
    const r = runCalculation(e);
    allAuditsPass(r);
    expect(r.comparison!.groups.at(-1)!.sort()).toEqual(['girder', 'vgirder']);
    const g = r.members.find((m) => m.family === 'girder')!;
    const v = r.members.find((m) => m.family === 'vgirder')!;
    const kg = g.section.I / 3000 ** 3;
    const kv = v.section.I / 2000 ** 3;
    const gA = r.comparison!.girderA[0]!;
    expectRel(gA.RA + gA.RB, (P * kg) / (kg + kv), TOL.T0p);
  });
});

describe('Major bulkhead with vertical webs crossing the horizontal girders', () => {
  const e = exampleMajorBulkhead();
  e.vgirders = { positions_mm: [-1800, 1800], endCondition: 'SS', section: { type: 'T', hw_mm: 600, tw_mm: 15, bf_mm: 250, tf_mm: 25 }, effectiveBreadth: { method: 'faulkner' } };
  const r = runCalculation(e);
  it('all audits pass (V-K7: AUD-05 ≤ 1e-6 included)', () => allAuditsPass(r));
  it('Method A has a joint primary level, and it agrees with Method B on the girders within 15%', () => {
    expect(r.comparison!.groups.at(-1)!.sort()).toEqual(['girder', 'vgirder']);
    for (const row of r.comparison!.rows.filter((x) => /girder/.test(x.member))) expect(Math.abs(row.UA - row.UB) / row.UB).toBeLessThan(0.15);
  });
  it('the ledger reports the transfer between the two primary families', () => {
    expect(r.ledger.some((l) => l.kind === 'transfer' && [l.from, l.to].sort().join() === 'girder,vgirder')).toBe(true);
  });
});

describe('V-R3 schema v6: migration from v5', () => {
  const v5 = (inputs: Record<string, unknown>) => JSON.stringify({ format: 'grillage-tool-project', schemaVersion: 5, savedWith: '0.4.0', savedAt: '2026-11-30T00:00:00Z', inputs });
  it('a v5 minor bulkhead named as a deck becomes a deck; panelPlane is dropped; no vertical girders; same results', async () => {
    const { parseProject } = await import('../../src/engine/project');
    const { exampleWithGirder: mk } = await import('../../src/engine/example');
    const inp = mk();
    const { vgirders: _drop, ...rest } = inp;
    const back = parseProject(v5({ ...rest, panelPlane: 'deck' }));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.inputs).toEqual({ ...inp, structureType: 'deck', quickDesign: null });
    expect(runCalculation(back.inputs).governing!.U).toBeCloseTo(runCalculation(inp).governing!.U, 12);
  });
  it('a v5 bulkhead stays a minor bulkhead', async () => {
    const { parseProject } = await import('../../src/engine/project');
    const { exampleInputs: mk } = await import('../../src/engine/example');
    const inp = mk();
    const { vgirders: _drop, ...rest } = inp;
    const back = parseProject(v5({ ...rest, panelPlane: 'bulkhead' }));
    expect(back.ok && back.inputs).toEqual({ ...inp, quickDesign: null });
  });
});
