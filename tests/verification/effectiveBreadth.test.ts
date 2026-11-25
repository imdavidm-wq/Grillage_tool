// Seed benchmark B13 and V-EB2…V-EB4 (proposal 03 §5.1).
// Independent basis: Faulkner 1973 Eq. (1), PDF p. 11; C_L from B3.
import { describe, it, expect } from 'vitest';
import { effectiveBreadth, faulknerRatio, zeroMomentLength } from '../../src/engine/effectiveBreadth';
import { TOL, expectRel, expectSig } from './tolerances';

describe('B13 Faulkner effective breadth (class M)', () => {
  const cases: [number, number][] = [
    [2000, 0.9322],
    [1800, 0.9],
    [1154.7, 0.71429],
    [1000, 0.63953],
  ];
  for (const [CL, r] of cases) it(`C_L = ${CL}: b_e/b = ${r}`, () => expectSig(faulknerRatio(600, CL), r, r === 0.9 ? 5 : 5));
});

describe('V-EB2 cap at b_e = b for C_L/b > √20 (class I; R-003 decision)', () => {
  it('caps and flags', () => {
    const r = effectiveBreadth('faulkner', 600, 6000, 'SS', undefined, false, 't');
    expect(r.ratioUncapped!).toBeGreaterThan(1);
    expect(r.capped).toBe(true);
    expect(r.be_mm).toBe(600);
  });
  it('threshold √20 = 4.472', () => {
    expectRel(faulknerRatio(1, Math.sqrt(20)), 1, TOL.T0);
  });
});

describe('V-EB3 Faulkner breadth does not depend on plate thickness (class Q)', () => {
  it('no thickness argument exists in the formula', () => {
    // The function signature takes b, L, end condition only; thickness cannot enter.
    const a = effectiveBreadth('faulkner', 600, 2000, 'SS', undefined, false, 't').be_mm;
    expect(a).toBe(effectiveBreadth('faulkner', 600, 2000, 'SS', undefined, false, 'u').be_mm);
  });
});

describe('V-EB4 b_e from boundary condition (class M)', () => {
  it('SS, L = 2000: 559.32; FF, L = 2000: 428.57', () => {
    expectSig(effectiveBreadth('faulkner', 600, 2000, 'SS', undefined, false, 't').be_mm, 559.32, 5);
    expectSig(effectiveBreadth('faulkner', 600, 2000, 'FF', undefined, false, 't').be_mm, 428.57, 5);
    expectRel(zeroMomentLength(2000, 'FF'), 1154.7005, 1e-7);
  });
  it('point-load dominated member falls back to b/2 (M2, EQ-W11)', () => {
    const r = effectiveBreadth('faulkner', 600, 2000, 'SS', undefined, true, 't');
    expect(r.fallback).toBe(true);
    expect(r.be_mm).toBe(300);
  });
});
