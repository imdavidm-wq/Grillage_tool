// Tolerance classes (proposal 03 §6). Centralised so every test states its class.
import { expect } from 'vitest';

export const TOL = {
  /** T0: implementation vs the same closed form. */
  T0: 1e-9,
  /** T0′: two different exact algorithms. */
  T0p: 1e-6,
  /** T1: table-based value vs series / FD reference (rows). */
  T1: 0.015,
  /** T1 after interpolation at intermediate a/b. */
  T1i: 0.01,
  /** T3: equilibrium / conservation. */
  T3: 1e-9,
} as const;

/** Relative closeness; for an expected value of zero, `absScale` sets the scale. */
export function expectRel(actual: number, expected: number, tol: number, absScale?: number): void {
  const scale = expected === 0 ? (absScale ?? 1) : Math.abs(expected);
  const err = Math.abs(actual - expected) / scale;
  if (!(err <= tol)) {
    throw new Error(`expected ${expected}, got ${actual} (relative error ${err.toExponential(3)} > ${tol})`);
  }
  expect(err).toBeLessThanOrEqual(tol);
}

/** Seed values are published to a stated number of significant figures; compare at that precision. */
export function expectSig(actual: number, expected: number, sigFigs: number): void {
  const rounded = Number(actual.toPrecision(sigFigs));
  const exp = Number(expected.toPrecision(sigFigs));
  if (rounded !== exp) throw new Error(`expected ${expected} (${sigFigs} s.f.), got ${actual}`);
  expect(rounded).toBe(exp);
}
