// Seed benchmarks B7, B8 and proposed V-P0, V-P3…V-P5 (proposal 03 §5.3).
// Independent basis: Navier double series (implemented here, separately from the engine),
// set-up finite-difference solution for clamped plates, T&W-K Tables 8 and 35.
import { describe, it, expect } from 'vitest';
import { platePanel, interpTable, ROARK_1A, ROARK_8A } from '../../src/engine/plate';
import { TOL, expectRel } from './tolerances';

/** Navier series for the SS rectangular plate: centre w (× q b⁴/D) and short-direction centre moment (× q b²). */
function navier(ab: number, nu = 0.3, N = 401): { w: number; M: number } {
  // b = 1 (short side, along y), a = ab (long side, along x).
  const a = ab;
  const b = 1;
  let w = 0;
  let M = 0;
  for (let m = 1; m <= N; m += 2)
    for (let n = 1; n <= N; n += 2) {
      const den = (m / a) ** 2 + (n / b) ** 2;
      const s = Math.sin((m * Math.PI) / 2) * Math.sin((n * Math.PI) / 2);
      const wmn = 16 / (Math.PI ** 6 * m * n * den * den);
      w += wmn * s;
      // M_y (moment in the short direction) = D(∂²w/∂y² + ν ∂²w/∂x²) with D = 1
      M += wmn * s * Math.PI ** 2 * ((n / b) ** 2 + nu * (m / a) ** 2);
    }
  return { w, M };
}

describe('V-P0 transcription of Roark 7th Table 11.4 (class S)', () => {
  it('rows recorded twice (page image and PDF text layer, 2026-11-25) are as typed', () => {
    expect(ROARK_1A.beta).toEqual([0.2874, 0.3762, 0.453, 0.5172, 0.5688, 0.6102, 0.7134, 0.741, 0.7476, 0.75]);
    expect(ROARK_1A.alpha).toEqual([0.0444, 0.0616, 0.077, 0.0906, 0.1017, 0.111, 0.1335, 0.14, 0.1417, 0.1421]);
    expect(ROARK_8A.beta1).toEqual([0.3078, 0.3834, 0.4356, 0.468, 0.4872, 0.4974, 0.5]);
    expect(ROARK_8A.beta2).toEqual([0.1386, 0.1794, 0.2094, 0.2286, 0.2406, 0.2472, 0.25]);
    expect(ROARK_8A.alpha).toEqual([0.0138, 0.0188, 0.0226, 0.0251, 0.0267, 0.0277, 0.0284]);
  });
});

describe('B7 simply supported plate (class M, T1 vs Navier series)', () => {
  const k = 12 * (1 - 0.09);
  for (const ab of [1, 2]) {
    const ser = navier(ab);
    it(`a/b = ${ab}: α and β within T1 of the series`, () => {
      const r = platePanel(600 * ab, 600, 10, 0.1, 200_000, 'simplySupported', 't');
      expectRel(r.deflection / (0.1 * 600 ** 4 / (200_000 * 1000)), k * ser.w, TOL.T1);
      expectRel(r.sigmaMax / (0.1 * 600 ** 2 / 100), 6 * ser.M, TOL.T1);
    });
  }
  it('series reproduces the seed values (independent check of the reference itself)', () => {
    expectRel(12 * 0.91 * navier(1).w, 0.0444, 0.002);
    expectRel(6 * navier(2).M, 0.6101, 0.001);
  });
  it('concrete case: σ ≈ 219.6 MPa, δ ≈ 7.17 mm (T1), δ/t > 0.5', () => {
    const r = platePanel(1200, 600, 10, 0.1, 200_000, 'simplySupported', 't');
    expectRel(r.sigmaMax, 219.6, TOL.T1);
    expectRel(r.deflection, 7.17, TOL.T1);
    expect(r.deltaOverT).toBeGreaterThan(0.5);
  });
});

describe('B8 clamped plate (class M, T1 vs set-up finite differences)', () => {
  it('a/b = 1: β₁ 0.3080, α 0.0138', () => {
    const r = platePanel(600, 600, 10, 0.1, 200_000, 'clamped', 't');
    expectRel(r.sigmaEdge! / 360, 0.308, TOL.T1);
    expectRel(r.deflection / (0.1 * 600 ** 4 / (200_000 * 1000)), 0.0138, TOL.T1);
    expectRel(r.sigmaCentre / 360, 0.1374, TOL.T1); // R-001: table 0.1386 is +0.9 %
  });
  it('a/b = 2 concrete case: edge σ ≈ 179.0 MPa, δ ≈ 1.79 mm', () => {
    const r = platePanel(1200, 600, 10, 0.1, 200_000, 'clamped', 't');
    expectRel(r.sigmaMax, 179.0, TOL.T1);
    expectRel(r.deflection, 1.79, TOL.T1);
  });
});

describe('V-P3…V-P5 limits, orientation and interpolation', () => {
  it('V-P3 a/b → ∞ tends to strip values (β 0.75 SS; β₁ 0.50 clamped)', () => {
    expectRel(interpTable(ROARK_1A.ab, ROARK_1A.beta, 1e9).value, 0.75, 1e-6);
    expectRel(interpTable(ROARK_8A.ab, ROARK_8A.beta1, 1e9).value, 0.5, 1e-6);
  });
  it('V-P4 orientation: a < b entered gives identical results', () => {
    const r1 = platePanel(1200, 600, 10, 0.1, 200_000, 'clamped', 't');
    const r2 = platePanel(600, 1200, 10, 0.1, 200_000, 'clamped', 't');
    expect(r2.sigmaMax).toBe(r1.sigmaMax);
    expect(r2.deflection).toBe(r1.deflection);
  });
  it('V-P5 a/b = 1.5 (not a table row): interpolated SS β within 1% of the series', () => {
    const r = platePanel(900, 600, 10, 0.1, 200_000, 'simplySupported', 't');
    expect(r.interpolated).toBe(true);
    expectRel(r.sigmaMax / 360, 6 * navier(1.5).M, TOL.T1i);
  });
  it('V-P5 between the last row and ∞ (a/b = 8, SS): within 1% of the series', () => {
    const r = platePanel(4800, 600, 10, 0.1, 200_000, 'simplySupported', 't');
    expectRel(r.sigmaMax / 360, 6 * navier(8, 0.3, 801).M, TOL.T1i);
  });
});
