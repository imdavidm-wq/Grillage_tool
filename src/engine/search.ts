// Stage 6: design search by bounded discrete enumeration (01 §17, EQ-O1). It only proposes inputs;
// every candidate is an ordinary runCalculation, which alone decides feasibility (standing rule 8).
//
// Variables (user grids): plate thickness, stiffener spacing, and the web depth of each chosen
// family, sized from that family's quick-design ratios with the stock/increment/minimum rounding
// (EQ-Q1/Q2). Objective: mass per unit area, plus an optional user penalty per member (kg each) so
// that "more, lighter members" does not win on mass alone (R-HUGHES warning, TO CONFIRM).
//
// Exactness of the pruning: for one family (the "inner" one, scanned last), with everything else
// fixed, the generated section never gets lighter as h_w increases (every dimension is a ratio ×
// h_w rounded UP), so the mass is non-decreasing along the scan. The lightest feasible point on that
// line is therefore the FIRST feasible one, and stopping there loses nothing — without assuming that
// strength is monotone in h_w. Every other variable is enumerated in full. Within the stated grid
// the result is complete; outside the grid nothing is claimed.

import type { FamilyKey, ProjectInputs, RatioSet } from './types';
import { runCalculation } from './run';
import { generateSection, withSection } from './quick';
import { FAMILIES } from './geometry';

export interface SearchSpec {
  /** Candidate plate thicknesses, mm (empty = keep the current one). */
  plateT: number[];
  /** Candidate stiffener spacings, mm (empty = keep). */
  spacing: number[];
  /** Candidate web depths per family, mm (families not listed keep their section). */
  depths: Partial<Record<FamilyKey, number[]>>;
  /** Complexity penalty, kg per member (0 = mass only). */
  penaltyPerMember_kg: number;
  /** Utilisation at or above which a check is reported as active. */
  activeU: number;
}

export interface Candidate {
  t: number;
  s: number;
  hw: Partial<Record<FamilyKey, number>>;
  inputs: ProjectInputs;
  status: string;
  feasible: boolean;
  U: number;
  governing: string;
  /** Checks with U ≥ activeU. */
  active: string[];
  mass_kg: number;
  perArea_kg_m2: number;
  members: number;
  /** Objective, kg/m²: (mass + penalty × members) / plated area. */
  objective: number;
  note?: string;
}

export interface SearchResult {
  start: Candidate;
  best: Candidate | null;
  evaluated: number;
  feasible: number;
  /** Combinations of the outer variables (all variables except the inner family's depth). */
  outer: number;
  candidates: Candidate[];
  innerFamily: FamilyKey | null;
  pruned: boolean;
}

/** Ratio set of a family, or an error message. */
function ratioOf(inp: ProjectInputs, f: FamilyKey): RatioSet {
  const r = inp.quickDesign?.ratios[f];
  if (!r) throw new Error(`No quick-design ratios for ${f}: set them in the Explore tab first.`);
  return r;
}

/** Build and evaluate one candidate with the ordinary engine. */
export function evaluateDesign(base: ProjectInputs, t: number, s: number, hw: Partial<Record<FamilyKey, number>>, spec: SearchSpec): Candidate {
  let d = structuredClone(base);
  d.plate.t_mm = t;
  d.stiffeners.spacing_mm = s;
  let note: string | undefined;
  for (const [f, h] of Object.entries(hw) as [FamilyKey, number][]) {
    const gen = generateSection(h, ratioOf(base, f), base.quickDesign!);
    if (gen.outOfStock) note = `${f}: a thickness exceeds the stock list`;
    d = withSection(d, f, gen.section);
    d.quickDesign!.applied[f] = { hw_mm: h, raw: gen.raw, section: gen.section };
  }
  const r = runCalculation(d);
  const valid = r.status === 'PASS' || r.status === 'FAIL';
  const members = r.layout ? r.layout.members.length : 0;
  const area_m2 = r.layout ? r.layout.area * 1e-6 : NaN;
  const feasible = r.status === 'PASS' && !note;
  const active = valid ? [...new Set(r.checks.filter((c) => c.U >= spec.activeU).map((c) => `${c.title} (${c.target}, U ${c.U.toFixed(3)})`))] : [];
  return {
    t,
    s,
    hw,
    inputs: d,
    status: r.status,
    feasible,
    U: valid ? r.governing?.U ?? NaN : NaN,
    governing: r.governing ? `${r.governing.title} on ${r.governing.target}` : r.inputErrors[0] ? `${r.inputErrors[0].field}: ${r.inputErrors[0].message}` : r.status,
    active,
    mass_kg: r.mass.total_kg,
    perArea_kg_m2: r.mass.perArea_kg_m2,
    members,
    objective: (r.mass.total_kg + spec.penaltyPerMember_kg * members) / area_m2,
    note,
  };
}

const better = (a: Candidate, b: Candidate | null) => !b || a.objective < b.objective - 1e-9 || (Math.abs(a.objective - b.objective) <= 1e-9 && a.U < b.U);

function* product(lists: number[][]): Generator<number[]> {
  if (lists.length === 0) {
    yield [];
    return;
  }
  const [head, ...rest] = lists;
  for (const v of head!) for (const tail of product(rest)) yield [v, ...tail];
}

/** Size of the search before running it: outer combinations and the worst-case evaluation count. */
export function searchSize(base: ProjectInputs, spec: SearchSpec): { outer: number; worst: number; inner: FamilyKey | null } {
  const fams = FAMILIES.filter((f) => spec.depths[f]?.length);
  const inner = fams.includes('stiffener') ? 'stiffener' : fams[0] ?? null;
  const nT = spec.plateT.length || 1;
  const nS = spec.spacing.length || 1;
  const outerDepths = fams.filter((f) => f !== inner).reduce((a, f) => a * spec.depths[f]!.length, 1);
  const outer = nT * nS * outerDepths;
  return { outer, worst: outer * (inner ? spec.depths[inner]!.length : 1), inner };
}

/** Enumerate the grid; yields each evaluated candidate (for progress) and returns the result.
 *  prune = stop each inner scan at its first feasible depth (exact, see the header). */
export function* searchDesigns(base: ProjectInputs, spec: SearchSpec, prune = true): Generator<Candidate, SearchResult> {
  const fams = FAMILIES.filter((f) => spec.depths[f]?.length);
  const { inner, outer } = searchSize(base, spec);
  const start = evaluateDesign(base, base.plate.t_mm, base.stiffeners.spacing_mm, {}, spec);
  const tList = spec.plateT.length ? spec.plateT : [base.plate.t_mm];
  const sList = spec.spacing.length ? spec.spacing : [base.stiffeners.spacing_mm];
  const others = fams.filter((f) => f !== inner);
  const innerDepths = inner ? [...spec.depths[inner]!].sort((a, b) => a - b) : [NaN];
  const candidates: Candidate[] = [];
  let best: Candidate | null = null;
  let feasible = 0;
  for (const t of tList)
    for (const s of sList)
      for (const combo of product(others.map((f) => spec.depths[f]!))) {
        const hwOuter: Partial<Record<FamilyKey, number>> = {};
        others.forEach((f, i) => (hwOuter[f] = combo[i]!));
        for (const h of innerDepths) {
          const hw = inner ? { ...hwOuter, [inner]: h } : hwOuter;
          const c = evaluateDesign(base, t, s, hw, spec);
          candidates.push(c);
          yield c;
          if (c.feasible) {
            feasible++;
            if (better(c, best)) best = c;
            if (prune) break;
          }
        }
      }
  return { start, best, evaluated: candidates.length, feasible, outer, candidates, innerFamily: inner, pruned: prune };
}

export function runSearch(base: ProjectInputs, spec: SearchSpec, prune = true): SearchResult {
  const g = searchDesigns(base, spec, prune);
  let it = g.next();
  while (!it.done) it = g.next();
  return it.value;
}
