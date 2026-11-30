// Validation against Parsanejad (1972), Sample Grillage 1 (see cases/sg1.ts for the source).
// Validation, not verification (standing rule 4): it asks whether the idealisation gives a
// sensible answer for a published grillage, not whether the equations are solved correctly.
import { describe, expect, it } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { sg1, IN } from './cases/sg1';

describe('SG-1 geometry is reproduced', () => {
  const r = runCalculation(sg1());
  it('four longitudinals at 24 in and four transverses at 48 in (thesis §3.2)', () => {
    expect(r.status).toBe('PASS');
    expect(r.layout!.stiffeners.map((m) => m.pos / IN)).toEqual([24, 48, 72, 96].map((x) => expect.closeTo(x, 9)));
    expect(r.layout!.transverses.map((m) => m.pos / IN)).toEqual([48, 96, 144, 192].map((x) => expect.closeTo(x, 9)));
  });
  it('plating spans to the longitudinals (closer spaced, a/b = 2.0)', () => {
    expect(r.layout!.pressureDir).toBe('v');
  });
  it('all audits pass', () => {
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
  });
});

describe('Input error found in the first SG-1 run (verification_cases.md, V-SG1)', () => {
  it('spacing 609.16 mm (instead of 609.6) is rejected: it leaves a 2.2 mm edge bay and a fifth stiffener', () => {
    const e = sg1();
    e.stiffeners.spacing_mm = 609.16;
    const r = runCalculation(e);
    expect(r.status).toBe('INPUT ERROR');
    expect(r.inputErrors[0]!.message).toMatch(/edge bay of only 2\.2 mm.*609\.6 mm/);
  });
});

describe('Load path by stiffness (P-24) on SG-1', () => {
  const r = runCalculation(sg1());
  const rows = r.comparison!.rows;
  it('the much stiffer transverses support the longitudinals in Method A', () => {
    expect(r.comparison!.levels).toEqual(['stiffener', 'transverse']);
    const [s, t] = r.comparison!.ranking;
    expect(t!.k_N_per_mm / s!.k_N_per_mm).toBeGreaterThan(10);
  });
  it('Method A and Method B agree on the longitudinals within 15% (the type-fixed order gave U = 3.99 vs 0.18)', () => {
    for (const row of rows.filter((x) => x.member.startsWith('Longitudinal'))) expect(Math.abs(row.UA - row.UB) / row.UB).toBeLessThan(0.15);
  });
  it('the type-fixed order is still available and is flagged (EQ-W18)', () => {
    const e = sg1();
    e.loadPathOrder = 'declared';
    const d = runCalculation(e);
    expect(d.warnings.some((w) => w.id === 'EQ-W18')).toBe(true);
    expect(d.comparison!.rows[0]!.UA).toBeGreaterThan(3);
  });
  it('the ledger states the transfer in the direction it flows: longitudinals → transverses', () => {
    const tr = r.ledger.find((l) => l.kind === 'transfer')!;
    expect([tr.from, tr.to]).toEqual(['stiffener', 'transverse']);
    expect(tr.value_N).toBeGreaterThan(0);
  });
});

describe('Comparison with the thesis results', () => {
  // The thesis gives lateral load-deflection curves (Fig. 20) only with axial compression present
  // (p/σy ≥ 0.10), as scanned figures. The initial (elastic) slope of the p/σy = 0.10 curve is the
  // nearest comparison for this linear, lateral-only tool. TO CONFIRM: read Fig. 20 and Table 1
  // (PDF p. 76) from the scan, then fix the section dimensions in cases/sg1.ts.
  it.todo('mid-span deflection of an inner longitudinal vs the initial slope of Fig. 20 (wide tolerance)');
});
