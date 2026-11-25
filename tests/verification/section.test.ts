// Seed benchmark B6 and proposed V-S2…V-S6 (proposal 03 §5.1).
// Independent basis: parallel-axis theorem; strip integration at set-up.
import { describe, it, expect } from 'vitest';
import { computeSection, fibreStresses } from '../../src/engine/section';
import { TOL, expectRel, expectSig } from './tolerances';

describe('B6 composite plate + T section (class M)', () => {
  const s = computeSection({ type: 'T', hw_mm: 200, tw_mm: 8, bf_mm: 80, tf_mm: 12 }, 600, 10, 7850);
  it('area and neutral axis', () => {
    expectRel(s.A, 8560, TOL.T0);
    expectRel(s.ybar, 413_360 / 8560, TOL.T0);
    expectSig(s.ybar, 48.2897, 6);
  });
  it('I_NA', () => expectSig(s.I, 4.97336e7, 6));
  it('section moduli at named fibres', () => {
    expectSig(s.Z_plateOuter, 1.0299e6, 5);
    expectSig(s.Z_plateMid!, 1.14885e6, 6);
    expectSig(s.Z_flange, 2.86302e5, 6);
  });
  it('shear area (h_w·t_w convention) and depth', () => {
    expectRel(s.Av, 1600, TOL.T0);
    expectRel(s.H_mm, 222, TOL.T0);
  });
  it('V-S6 mass per metre', () => {
    expectSig(s.massPerM_withPlate, 67.2, 4);
    expectSig(s.massPerM_stiffener, 20.1, 4);
  });
  it('V-S5 / AUD-09 datum invariance', () => expectRel(s.I_altDatum, s.I, TOL.T0));
});

describe('V-S2 flat bar on plate (class M, hand calculation)', () => {
  // Invented: plate 500 × 8, flat bar 150 × 10.
  // A = 4000 + 1500 = 5500; ȳ = (4000·4 + 1500·83)/5500 = 140 500/5500 = 25.5454…
  // I = 500·8³/12 + 4000(4 − ȳ)² + 10·150³/12 + 1500(83 − ȳ)²
  const s = computeSection({ type: 'flat', h_mm: 150, t_mm: 10 }, 500, 8, 7850);
  const ybar = 140_500 / 5500;
  const I = (500 * 512) / 12 + 4000 * (4 - ybar) ** 2 + (10 * 150 ** 3) / 12 + 1500 * (83 - ybar) ** 2;
  it('A, ȳ, I, Z', () => {
    expectRel(s.A, 5500, TOL.T0);
    expectRel(s.ybar, ybar, TOL.T0);
    expectRel(s.I, I, TOL.T0);
    expectRel(s.Z_flange, I / (158 - ybar), TOL.T0);
    expectRel(s.Av, 1500, TOL.T0);
  });
});

describe('V-S3 limit: vanishing stiffener → plate alone (class Q)', () => {
  const s = computeSection({ type: 'T', hw_mm: 1e-6, tw_mm: 1e-6, bf_mm: 1e-6, tf_mm: 1e-6 }, 600, 10, 7850);
  it('I → b t³/12 and ȳ → t/2', () => {
    expectRel(s.I, (600 * 1000) / 12, 1e-6);
    expectRel(s.ybar, 5, 1e-6);
  });
});

describe('V-S4 neutral axis within the plate (class X/Q)', () => {
  const s = computeSection({ type: 'flat', h_mm: 20, t_mm: 4 }, 800, 25, 7850);
  it('is flagged (EQ-W9) and all moduli stay finite', () => {
    // With a stiffener on one side only, ȳ > t/2 always, so Z at mid-plate is finite but very large.
    expect(s.naInPlate).toBe(true);
    expect(s.ybar).toBeLessThan(25);
    expect(Number.isFinite(s.Z_plateOuter)).toBe(true);
    expect(Number.isFinite(s.Z_flange)).toBe(true);
  });
});

describe('Fibre stress sign convention (CV-3)', () => {
  const s = computeSection({ type: 'T', hw_mm: 200, tw_mm: 8, bf_mm: 80, tf_mm: 12 }, 600, 10, 7850);
  it('plate-side pressure, sagging: plate in compression, flange in tension', () => {
    const f = fibreStresses(s, 1e7, +1);
    expect(f.plate).toBeLessThan(0);
    expect(f.flange).toBeGreaterThan(0);
    expectRel(-f.plate, 1e7 / s.Z_plateOuter, TOL.T0);
    expectRel(f.flange, 1e7 / s.Z_flange, TOL.T0);
  });
  it('stiffener-side pressure reverses both signs', () => {
    const f = fibreStresses(s, 1e7, -1);
    expect(f.plate).toBeGreaterThan(0);
    expect(f.flange).toBeLessThan(0);
  });
});
