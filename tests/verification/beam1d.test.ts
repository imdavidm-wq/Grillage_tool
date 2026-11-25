// Seed benchmarks B2–B5 and proposed V-B5–V-B7, V-B9–V-B11 (proposal 03 §5.2).
// Independent basis: Roark 7th ed. Table 8.1 and AWC DA6 closed forms; set-up beam FE
// (references/project_notes/setup_checks/); review FE (docs/review/checks/).
import { describe, it, expect } from 'vitest';
import { solveBeam, type BeamLoad } from '../../src/engine/beam1d';
import { TOL, expectRel } from './tolerances';

const E = 200_000;
const I = 1.0e7;
const EI = E * I;
const L = 2000;
const w = 60;
const udl: BeamLoad = { kind: 'udl', w, x1: 0, x2: L, label: 'UDL' };
const P = 10_000;
const pt: BeamLoad = { kind: 'point', P, a: 500, label: 'P' };

describe('B2 simply supported beam, full uniform load (class M, T0)', () => {
  const s = solveBeam(L, EI, 'SS', [udl]);
  it('reactions', () => {
    expectRel(s.RA, 60_000, TOL.T0);
    expectRel(s.RB, 60_000, TOL.T0);
  });
  it('max shear at supports', () => expectRel(Math.abs(s.Vabs.value), 60_000, TOL.T0));
  it('M_max = wL²/8 at midspan', () => {
    expectRel(s.Mmax.value, 3.0e7, TOL.T0);
    expectRel(s.Mmax.x, 1000, TOL.T0);
  });
  it('δ_max = 5wL⁴/384EI at midspan', () => {
    expectRel(s.vmax.value, 6.25, TOL.T0);
    expectRel(s.vmax.x, 1000, 1e-9);
  });
});

describe('B3 fixed–fixed beam, full uniform load (class M, T0)', () => {
  const s = solveBeam(L, EI, 'FF', [udl]);
  it('reactions and end moments', () => {
    expectRel(s.RA, 60_000, TOL.T0);
    expectRel(s.RB, 60_000, TOL.T0);
    expectRel(s.MA, -2.0e7, TOL.T0);
    expectRel(s.MB, -2.0e7, TOL.T0);
  });
  it('midspan moment and deflection', () => {
    expectRel(s.Mmax.value, 1.0e7, TOL.T0);
    expectRel(s.vmax.value, 1.25, TOL.T0);
  });
  it('points of contraflexure at L/2 ± L/(2√3)', () => {
    const x1 = L / 2 - L / (2 * Math.sqrt(3));
    expectRel(x1, 422.65, 1e-5);
    expectRel(s.M(x1), 0, TOL.T0, 2.0e7);
    expectRel(s.M(L - x1), 0, TOL.T0, 2.0e7);
  });
});

describe('B4 fixed–fixed beam, off-centre point load (class M, T0)', () => {
  const s = solveBeam(L, EI, 'FF', [pt]);
  it('reactions', () => {
    expectRel(s.RA, 8437.5, TOL.T0);
    expectRel(s.RB, 1562.5, TOL.T0);
  });
  it('end moments', () => {
    expectRel(s.MA, -2_812_500, TOL.T0);
    expectRel(s.MB, -937_500, TOL.T0);
  });
  it('moment and deflection under the load', () => {
    expectRel(s.M(500), 1_406_250, TOL.T0);
    expectRel(s.v(500), 0.087890625, TOL.T0);
  });
  it('maximum deflection 0.1125 mm at x = 800 mm', () => {
    expectRel(s.vmax.value, 0.1125, TOL.T0);
    expectRel(s.vmax.x, 800, 1e-9);
  });
});

describe('B5 simply supported beam, off-centre point load (class M, T0)', () => {
  const s = solveBeam(L, EI, 'SS', [pt]);
  it('reactions, moment and deflection under the load', () => {
    expectRel(s.RA, 7500, TOL.T0);
    expectRel(s.RB, 2500, TOL.T0);
    expectRel(s.M(500), 3.75e6, TOL.T0);
    expectRel(s.Mmax.value, 3.75e6, TOL.T0);
    expectRel(s.v(500), 0.46875, TOL.T0);
  });
});

describe('V-B5 SS, patch 500–1500 (class M, T0; three independent routes in Phase 0 + review FE)', () => {
  const s = solveBeam(L, EI, 'SS', [{ kind: 'udl', w, x1: 500, x2: 1500, label: 'patch' }]);
  it('values', () => {
    expectRel(s.RA, 30_000, TOL.T0);
    expectRel(s.RB, 30_000, TOL.T0);
    expectRel(s.M(1000), 2.25e7, TOL.T0);
    expectRel(s.v(1000), 4.453125, TOL.T0);
  });
});

describe('V-B6 SS, patch 0–800 (class M, T0)', () => {
  const s = solveBeam(L, EI, 'SS', [{ kind: 'udl', w, x1: 0, x2: 800, label: 'patch' }]);
  it('values', () => {
    expectRel(s.RA, 38_400, TOL.T0);
    expectRel(s.RB, 9_600, TOL.T0);
    expectRel(s.Mmax.value, 1.2288e7, TOL.T0);
    expectRel(s.Mmax.x, 640, TOL.T0);
    expectRel(s.v(1000), 2.144, TOL.T0);
  });
});

describe('V-B7 FF, patch 0–1000 (class M, T0)', () => {
  const s = solveBeam(L, EI, 'FF', [{ kind: 'udl', w, x1: 0, x2: 1000, label: 'patch' }]);
  it('values (13/32, 3/32, 11/192, 5/192 wL²)', () => {
    expectRel(s.RA, 48_750, TOL.T0);
    expectRel(s.RB, 11_250, TOL.T0);
    expectRel(s.MA, -1.375e7, TOL.T0);
    expectRel(s.MB, -6.25e6, TOL.T0);
  });
});

describe('V-B9…V-B11 invariants (class Q)', () => {
  const a = solveBeam(L, EI, 'FF', [pt]);
  const b = solveBeam(L, EI, 'FF', [udl]);
  const ab = solveBeam(L, EI, 'FF', [pt, udl]);
  it('V-B9 superposition', () => {
    expectRel(ab.RA, a.RA + b.RA, TOL.T0);
    expectRel(ab.MA, a.MA + b.MA, TOL.T0);
    for (const x of [123, 500, 999, 1700]) expectRel(ab.v(x), a.v(x) + b.v(x), TOL.T0);
  });
  it('V-B10 mirror symmetry', () => {
    const m = solveBeam(L, EI, 'FF', [{ ...pt, a: L - 500 }]);
    expectRel(m.RA, a.RB, TOL.T0);
    expectRel(m.MA, a.MB, TOL.T0);
  });
  it('V-B11 point load a → 0 goes straight to support A', () => {
    const s = solveBeam(L, EI, 'SS', [{ kind: 'point', P, a: 0, label: 'P' }]);
    expectRel(s.RA, P, TOL.T0);
    expectRel(s.Mmax.value, 0, TOL.T0, P * L);
  });
  it('closure residuals (AUD-03) are at round-off level', () => {
    for (const s of [a, b, ab, solveBeam(L, EI, 'SS', [pt, udl])]) {
      expect(s.residuals.forceRel).toBeLessThan(TOL.T3);
      expect(s.residuals.momentEndRel).toBeLessThan(TOL.T3);
      expect(s.residuals.endDeflRel).toBeLessThan(1e-9);
      expect(s.residuals.endSlopeRel).toBeLessThan(1e-9);
    }
  });
});

describe('V-B12 analytic extremes bound every plotted station (class N, T2)', () => {
  it('no station exceeds the reported extreme', () => {
    const s = solveBeam(L, EI, 'FF', [pt, { kind: 'udl', w, x1: 300, x2: 1400, label: 'patch' }]);
    for (let i = 0; i <= 200; i++) {
      const x = (L * i) / 200;
      expect(s.M(x)).toBeLessThanOrEqual(s.Mmax.value * (1 + 1e-12));
      expect(s.M(x)).toBeGreaterThanOrEqual(s.Mmin.value * (1 + 1e-12));
      expect(Math.abs(s.v(x))).toBeLessThanOrEqual(Math.abs(s.vmax.value) * (1 + 1e-12));
    }
  });
});
