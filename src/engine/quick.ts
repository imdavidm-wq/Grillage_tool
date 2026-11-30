// Stage 5: quick design and explore. Everything here only proposes inputs; every candidate is judged
// by an ordinary runCalculation (standing rule 8: the verified engine decides feasibility).
//
// EQ-Q1 (USR heuristic, not a rule): T: t_w = r_tw·h_w, b_f = r_bf·h_w, t_f = r_tf·h_w; flat bar:
//       t = r_t·h.
// EQ-Q2 (USR), in this order: (1) raw dimensions from the ratios; (2) thicknesses round UP to the
//       next value in the stock list; (3) depths and widths round UP to the increment; (4) minimum
//       fabrication dimensions applied after rounding (01 §16, 02 §J).

import { planeOf, type FamilyKey, type ProjectInputs, type QuickDesignInput, type RatioSet, type SectionInput } from './types';
import { runCalculation, type CalcResult } from './run';
import { familyWords } from './geometry';

export interface Generated {
  /** Raw dimensions from the ratios (EQ-Q1). */
  raw: Record<string, number>;
  section: SectionInput;
  /** One line per rounding / minimum step, in order, for the report. */
  log: string[];
  /** A thickness above the largest stock value: the section cannot be made from the list. */
  outOfStock: boolean;
}

const EPS = 1e-9;
export const roundUpTo = (x: number, inc: number) => Math.ceil(x / inc - EPS) * inc;
export function roundUpStock(t: number, stock: number[]): number | null {
  const s = [...stock].sort((a, b) => a - b).find((v) => v >= t - EPS);
  return s ?? null;
}

/** EQ-Q1 then EQ-Q2 for one web depth (or flat-bar depth) h. */
export function generateSection(h: number, r: RatioSet, qd: QuickDesignInput): Generated {
  const log: string[] = [];
  let outOfStock = false;
  const thick = (name: string, raw: number) => {
    const st = roundUpStock(raw, qd.stock_mm);
    let v = st ?? Math.max(...qd.stock_mm);
    if (st === null) {
      outOfStock = true;
      log.push(`${name}: ${raw.toFixed(2)} mm exceeds the largest stock thickness ${v} mm`);
    } else if (st !== raw) log.push(`${name}: ${raw.toFixed(2)} → ${st} mm (stock)`);
    if (v < qd.min.t_mm) {
      log.push(`${name}: ${v} → ${qd.min.t_mm} mm (minimum thickness)`);
      v = qd.min.t_mm;
    }
    return v;
  };
  const depth = (name: string, raw: number, min: number) => {
    let v = roundUpTo(raw, qd.increment_mm);
    if (Math.abs(v - raw) > EPS) log.push(`${name}: ${raw.toFixed(2)} → ${v} mm (increment ${qd.increment_mm} mm)`);
    if (v < min) {
      log.push(`${name}: ${v} → ${min} mm (minimum)`);
      v = min;
    }
    return v;
  };
  if (r.type === 'T') {
    const raw = { hw_mm: h, tw_mm: r.tw * h, bf_mm: r.bf * h, tf_mm: r.tf * h };
    // Step 2 (thicknesses) before step 3 (depths and widths); minimums last within each.
    const tw = thick('t_w', raw.tw_mm);
    const tf = thick('t_f', raw.tf_mm);
    const hw = depth('h_w', raw.hw_mm, qd.min.hw_mm);
    const bf = depth('b_f', raw.bf_mm, qd.min.bf_mm);
    return { raw, section: { type: 'T', hw_mm: hw, tw_mm: tw, bf_mm: bf, tf_mm: tf }, log, outOfStock };
  }
  const raw = { h_mm: h, t_mm: r.t * h };
  const t = thick('t', raw.t_mm);
  const hh = depth('h', raw.h_mm, qd.min.hw_mm);
  return { raw, section: { type: 'flat', h_mm: hh, t_mm: t }, log, outOfStock };
}

/** Field checks for the quick-design settings (they never block the main calculation). */
export function validateQuickDesign(qd: QuickDesignInput): string[] {
  const e: string[] = [];
  const pos = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!Array.isArray(qd.stock_mm) || qd.stock_mm.length === 0 || !qd.stock_mm.every(pos)) e.push('Stock thicknesses: give at least one positive value.');
  if (!pos(qd.increment_mm)) e.push('Increment must be positive.');
  for (const [k, v] of Object.entries(qd.min)) if (!(typeof v === 'number' && Number.isFinite(v) && v >= 0)) e.push(`Minimum ${k} must be zero or more.`);
  for (const [fam, r] of Object.entries(qd.ratios)) {
    if (!r) continue;
    const vals = r.type === 'T' ? [r.tw, r.bf, r.tf] : [r.t];
    if (!vals.every(pos)) e.push(`Ratios for ${fam}: all must be positive.`);
  }
  return e;
}

/** Inputs with the family's section replaced. */
export function withSection(inp: ProjectInputs, family: FamilyKey, section: SectionInput): ProjectInputs {
  const d = structuredClone(inp);
  if (family === 'stiffener') d.stiffeners.section = section;
  else if (family === 'girder' && d.girders) d.girders.section = section;
  else if (family === 'transverse' && d.transverses) d.transverses.section = section;
  else if (family === 'vgirder' && d.vgirders) d.vgirders.section = section;
  else throw new Error(`No ${family} in this design.`);
  return d;
}

export function sectionOf(inp: ProjectInputs, family: FamilyKey): SectionInput | null {
  return family === 'stiffener' ? inp.stiffeners.section : family === 'girder' ? inp.girders?.section ?? null : family === 'transverse' ? inp.transverses?.section ?? null : inp.vgirders?.section ?? null;
}

// ---- "Find h_w" (01 §16) ----------------------------------------------------------------------
export interface ScanRow {
  h: number;
  gen: Generated;
  status: CalcResult['status'];
  U: number;
  governing: string;
  massPerArea: number;
  feasible: boolean;
}

/** Evaluate one candidate with the ordinary engine (rule 8). */
export function evaluateCandidate(inp: ProjectInputs, family: FamilyKey, h: number, r: RatioSet, qd: QuickDesignInput): ScanRow {
  const gen = generateSection(h, r, qd);
  const res = runCalculation(withSection(inp, family, gen.section));
  const U = res.governing?.U ?? NaN;
  return {
    h,
    gen,
    status: res.status,
    U,
    governing: res.governing ? `${res.governing.title} on ${res.governing.target}` : res.status,
    massPerArea: res.mass.perArea_kg_m2,
    feasible: res.status === 'PASS' && !gen.outOfStock,
  };
}

export interface ScanResult {
  rows: ScanRow[];
  /** First feasible depth, or null if none in range. */
  first: ScanRow | null;
  /** Depths after the first feasible one that fail again (non-monotone behaviour, reported). */
  nonMonotone: ScanRow[];
}

/** Step h up through the rounded grid from h0 to hMax until all checks pass, then N more steps to
 *  check monotonicity rather than assume it. A generator so the UI can run it in slices. */
export function* scanDepth(evaluate: (h: number) => ScanRow, h0: number, hMax: number, inc: number, N = 5): Generator<ScanRow, ScanResult> {
  const rows: ScanRow[] = [];
  let first: ScanRow | null = null;
  let after = 0;
  for (let h = roundUpTo(h0, inc); h <= hMax + EPS; h += inc) {
    const row = evaluate(h);
    rows.push(row);
    yield row;
    if (first) {
      after++;
      if (after >= N) break;
    } else if (row.feasible) first = row;
  }
  const nonMonotone = first ? rows.filter((x) => x.h > first!.h && !x.feasible) : [];
  return { rows, first, nonMonotone };
}

/** Run a scan to completion (tests, small cases). */
export function runScan(gen: Generator<ScanRow, ScanResult>): ScanResult {
  let it = gen.next();
  while (!it.done) it = gen.next();
  return it.value;
}

// ---- One-at-a-time sensitivity (01 §13: ±10 % on span, spacing, web depth, t) -------------------
export interface SensitivityRow {
  key: string;
  label: string;
  /** Governing U at −δ and +δ (NaN if that variant is not a valid design, e.g. an input error). */
  minus: number;
  plus: number;
  note?: string;
}

export function sensitivity(inp: ProjectInputs, delta = 0.1): { base: number; rows: SensitivityRow[] } {
  const base = runCalculation(inp).governing?.U ?? NaN;
  const w = familyWords(planeOf(inp.structureType));
  const U = (d: ProjectInputs) => {
    const r = runCalculation(d);
    return r.status === 'PASS' || r.status === 'FAIL' ? r.governing!.U : NaN;
  };
  const vary = (f: (d: ProjectInputs, k: number) => void) => [1 - delta, 1 + delta].map((k) => {
    const d = structuredClone(inp);
    f(d, k);
    return U(d);
  }) as [number, number];
  const rows: SensitivityRow[] = [];
  const push = (key: string, label: string, f: (d: ProjectInputs, k: number) => void, note?: string) => {
    const [minus, plus] = vary(f);
    rows.push({ key, label, minus, plus, note });
  };
  const bd = inp.boundary;
  if (bd.shape === 'rectangle') {
    push('span', `${w.stiffener.one} span (panel length)`, (d, k) => {
      const b = d.boundary as { span_mm: number };
      b.span_mm *= k;
      if (d.girders) d.girders.positions_mm = d.girders.positions_mm.map((y) => y * k);
      d.plateLoads.forEach((p) => ((p.y1_mm *= k), (p.y2_mm *= k)));
      d.memberLoads.forEach((l) => (l.kind === 'point' ? (l.x_mm *= k) : ((l.x1_mm *= k), (l.x2_mm *= k))));
    }, 'girder positions and loads scale with it');
  } else
    push('radius', 'Boundary radius R', (d, k) => {
      (d.boundary as { radius_mm: number }).radius_mm *= k;
      if (d.girders) d.girders.positions_mm = d.girders.positions_mm.map((y) => y * k);
      if (d.vgirders) d.vgirders.positions_mm = d.vgirders.positions_mm.map((x) => x * k);
      d.memberLoads = [];
      d.girderLoads = [];
      d.plateLoads = [];
    }, 'positions scale with it; equipment loads left out');
  push('spacing', `${w.stiffener.one} spacing`, (d, k) => void (d.stiffeners.spacing_mm *= k), 'the number of members may change');
  push('t', 'Plate thickness', (d, k) => void (d.plate.t_mm *= k));
  for (const fam of ['stiffener', 'transverse', 'girder', 'vgirder'] as FamilyKey[]) {
    const sec = sectionOf(inp, fam);
    if (!sec) continue;
    push(`hw.${fam}`, `${w[fam].one} web depth`, (d, k) => {
      const s = sectionOf(d, fam)!;
      if (s.type === 'T') s.hw_mm *= k;
      else s.h_mm *= k;
    });
  }
  return { base, rows };
}
