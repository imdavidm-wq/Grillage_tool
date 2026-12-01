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

describe('Comparison with the thesis, Fig. 20 (VAL; R-009)', () => {
  // Fig. 20 (printed p. 80, PDF p. 93), read from the rendered scan: below the first plastic hinge the
  // curves for p/σyp = 0.10, 0.45, 0.60 share one line from the origin to the hinge in the inner
  // transverse at Δ̄ ≈ 0.175, q̄ = 4.45 (q̄ = 4.45 is also stated in the text, printed p. 39).
  // Non-dimensional (nomenclature, printed pp. 58–61, PDF pp. 71–74): Δ̄ = Δ/r, q̄ = q·b·r/(σ0·A)·10³,
  // A and r of the whole longitudinal beam (24 in plating + T), σ0 = σ_y or σ_cr.
  // The tool is linear and lateral-only; the thesis curves carry axial compression, plate
  // post-buckling and residual stress, so agreement within the bands below is all that is claimed.
  const IN3 = IN ** 3;
  const e = sg1();
  e.stiffeners.effectiveBreadth = { method: 'full' }; // plating fully effective before buckling
  e.transverses!.effectiveBreadth = { method: 'user', user_mm: 30 * 0.315 * IN }; // a_e = 30t, Table 1
  const q = 0.1;
  e.pressure = { value: q, unit: 'MPa', side: 'plate' };
  const r = runCalculation(e);
  const L2 = r.layout!.stiffeners[1]!; // inner longitudinal
  const lon = r.members.find((m) => m.name === L2.name)!;
  const T2 = r.layout!.transverses[1]!; // inner transverse
  const tr = r.members.find((m) => m.name === T2.name)!;
  const MT = Math.max(Math.abs(tr.sol.Mmax.value), Math.abs(tr.sol.Mmin.value));
  // Plastic modulus of the transverse with a_e = 30t plating (derived by hand, PNA in the web):
  // areas plate 2.977, web 3.528, flange 3.600 in²; Z_p = 42.36 in³.
  const Mp = 255.1 * 42.36 * IN3;
  const qHinge = (q * Mp) / MT;
  const b = 24 * IN;
  const A = lon.section.A;
  const rg = Math.sqrt(lon.section.I / A);
  const dbarHinge = (lon.sol.v(L2.span / 2) * (qHinge / q)) / rg;
  it('longitudinal beam properties: A = 10.886 in², r = 2.443 in (hand check)', () => {
    expect(A / IN ** 2).toBeCloseTo(10.886, 2);
    expect(rg / IN).toBeCloseTo(2.443, 2);
  });
  it('deflection at the first hinge, independent of σ0: Δ̄ = 0.162 vs 0.175 read from Fig. 20 (−7 %; band ±15 %)', () => {
    expect(dbarHinge).toBeCloseTo(0.162, 2);
    expect(Math.abs(dbarHinge / 0.175 - 1)).toBeLessThan(0.15);
  });
  it('σ0 is σ_cr for SG-1 (large b/t): q̄ at the hinge 5.08 vs 4.45 (+14 %), whereas σ_y would give 2.48 (−44 %)', () => {
    const sigCr = (4 * Math.PI ** 2 * 200_000) / (12 * (1 - 0.3 ** 2)) / 76.2 ** 2;
    const qbar = (s0: number) => ((qHinge * b * rg) / (s0 * A)) * 1e3;
    expect(qbar(sigCr)).toBeCloseTo(5.08, 1);
    expect(qbar(255.1)).toBeCloseTo(2.48, 1);
    expect(Math.abs(qbar(sigCr) / 4.45 - 1)).toBeLessThan(0.25);
  });
});
