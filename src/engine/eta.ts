// EQ-20: Rankine–Grashof load-sharing estimate between two crossing families (02 §C). A quick
// estimate shown beside the grid solution (Method B); never the acceptance basis and never labelled
// conservative. Relative to a torsion-free, point-connected grid with all pressure on one family it
// underestimates the central-member moment by about 20–27% (04 R4); plate twisting stiffness
// (H > 0) works the other way, so the real error is a validation question (VAL-03).
//
// Family i carries a uniform fraction η_i of p over its whole span as a single beam:
//   δ_i = C_i (η_i p s_i) L_i⁴ / (E I_i) = η_i p / K_i,   K_i = E I_i / (C_i s_i L_i⁴)
// with C = 5/384 (simply supported) or 1/384 (fixed) (Roark 7th Table 8.1 cases 2e/2d, printed
// p. 193). Equal deflection at one point and Σ η = 1 give η_i = K_i / ΣK and δ = p / ΣK.

import type { EndCondition } from './types';

export interface EtaFamilyInput {
  E: number;
  I: number;
  end: EndCondition;
  /** Pitch: the breadth of plating each member stands for, mm. */
  s: number;
  /** Span, mm. */
  L: number;
}

export interface EtaResult {
  C: [number, number];
  K: [number, number];
  eta: [number, number];
  /** Common deflection δ = p / ΣK, mm. */
  delta: number;
  /** C₁ ≠ C₂: the split is heuristic (EQ-21; warning EQ-W7). */
  mixedEnds: boolean;
}

export const cUniform = (end: EndCondition) => (end === 'FF' ? 1 / 384 : 5 / 384);

export function etaEstimate(f: [EtaFamilyInput, EtaFamilyInput], p: number): EtaResult {
  const C = f.map((x) => cUniform(x.end)) as [number, number];
  const K = f.map((x, i) => (x.E * x.I) / (C[i]! * x.s * x.L ** 4)) as [number, number];
  const sum = K[0] + K[1];
  return { C, K, eta: [K[0] / sum, K[1] / sum], delta: p / sum, mixedEnds: C[0] !== C[1] };
}
