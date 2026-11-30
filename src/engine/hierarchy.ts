// Method A load-path hierarchy by stiffness (P-24, engineering idealisation; register EQ-27).
// Where two members cross, the one that deflects less under a load at the crossing attracts that
// load: it supports the other. As a proxy for the families' relative stiffness, each family is
// represented by its longest member (the softest of the family) and given the single-span
// stiffness of a central point load, k = c·EI/L³ (c = 48 simply supported, 192 fixed ends:
// derived from the standard closed forms δ = PL³/48EI and PL³/192EI). The softer family is
// supported by the stiffer one. I uses the effective breadth from the uniform-load C_L (EQ-13),
// because the moment diagrams that refine C_L are not known until the order is.
//
// Connections constrain the order: a stiffener hinged at the girders, or a transverse fitted
// intercostally between the stiffeners, is cut at that crossing and so must be supported there.
// Method B (coupled grid, the verdict) does not use this order at all.

import type { EffectiveBreadthMethod, EndCondition, SectionInput } from './types';
import type { Family, Layout, MemberLine } from './geometry';
import { effectiveBreadth } from './effectiveBreadth';
import { computeSection } from './section';

export interface FamilyRank {
  family: Family;
  /** Representative (longest) member. */
  member: string;
  L_mm: number;
  be_mm: number;
  I_mm4: number;
  end: EndCondition;
  /** c in k = c·EI/L³. */
  c: number;
  /** Single-span central stiffness, N/mm. */
  k_N_per_mm: number;
}

export interface Ranking {
  /** Method A order, softest (supported) first. */
  order: Family[];
  /** Families in ascending k. */
  ranking: FamilyRank[];
  /** True when connections forced the order away from the pure stiffness ranking. */
  constrained: boolean;
}

type FamilyInput = { section: SectionInput; end: EndCondition; eb: { method: EffectiveBreadthMethod; user_mm?: number } };

export function familyStiffness(m: MemberLine, fi: FamilyInput, t_mm: number, rho: number, E: number): FamilyRank {
  const eb = effectiveBreadth(fi.eb.method, m.b, m.span, fi.end, fi.eb.user_mm, false, `rank.${m.family}`);
  const sec = computeSection(fi.section, eb.be_mm, t_mm, rho);
  const c = fi.end === 'FF' ? 192 : 48;
  return { family: m.family, member: m.name, L_mm: m.span, be_mm: eb.be_mm, I_mm4: sec.I, end: fi.end, c, k_N_per_mm: (c * E * sec.I) / m.span ** 3 };
}

export function rankFamilies(
  layout: Layout,
  famInput: (f: Family) => FamilyInput,
  t_mm: number,
  rho: number,
  E: number,
  conn: { hinged: boolean; intercostal: boolean },
): Ranking {
  const fams = (['transverse', 'stiffener', 'girder'] as Family[]).filter((f) => layout.members.some((m) => m.family === f));
  const ranking = fams
    .map((f) => {
      const longest = layout.members.filter((m) => m.family === f).reduce((a, b) => (b.span > a.span ? b : a));
      return familyStiffness(longest, famInput(f), t_mm, rho, E);
    })
    .sort((a, b) => a.k_N_per_mm - b.k_N_per_mm);
  const pure = ranking.map((r) => r.family);
  // "a before b" = a is supported by b.
  const must: [Family, Family][] = [];
  if (conn.hinged) must.push(['stiffener', 'girder']);
  if (conn.intercostal) must.push(['transverse', 'stiffener']);
  const ok = (p: Family[]) => must.every(([a, b]) => !p.includes(a) || !p.includes(b) || p.indexOf(a) < p.indexOf(b));
  const inversions = (p: Family[]) => {
    let n = 0;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (pure.indexOf(p[i]!) > pure.indexOf(p[j]!)) n++;
    return n;
  };
  let best: Family[] = pure;
  if (!ok(pure)) {
    let bestN = Infinity;
    for (const p of permutations(pure))
      if (ok(p) && inversions(p) < bestN) {
        best = p;
        bestN = inversions(p);
      }
  }
  return { order: best, ranking, constrained: best.join('>') !== pure.join('>') };
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}
