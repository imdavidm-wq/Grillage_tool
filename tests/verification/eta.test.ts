// Stage 4 verification: EQ-20 η estimate (B10, V-E2, V-E3) and V-K5 dense-grid convergence to the
// torsion-free orthotropic plate series (EQ-21).
import { describe, expect, it } from 'vitest';
import { etaEstimate } from '../../src/engine/eta';
import { runCalculation } from '../../src/engine/run';
import { exampleInputs, exampleWithGirder } from '../../src/engine/example';
import type { ProjectInputs } from '../../src/engine/types';
import { sg1 } from '../validation/cases/sg1';
import { expectRel, TOL } from './tolerances';

// ---- B10 (verification_cases.md: seed case B10; class I + Q; formula implemented as defined) ----
const E = 200_000;
const b10 = (end2: 'SS' | 'FF') =>
  etaEstimate(
    [
      { E, I: 1e7, end: 'SS', s: 600, L: 2000 },
      { E, I: 1e7, end: end2, s: 600, L: 3000 },
    ],
    0.1,
  );

describe('B10 η = K/ΣK (class I + Q, T0)', () => {
  it('(a) both simply supported: η₁ = 81/97 = 0.835052, δ = 5.21907 mm', () => {
    const r = b10('SS');
    expectRel(r.eta[0], 81 / 97, TOL.T0);
    expectRel(r.eta[0], 0.835052, 1e-6);
    expectRel(r.eta[1], 0.164948, 1e-5);
    expectRel(r.delta, 5.21907, 1e-6);
    expect(r.mixedEnds).toBe(false);
  });
  it('(b) member 2 clamped: η₁ = 0.503106, δ = 3.14441 mm, flagged as mixed ends', () => {
    const r = b10('FF');
    expectRel(r.eta[0], 0.503106, 1e-6);
    expectRel(r.eta[1], 0.496894, 1e-6);
    expectRel(r.delta, 3.14441, 1e-6);
    expect(r.mixedEnds).toBe(true);
  });
  it('invariants: Σ η = 1, equal deflection, identical members 0.5/0.5, η₁ rises with I₁ and with 1/L₁⁴', () => {
    const r = b10('SS');
    expect(Math.abs(r.eta[0] + r.eta[1] - 1)).toBeLessThan(1e-15);
    // δ_i = C_i η_i p s_i L_i⁴ / (E I_i) equal for both
    const d1 = (5 / 384) * r.eta[0] * 0.1 * 600 * 2000 ** 4 / (E * 1e7);
    const d2 = (5 / 384) * r.eta[1] * 0.1 * 600 * 3000 ** 4 / (E * 1e7);
    expectRel(d1, d2, TOL.T0);
    expectRel(etaEstimate([{ E, I: 1e7, end: 'SS', s: 600, L: 2500 }, { E, I: 1e7, end: 'SS', s: 600, L: 2500 }], 0.1).eta[0], 0.5, TOL.T0);
    const stiffer = etaEstimate([{ E, I: 2e7, end: 'SS', s: 600, L: 2000 }, { E, I: 1e7, end: 'SS', s: 600, L: 3000 }], 0.1);
    expect(stiffer.eta[0]).toBeGreaterThan(r.eta[0]);
    const shorter = etaEstimate([{ E, I: 1e7, end: 'SS', s: 600, L: 1800 }, { E, I: 1e7, end: 'SS', s: 600, L: 3000 }], 0.1);
    expect(shorter.eta[0]).toBeGreaterThan(r.eta[0]);
  });
});

describe('V-E2 η equals the fundamental-harmonic split of the torsion-free orthotropic plate (class M, T0)', () => {
  // EQ-21 (T&W-K §88 Eq. (c), H = 0): for the (1,1) Navier term on an SS a × b orthotropic plate the
  // pressure carried by bending in x is D_x(π/a)⁴ w₁₁ and in y is D_y(π/b)⁴ w₁₁, so the x share is
  // r₁₁ = D_x/a⁴ / (D_x/a⁴ + D_y/b⁴), with D = EI/s per unit width. For C₁ = C₂ this is η₁.
  it('for equal end conditions η₁ = r₁₁ for several stiffness and span ratios', () => {
    for (const [I1, I2, a, b, s1, s2] of [
      [1e7, 1e7, 2000, 3000, 600, 600],
      [3e7, 1e7, 2400, 3600, 500, 900],
      [5e6, 4e7, 4000, 2500, 700, 1200],
    ] as const) {
      const Dx = (E * I1) / s1;
      const Dy = (E * I2) / s2;
      const r11 = Dx / a ** 4 / (Dx / a ** 4 + Dy / b ** 4);
      const eta = etaEstimate([{ E, I: I1, end: 'SS', s: s1, L: a }, { E, I: I2, end: 'SS', s: s2, L: b }], 0.1).eta[0];
      expectRel(eta, r11, TOL.T0);
    }
  });
});

describe('η in a full run (AUD-07, EQ-W7, V-E3)', () => {
  it('shown when exactly two families cross; Σ η = 1 audited', () => {
    const r = runCalculation(sg1());
    expect(r.comparison!.eta).not.toBeNull();
    const a7 = r.audits.find((a) => a.id === 'AUD-07')!;
    expect(a7.pass).toBe(true);
  });
  it('not shown with three or more families', async () => {
    const { exampleMajorBulkheadThreeLevel } = await import('../../src/engine/example');
    expect(runCalculation(exampleMajorBulkheadThreeLevel()).comparison!.eta).toBeNull();
  });
  it('V-E3: mixed end conditions raise EQ-W7 (informational)', () => {
    const e = exampleWithGirder();
    e.girders!.endCondition = 'FF';
    const r = runCalculation(e);
    expect(r.warnings.some((w) => w.id === 'EQ-W7' && w.kind === 'informational')).toBe(true);
    expect(runCalculation(exampleWithGirder()).warnings.some((w) => w.id === 'EQ-W7')).toBe(false);
  });
});

// ---- V-K5: dense crossing grid → torsion-free orthotropic plate (T&W-K §88 Eq. (c), H = 0) ----
/** Navier double series for the centre deflection of an SS orthotropic plate with H = 0:
 *  w = Σ_{m,n odd} 16 q / (π⁶ m n (m⁴ D_x/a⁴ + n⁴ D_y/b⁴)) sin(mπ/2) sin(nπ/2). */
function seriesCentre(q: number, a: number, b: number, Dx: number, Dy: number): number {
  let w = 0;
  for (let m = 1; m <= 199; m += 2)
    for (let n = 1; n <= 199; n += 2)
      w += ((16 * q) / (Math.PI ** 6 * m * n * ((m ** 4 * Dx) / a ** 4 + (n ** 4 * Dy) / b ** 4))) * Math.sin((m * Math.PI) / 2) * Math.sin((n * Math.PI) / 2);
  return w;
}

/** Square 3000 mm panel, equal-pitch stiffeners and transverses (both SS), fixed b_e so I does not change with pitch. */
function grid(pitch: number): ProjectInputs {
  const e = exampleInputs();
  e.boundary = { shape: 'rectangle', width_mm: 3000, span_mm: 3000 };
  e.memberLoads = [];
  e.pressure = { value: 50, unit: 'kPa', side: 'plate' };
  e.stiffeners = { spacing_mm: pitch, endCondition: 'SS', section: { type: 'T', hw_mm: 150, tw_mm: 8, bf_mm: 60, tf_mm: 10 }, effectiveBreadth: { method: 'user', user_mm: 100 } };
  e.transverses = { spacing_mm: pitch, endCondition: 'SS', section: { type: 'T', hw_mm: 150, tw_mm: 8, bf_mm: 60, tf_mm: 10 }, effectiveBreadth: { method: 'user', user_mm: 100 }, connection: 'continuous' };
  e.plateSpansTo = 'stiffeners';
  return e;
}

describe('V-K5 dense grid converges to the orthotropic series (class M)', () => {
  const rows = [500, 300, 150].map((pitch) => {
    const r = runCalculation(grid(pitch));
    const st = r.members.find((m) => m.family === 'stiffener' && r.layout!.stiffeners[m.stiffeners[0]! - 1]?.pos === 1500) ?? r.members.find((m) => m.name.endsWith(String(1500 / pitch)))!;
    const wGrid = st.sol.v(1500);
    const tr = r.members.find((m) => m.family === 'transverse')!;
    const Dy = (E * st.section.I) / pitch; // stiffeners span y
    const Dx = (E * tr.section.I) / pitch; // transverses span x
    const wSeries = seriesCentre(r.p_MPa, 3000, 3000, Dx, Dy);
    return { pitch, wGrid, wSeries, err: wGrid / wSeries - 1, audits: r.audits.every((a) => a.pass) };
  });
  it('all audits pass at every density', () => rows.forEach((x) => expect(x.audits).toBe(true)));
  it('the error shrinks as the grid gets denser', () => {
    expect(Math.abs(rows[2]!.err)).toBeLessThan(Math.abs(rows[1]!.err));
    expect(Math.abs(rows[1]!.err)).toBeLessThan(Math.abs(rows[0]!.err));
  });
  it('finest grid within 2% of the series (target set in 03 before the trial; found −0.20%, R-007)', () => {
    expect(Math.abs(rows[2]!.err)).toBeLessThan(0.02);
  });
  it('second-order convergence: error ratio ≈ (pitch ratio)² (found 2.77 vs 2.78 and 3.95 vs 4.00)', () => {
    expectRel(rows[0]!.err / rows[1]!.err, (500 / 300) ** 2, 0.05);
    expectRel(rows[1]!.err / rows[2]!.err, (300 / 150) ** 2, 0.05);
  });
});
