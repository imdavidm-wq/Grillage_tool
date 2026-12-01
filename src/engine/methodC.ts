// Method C: the tributary-area hand check (P-27, EQ-28). Deliberately basic, shown beside Methods A
// and B so a user can reproduce it by hand; never the verdict.
//  - Each member on its own, in the Method A level order: its internal supports are the crossings
//    with members of a higher level (rigid), and it spans SIMPLY SUPPORTED between consecutive
//    supports (no continuity). A member whose only supports are its two boundary ends keeps its own
//    end condition, so a one-family panel gives exactly the Method A/B answer.
//  - Load: its own loads (pressure on its tributary strip p·b̄, equipment, footprints) plus the
//    reactions of the members it supports, SPREAD UNIFORMLY over its span: w = ΣR / L. That is the
//    pressure on the area it supports, the hand convention "half-way to the neighbours", and it
//    keeps equilibrium exact (each reaction goes to one supporter; edge strips are not recounted).
// Spans are solved by the closed forms of beam1d (Roark 7th Table 8.1), so every number can be
// checked by hand: M = wL²/8, R = wL/2, δ = 5wL⁴/384EI for a simply supported span.

import type { EndCondition } from './types';
import type { Family, MemberLine } from './geometry';
import { solveBeam, type BeamLoad, type BeamSolution } from './beam1d';

export interface MethodCSpan {
  /** Span start and end along the member (from end A), mm. */
  s0: number;
  s1: number;
  end: EndCondition;
  sol: BeamSolution;
}

export interface MethodCMember {
  id: number;
  spans: MethodCSpan[];
  /** Total of the reactions received from supported members, N, and the uniform load it becomes. */
  received_N: number;
  wReceived: number;
  /** Reactions delivered to the boundary at the member's two ends, N. */
  toBoundary_N: number;
}

export interface MethodCInput {
  M: MemberLine[];
  /** Method A levels, lowest (supported) first. Members of families not listed are solved last, alone. */
  groups: Family[][];
  supporters: (m: MemberLine) => number[];
  at: (m: MemberLine, other: MemberLine) => number;
  ownLoads: (m: MemberLine) => BeamLoad[];
  EI: (m: MemberLine) => number;
  end: (m: MemberLine) => EndCondition;
}

/** The part of a member's loads that falls in [a, b], in span coordinates. A point load exactly at
 *  an internal support goes to the span on its left (it is then delivered to that support). */
function clip(loads: BeamLoad[], a: number, b: number, first: boolean): BeamLoad[] {
  const out: BeamLoad[] = [];
  for (const l of loads) {
    if (l.kind === 'point') {
      if ((l.a > a || (first && l.a >= a)) && l.a <= b) out.push({ ...l, a: l.a - a });
    } else {
      const x1 = Math.max(l.x1, a);
      const x2 = Math.min(l.x2, b);
      if (x2 > x1) out.push({ ...l, x1: x1 - a, x2: x2 - a });
    }
  }
  return out;
}

export function methodC(inp: MethodCInput): Map<number, MethodCMember> {
  const { M } = inp;
  const received = new Map<number, number>();
  const out = new Map<number, MethodCMember>();
  const order = [...inp.groups.flatMap((g) => M.filter((m) => g.includes(m.family))), ...M.filter((m) => !inp.groups.some((g) => g.includes(m.family)))];
  for (const m of order) {
    const sup = inp.supporters(m);
    const sPos = [0, ...sup.map((c) => inp.at(m, M[c]!)), m.span];
    const R = received.get(m.id) ?? 0;
    const wR = R / m.span;
    const loads: BeamLoad[] = [...inp.ownLoads(m), ...(R !== 0 ? [{ kind: 'udl' as const, w: wR, x1: 0, x2: m.span, label: 'Reactions of supported members, spread (Method C)' }] : [])];
    const spans: MethodCSpan[] = [];
    let toB = 0;
    for (let i = 0; i + 1 < sPos.length; i++) {
      const a = sPos[i]!;
      const b = sPos[i + 1]!;
      const end: EndCondition = sPos.length === 2 ? inp.end(m) : 'SS';
      const sol = solveBeam(b - a, inp.EI(m), end, clip(loads, a, b, i === 0));
      spans.push({ s0: a, s1: b, end, sol });
      if (i === 0) toB += sol.RA;
      else received.set(sup[i - 1]!, (received.get(sup[i - 1]!) ?? 0) + sol.RA);
      if (i + 1 === sPos.length - 1) toB += sol.RB;
      else received.set(sup[i]!, (received.get(sup[i]!) ?? 0) + sol.RB);
    }
    out.set(m.id, { id: m.id, spans, received_N: R, wReceived: wR, toBoundary_N: toB });
  }
  return out;
}
