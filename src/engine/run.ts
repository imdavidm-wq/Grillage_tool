// Calculation orchestration (Stage 2).
// One level (no girders): Stage 1 path — closed-form single-span stiffeners.
// Two levels (girders): Method A = rigid-support series model (stiffeners on rigid girders,
// then girders by Roark closed form; hand-checkable); Method B = coupled beam-grid model of
// all members (preferred, D-B). The verdict uses Method B; Method A is reported beside it.
// Order (01 §5.2): validate → layout & loads → members → plate panels → checks →
// audits → warnings → status. The returned record is rendered by UI and report alike.

import type { EndCondition, ProjectInputs } from './types';
import { validateInputs, countStiffeners, type InputError } from './validate';
import { RecordBuilder, tex, type Step, type StepGroup } from './record';
import { solveBeam, beamSteps, type BeamLoad, type Extreme } from './beam1d';
import { computeSection, sectionSteps, fibreStresses, type SectionProps } from './section';
import { effectiveBreadth, type EffectiveBreadthResult } from './effectiveBreadth';
import { platePanel, type PlateResult } from './plate';
import { solveGrid, scanRoots, GridError, type GridMember, type GridMemberResult, type GridNode } from './beamGrid';

export const ENGINE_VERSION = '0.2.0';

export type Status = 'INPUT ERROR' | 'CALCULATION INVALID' | 'PASS' | 'FAIL';

export interface CheckResult {
  id: string;
  target: string;
  title: string;
  demand: number;
  capacity: number;
  unit: string;
  U: number;
  ref: string;
}

export interface AuditResult {
  id: string;
  title: string;
  residual: number;
  tolerance: number;
  pass: boolean;
}

export interface Warning {
  id: string;
  kind: 'applicability' | 'informational';
  target: string;
  message: string;
}

/** Common view of a member's response, from the closed form or the grid solver. */
export interface BeamResponse {
  L: number;
  end: EndCondition | 'grid';
  RA: number;
  RB: number;
  MA: number;
  MB: number;
  V: (x: number, side?: 'left' | 'right') => number;
  M: (x: number) => number;
  v: (x: number) => number;
  breakpoints: number[];
  Mmax: Extreme;
  Mmin: Extreme;
  Vabs: Extreme;
  vmax: Extreme;
  /** Positions of supports / connections along the member (for drawings). */
  supportS: number[];
}

export interface MemberResult {
  name: string;
  family: 'stiffener' | 'girder';
  stiffeners: number[];
  tributary_mm: number;
  loads: BeamLoad[];
  sol: BeamResponse;
  eb: EffectiveBreadthResult;
  section: SectionProps;
  plateFibre: { min: number; max: number };
  flangeFibre: { min: number; max: number };
  tauMax: number;
  equipmentShare: number;
  deflection: { value: number; x: number; limit: number; basis: string };
}

export interface PlateGroup {
  name: string;
  width_mm: number;
  length_mm: number;
  count: number;
  result: PlateResult;
}

export interface ComparisonRow {
  member: string;
  UA: number;
  checkA: string;
  UB: number;
  checkB: string;
}

export interface CalcResult {
  engineVersion: string;
  status: Status;
  outsideValidatedRange: boolean;
  verdict: string;
  inputErrors: InputError[];
  inputs: ProjectInputs;
  p_MPa: number;
  sideSign: number;
  positions_mm: number[];
  girderPositions_mm: number[];
  tributaries_mm: number[];
  edgeStrips_mm: [number, number];
  /** Load delivered straight to the side boundaries by the edge strips (pressure + footprints), N. */
  edgeLoad_N: number;
  members: MemberResult[];
  plates: PlateGroup[];
  checks: CheckResult[];
  governing: CheckResult | null;
  audits: AuditResult[];
  warnings: Warning[];
  mass: { plate_kg: number; stiffeners_kg: number; girders_kg: number; total_kg: number; perArea_kg_m2: number };
  sensitivity: { title: string; governing: CheckResult | null } | null;
  /** Two-level runs: Method A (series, rigid supports) vs Method B (coupled). */
  comparison: {
    rows: ComparisonRow[];
    girderLoads: { girder: string; A: number; B: number }[];
    supportFlexibility: number;
    /** Method A girder results (closed form) and stiffener end reactions on the top/bottom boundaries. */
    girderA: { name: string; RA: number; RB: number; Mmax: number }[];
    stiffenerEndsA_N: number;
  } | null;
  ledger: { label: string; value_N: number }[];
  groups: StepGroup[];
}

export interface RunOptions {
  /** Test hook for fault injection (V-U2): force the named audit to fail. */
  faultInject?: string;
}

const AUDIT_TOL = 1e-9;

export function runCalculation(inputs: ProjectInputs, opts: RunOptions = {}): CalcResult {
  const inputErrors = validateInputs(inputs);
  const empty: CalcResult = {
    engineVersion: ENGINE_VERSION,
    status: 'INPUT ERROR',
    outsideValidatedRange: false,
    verdict: 'INPUT ERROR',
    inputErrors,
    inputs,
    p_MPa: NaN,
    sideSign: 1,
    positions_mm: [],
    girderPositions_mm: [],
    tributaries_mm: [],
    edgeStrips_mm: [NaN, NaN],
    edgeLoad_N: NaN,
    members: [],
    plates: [],
    checks: [],
    governing: null,
    audits: [],
    warnings: [],
    mass: { plate_kg: NaN, stiffeners_kg: NaN, girders_kg: NaN, total_kg: NaN, perArea_kg_m2: NaN },
    sensitivity: null,
    comparison: null,
    ledger: [],
    groups: [],
  };
  if (inputErrors.length > 0) return empty;
  try {
    return calculate(inputs, opts);
  } catch (e) {
    if (e instanceof GridError) return { ...empty, inputErrors: [{ field: 'structure', message: e.message }] };
    throw e;
  }
}

function calculate(inputs: ProjectInputs, opts: RunOptions): CalcResult {
  const rb = new RecordBuilder();
  const { panel, plate, material: mat, stiffeners: st, criteria: cr } = inputs;
  const B = panel.width_mm;
  const L = panel.span_mm;
  const s = st.spacing_mm;
  const E = mat.E_MPa;
  const girders = inputs.girders;
  const ys = girders ? [...girders.positions_mm].sort((a, b) => a - b) : [];

  // ---- Loads and layout -------------------------------------------------------------
  const p = inputs.pressure.unit === 'kPa' ? inputs.pressure.value / 1000 : inputs.pressure.value;
  const sideSign = inputs.pressure.side === 'plate' ? 1 : -1;
  const n = countStiffeners(B, s);
  const xs = Array.from({ length: n }, (_, i) => (i + 1) * s);
  const lines = [0, ...xs, B];
  const trib = xs.map((_, i) => (lines[i + 2]! - lines[i]!) / 2);
  const strips: [number, number] = [xs[0]! / 2, (B - xs[n - 1]!) / 2];
  const stripLo = xs.map((_, i) => (lines[i]! + lines[i + 1]!) / 2);
  const stripHi = xs.map((_, i) => (lines[i + 1]! + lines[i + 2]!) / 2);
  const overlap = (a1: number, a2: number, b1: number, b2: number) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));

  // Equipment footprints on plating (route (a), EQ-26)
  const plateLoads = inputs.plateLoads ?? [];
  let plateEdge = 0;
  for (const pl of plateLoads) {
    const q = (pl.P_N * pl.factor) / ((pl.x2_mm - pl.x1_mm) * (pl.y2_mm - pl.y1_mm));
    plateEdge += q * (overlap(pl.x1_mm, pl.x2_mm, 0, stripLo[0]!) + overlap(pl.x1_mm, pl.x2_mm, stripHi[n - 1]!, B)) * (pl.y2_mm - pl.y1_mm);
  }
  const edgeLoad = p * (strips[0] + strips[1]) * L + plateEdge;

  const gL = rb.group('loads', 'Loads and load routing');
  gL.steps.push({
    id: 'loads.p',
    title: 'Design pressure (converted to internal units)',
    category: 'NUM',
    ref: 'EQ-N4',
    symbolic: inputs.pressure.unit === 'kPa' ? 'p = \\frac{p_{kPa}}{1000}' : 'p = p_{MPa}',
    substituted: inputs.pressure.unit === 'kPa' ? `p = \\frac{${tex(inputs.pressure.value)}}{1000}` : `p = ${tex(p)}`,
    result: { value: p, unit: 'MPa' },
    note: `Pressure acts on the ${inputs.pressure.side === 'plate' ? 'plated side (plating in compression where stiffeners sag)' : 'stiffener side'}.`,
  });
  gL.steps.push({
    id: 'loads.n',
    title: 'Number of stiffeners (at x = s, 2s, … inside the panel)',
    category: 'IDL',
    ref: 'EQ-16',
    result: { value: n, unit: '' },
    note: `Stiffener positions x = ${xs.map((x) => x.toFixed(0)).join(', ')} mm. Tributary breadth = half the distance to each neighbouring line; the strips between the side boundaries and the outer stiffeners deliver half their load directly to the boundary (B12 convention).`,
  });
  gL.steps.push({
    id: 'loads.w',
    title: 'Line load on a stiffener of tributary breadth s (pressure to line load)',
    category: 'IDL',
    ref: 'EQ-16',
    symbolic: 'w = p\\,s',
    substituted: `w = ${tex(p)}\\cdot${tex(s)}`,
    result: { value: p * s, unit: 'N/mm' },
  });
  plateLoads.forEach((pl, i) => {
    const A = (pl.x2_mm - pl.x1_mm) * (pl.y2_mm - pl.y1_mm);
    gL.steps.push({
      id: `loads.plate${i + 1}`,
      title: `${pl.label?.trim() || `Footprint load ${i + 1}`} on plating: equivalent pressure over the footprint`,
      category: 'IDL',
      ref: 'EQ-26',
      symbolic: 'q_e = \\frac{P\\,f}{(x_2 - x_1)(y_2 - y_1)}',
      substituted: `q_e = \\frac{${tex(pl.P_N)}\\cdot${tex(pl.factor)}}{${tex(pl.x2_mm - pl.x1_mm)}\\cdot${tex(pl.y2_mm - pl.y1_mm)}}`,
      result: { value: (pl.P_N * pl.factor) / A, unit: 'MPa' },
      note: 'Routed to each stiffener as a patch load q_e × (overlap of the footprint with its tributary strip) over y₁–y₂; overlap with the edge strips goes to the side boundary. Local plate bending under the footprint is NOT checked.',
    });
  });

  const loadsFor = (k: number): BeamLoad[] => {
    const loads: BeamLoad[] = [{ kind: 'udl', w: p * trib[k - 1]!, x1: 0, x2: L, label: 'Pressure' }];
    inputs.memberLoads
      .filter((ld) => ld.stiffener === k)
      .forEach((ld, j) => {
        const lbl = ld.label?.trim() || `Equipment ${j + 1}`;
        if (ld.kind === 'point') loads.push({ kind: 'point', P: ld.P_N * ld.factor, a: ld.x_mm, label: lbl });
        else loads.push({ kind: 'udl', w: ld.w_N_per_mm * ld.factor, x1: ld.x1_mm, x2: ld.x2_mm, label: lbl });
      });
    plateLoads.forEach((pl, j) => {
      const q = (pl.P_N * pl.factor) / ((pl.x2_mm - pl.x1_mm) * (pl.y2_mm - pl.y1_mm));
      const ov = overlap(pl.x1_mm, pl.x2_mm, stripLo[k - 1]!, stripHi[k - 1]!);
      if (ov > 0) loads.push({ kind: 'udl', w: q * ov, x1: pl.y1_mm, x2: pl.y2_mm, label: pl.label?.trim() || `Footprint load ${j + 1}` });
    });
    return loads;
  };

  const sigAllow = cr.fBending * mat.sigmaY_MPa;
  const tauAllow = (cr.fShear * mat.sigmaY_MPa) / Math.sqrt(3);
  const memberChecks = (name: string, sec: SectionProps, sol: BeamResponse, defl: { value: number; limit: number }) => {
    const fMax = fibreStresses(sec, sol.Mmax.value, sideSign);
    const fMin = fibreStresses(sec, sol.Mmin.value, sideSign);
    const plateAbs = Math.max(Math.abs(fMax.plate), Math.abs(fMin.plate));
    const flangeAbs = Math.max(Math.abs(fMax.flange), Math.abs(fMin.flange));
    const tau = Math.abs(sol.Vabs.value) / sec.Av;
    const list: CheckResult[] = [
      { id: 'member.flange', target: name, title: 'Bending stress, stiffener tip', demand: flangeAbs, capacity: sigAllow, unit: 'MPa', U: flangeAbs / sigAllow, ref: 'EQ-40/42' },
      { id: 'member.plate', target: name, title: 'Bending stress, plate fibre', demand: plateAbs, capacity: sigAllow, unit: 'MPa', U: plateAbs / sigAllow, ref: 'EQ-40/42' },
      { id: 'member.shear', target: name, title: 'Web shear stress', demand: tau, capacity: tauAllow, unit: 'MPa', U: tau / tauAllow, ref: 'EQ-41/42' },
      { id: 'member.deflection', target: name, title: 'Member deflection', demand: Math.abs(defl.value), capacity: defl.limit, unit: 'mm', U: Math.abs(defl.value) / defl.limit, ref: 'EQ-43' },
    ];
    return { list, fMax, fMin, tau };
  };

  const ctx: Ctx = { inputs, rb, p, sideSign, n, xs, ys, trib, strips, loadsFor, memberChecks, edgeLoad, plateEdge };
  const part = girders ? twoLevel(ctx) : oneLevel(ctx);
  const { members, checks, audits, warnings } = part;

  // ---- Plate panels -----------------------------------------------------------------
  const gaps = lines.slice(1).map((x, i) => x - lines[i]!);
  const segLines = [0, ...ys, L];
  const segs = segLines.slice(1).map((y, i) => y - segLines[i]!);
  const panelMap = new Map<string, { w: number; l: number; count: number }>();
  for (const gw of gaps)
    for (const sl of segs) {
      const key = `${gw.toPrecision(12)}|${sl.toPrecision(12)}`;
      const ex = panelMap.get(key);
      if (ex) ex.count++;
      else panelMap.set(key, { w: gw, l: sl, count: 1 });
    }
  const plates: PlateGroup[] = [];
  let pi = 0;
  const pAllow = cr.fPlate * mat.sigmaY_MPa;
  for (const { w: width, l: len, count } of panelMap.values()) {
    pi++;
    const name = `Plate panel ${width.toFixed(0)} × ${len.toFixed(0)} mm`;
    const res = platePanel(len, width, plate.t_mm, p, E, plate.edgeCondition, `p${pi}`);
    plates.push({ name, width_mm: width, length_mm: len, count, result: res });
    const g = rb.group(`p${pi}`, `${name} (${count} panel${count > 1 ? 's' : ''}), ${plate.edgeCondition === 'clamped' ? 'edges clamped' : 'edges simply supported'}`);
    g.steps.push(...res.steps);
    checks.push({ id: 'plate.stress', target: name, title: 'Plate bending stress', demand: res.sigmaMax, capacity: pAllow, unit: 'MPa', U: res.sigmaMax / pAllow, ref: 'EQ-35/36/42' });
    if (cr.plateDeflectionRatio !== null) {
      const lim = res.b / cr.plateDeflectionRatio;
      checks.push({ id: 'plate.deflection', target: name, title: 'Plate deflection', demand: res.deflection, capacity: lim, unit: 'mm', U: res.deflection / lim, ref: 'EQ-43' });
    }
    if (res.deltaOverT > 0.5)
      warnings.push({ id: 'EQ-W1', kind: 'applicability', target: name, message: `Plate deflection/thickness = ${res.deltaOverT.toFixed(2)} > 0.5: outside small-deflection plate theory (Roark 7th §11.11).` });
    if (res.interpolated)
      warnings.push({ id: 'EQ-W10', kind: 'informational', target: name, message: `Plate coefficients interpolated at a/b = ${res.ab.toFixed(3)}.` });
  }
  if (Math.abs(mat.nu - 0.3) > 0.005)
    warnings.push({ id: 'EQ-W12', kind: 'informational', target: 'Plate panels', message: `Roark Table 11.4 coefficients are for ν = 0.3; input ν = ${mat.nu}.` });
  if (plateLoads.length > 0)
    warnings.push({ id: 'EQ-W13', kind: 'informational', target: 'Plate panels', message: 'Plating under equipment footprints is checked for the uniform design pressure only; local bending under the footprint load is not checked (proposal 04 §6, M3).' });

  // ---- Generic audits -----------------------------------------------------------------
  const widthSum = trib.reduce((a, b) => a + b, 0) + strips[0] + strips[1];
  const aud04 = Math.abs(widthSum - B) / B;
  audits.splice(1, 0, { id: 'AUD-04', title: 'Tributary breadths + boundary strips = panel width', residual: aud04, tolerance: AUDIT_TOL, pass: aud04 <= AUDIT_TOL });
  const finite = checks.every((c) => Number.isFinite(c.U) && Number.isFinite(c.demand));
  audits.push({ id: 'AUD-08', title: 'All results finite (no NaN or infinity)', residual: finite ? 0 : 1, tolerance: 0, pass: finite });
  if (opts.faultInject)
    for (const a of audits)
      if (a.id === opts.faultInject) {
        a.residual = 1;
        a.pass = false;
      }

  // ---- Mass ---------------------------------------------------------------------------
  const plateKg = mat.rho_kg_m3 * plate.t_mm * B * L * 1e-9;
  const stiffKg = members.filter((m) => m.family === 'stiffener').reduce((acc, m) => acc + m.section.A_stiffener * L * 1e-9 * mat.rho_kg_m3 * m.stiffeners.length, 0);
  const girdKg = members.filter((m) => m.family === 'girder').reduce((acc, m) => acc + m.section.A_stiffener * B * 1e-9 * mat.rho_kg_m3, 0);
  const total = plateKg + stiffKg + girdKg;
  const mass = { plate_kg: plateKg, stiffeners_kg: stiffKg, girders_kg: girdKg, total_kg: total, perArea_kg_m2: total / (B * L * 1e-6) };

  // ---- Status (02 §F; D-A) -------------------------------------------------------------
  const governing = checks.reduce<CheckResult | null>((g, c) => (!g || c.U > g.U ? c : g), null);
  const auditsOk = audits.every((a) => a.pass);
  const outside = warnings.some((w) => w.kind === 'applicability');
  const status: Status = !auditsOk ? 'CALCULATION INVALID' : governing && governing.U > 1 ? 'FAIL' : 'PASS';
  const verdict = status === 'CALCULATION INVALID' ? status : outside ? `${status} – OUTSIDE VALIDATED RANGE` : status;

  return {
    engineVersion: ENGINE_VERSION,
    status,
    outsideValidatedRange: outside && auditsOk,
    verdict,
    inputErrors: [],
    inputs,
    p_MPa: p,
    sideSign,
    positions_mm: xs,
    girderPositions_mm: ys,
    tributaries_mm: trib,
    edgeStrips_mm: strips,
    edgeLoad_N: edgeLoad,
    members,
    plates,
    checks,
    governing: auditsOk ? governing : null,
    audits,
    warnings,
    mass,
    sensitivity: auditsOk ? part.sensitivity : null,
    comparison: part.comparison,
    ledger: part.ledger,
    groups: rb.groups,
  };
}

// =====================================================================================
interface Ctx {
  inputs: ProjectInputs;
  rb: RecordBuilder;
  p: number;
  sideSign: number;
  n: number;
  xs: number[];
  ys: number[];
  trib: number[];
  strips: [number, number];
  loadsFor: (k: number) => BeamLoad[];
  memberChecks: (
    name: string,
    sec: SectionProps,
    sol: BeamResponse,
    defl: { value: number; limit: number },
  ) => { list: CheckResult[]; fMax: { plate: number; flange: number }; fMin: { plate: number; flange: number }; tau: number };
  edgeLoad: number;
  plateEdge: number;
}

interface Part {
  members: MemberResult[];
  checks: CheckResult[];
  audits: AuditResult[];
  warnings: Warning[];
  sensitivity: CalcResult['sensitivity'];
  comparison: CalcResult['comparison'];
  ledger: CalcResult['ledger'];
}

const loadTotal = (loads: BeamLoad[]) => loads.reduce((s, ld) => s + (ld.kind === 'point' ? ld.P : ld.w * (ld.x2 - ld.x1)), 0);

function appliedTotal(inp: ProjectInputs, p: number): number {
  const eq = inp.memberLoads.reduce((a, ld) => a + (ld.kind === 'point' ? ld.P_N * ld.factor : ld.w_N_per_mm * ld.factor * (ld.x2_mm - ld.x1_mm)), 0);
  const gl = (inp.girderLoads ?? []).reduce((a, ld) => a + (ld.kind === 'point' ? ld.P_N * ld.factor : ld.w_N_per_mm * ld.factor * (ld.x2_mm - ld.x1_mm)), 0);
  const pl = (inp.plateLoads ?? []).reduce((a, ld) => a + ld.P_N * ld.factor, 0);
  return p * inp.panel.width_mm * inp.panel.span_mm + eq + gl + pl;
}

function memberWarnings(warnings: Warning[], name: string, eb: EffectiveBreadthResult, sec: SectionProps, share: number, span: number, ctx: Ctx, plateComp: number) {
  const { E_MPa: E, nu } = ctx.inputs.material;
  if (eb.capped) warnings.push({ id: 'EQ-W5', kind: 'informational', target: name, message: 'Faulkner effective breadth exceeded the tributary breadth and was capped at b_e = b.' });
  if (eb.fallback)
    warnings.push({
      id: 'EQ-W11',
      kind: 'applicability',
      target: name,
      message: `Point/patch loads cause ${(share * 100).toFixed(0)}% of the peak moment; shear-lag breadth for uniform load is not applicable, b_e = b/2 used.`,
    });
  if (sec.naInPlate) warnings.push({ id: 'EQ-W9', kind: 'informational', target: name, message: 'Neutral axis lies within the plate thickness; plate-face stresses use M·c/I directly.' });
  const LH = span / sec.H_mm;
  if (LH < 10) warnings.push({ id: 'EQ-W3', kind: 'applicability', target: name, message: `Span/depth = ${LH.toFixed(1)} < 10: shear deformation (neglected) may be significant.` });
  const t = ctx.inputs.plate.t_mm;
  const sigCr = ((4 * Math.PI ** 2 * E) / (12 * (1 - nu ** 2))) * (t / ctx.inputs.stiffeners.spacing_mm) ** 2;
  if (plateComp > 0.75 * sigCr)
    warnings.push({
      id: 'EQ-W2',
      kind: 'applicability',
      target: name,
      message: `Plating compressive stress ${plateComp.toFixed(1)} MPa exceeds 0.75·σ_cr = ${(0.75 * sigCr).toFixed(1)} MPa (σ_cr = 4π²E(t/s)²/12(1−ν²)); compression effective width (Faulkner Part II) would govern and is not modelled.`,
    });
}

function sectionGroup(rb: RecordBuilder, prefix: string, title: string, eb: EffectiveBreadthResult, sec: SectionProps, E: number) {
  const g = rb.group(prefix, title);
  g.steps.push(...eb.steps, ...sectionSteps(sec, `${prefix}.sec`));
  g.steps.push({
    id: `${prefix}.EI`,
    title: 'Flexural rigidity',
    category: 'REF',
    ref: 'EQ-17/18',
    symbolic: 'EI',
    substituted: `EI = ${tex(E)}\\cdot${tex(sec.I)}`,
    result: { value: E * sec.I, unit: 'N mm^2' },
  });
  return g;
}

function stressSteps(prefix: string, sec: SectionProps, M: number, Vabs: number, sideSign: number): Step[] {
  return [
    {
      id: `${prefix}.sf`,
      title: 'Bending stress at stiffener tip (governing moment)',
      category: 'REF',
      ref: 'EQ-40',
      symbolic: '\\sigma_f = \\frac{M}{Z_f}',
      substituted: `\\sigma_f = \\frac{${tex(M)}}{${tex(sec.Z_flange)}}`,
      result: { value: fibreStresses(sec, M, sideSign).flange, unit: 'MPa' },
      note: 'Sign: tension positive.',
    },
    {
      id: `${prefix}.sp`,
      title: 'Bending stress at plate outer fibre (governing moment)',
      category: 'REF',
      ref: 'EQ-40',
      symbolic: '\\sigma_p = -\\frac{M}{Z_p}',
      substituted: `\\sigma_p = -\\frac{${tex(M)}}{${tex(sec.Z_plateOuter)}}`,
      result: { value: fibreStresses(sec, M, sideSign).plate, unit: 'MPa' },
      note: 'Sign: tension positive. Plate-side pressure with sagging puts the plating in compression.',
    },
    {
      id: `${prefix}.tau`,
      title: 'Average web shear stress',
      category: 'IDL',
      ref: 'EQ-41',
      symbolic: '\\tau = \\frac{|V|_{max}}{A_v}',
      substituted: `\\tau = \\frac{${tex(Vabs)}}{${tex(sec.Av)}}`,
      result: { value: Vabs / sec.Av, unit: 'MPa' },
    },
  ];
}

// ---- One level (Stage 1 path, closed form) ------------------------------------------------
function oneLevel(ctx: Ctx): Part {
  const { inputs, rb, n, trib, loadsFor, memberChecks, sideSign, p } = ctx;
  const { panel, plate, material: mat, stiffeners: st, criteria: cr } = inputs;
  const L = panel.span_mm;
  const E = mat.E_MPa;
  const groupsMap = new Map<string, number[]>();
  for (let k = 1; k <= n; k++) {
    const key = JSON.stringify({ t: trib[k - 1]!.toPrecision(12), l: loadsFor(k).slice(1) });
    groupsMap.set(key, [...(groupsMap.get(key) ?? []), k]);
  }
  const members: MemberResult[] = [];
  const warnings: Warning[] = [];
  const checks: CheckResult[] = [];
  const audits: AuditResult[] = [];
  let gi = 0;
  for (const ks of groupsMap.values()) {
    gi++;
    const k0 = ks[0]!;
    const name = ks.length === 1 ? `Stiffener ${k0}` : `Stiffeners ${ks.join(', ')}`;
    const prefix = `m${gi}`;
    const loads = loadsFor(k0);
    const tribK = trib[k0 - 1]!;
    const share = equipmentShare(loads, (ld) => solveBeam(L, 1, st.endCondition, ld));
    const eb = effectiveBreadth(st.effectiveBreadth.method, tribK, L, st.endCondition, st.effectiveBreadth.user_mm, share > 0.5, `${prefix}.eb`);
    const sec = computeSection(st.section, eb.be_mm, plate.t_mm, mat.rho_kg_m3);
    const sol = solveBeam(L, E * sec.I, st.endCondition, loads);
    const resp: BeamResponse = { ...sol, supportS: [0, L] };
    const defl = { value: sol.vmax.value, x: sol.vmax.x, limit: L / cr.memberDeflectionRatio, basis: 'absolute (rigid end supports)' };
    const mc = memberChecks(name, sec, resp, defl);
    checks.push(...mc.list);
    members.push({
      name,
      family: 'stiffener',
      stiffeners: ks,
      tributary_mm: tribK,
      loads,
      sol: resp,
      eb,
      section: sec,
      plateFibre: { min: Math.min(mc.fMax.plate, mc.fMin.plate), max: Math.max(mc.fMax.plate, mc.fMin.plate) },
      flangeFibre: { min: Math.min(mc.fMax.flange, mc.fMin.flange), max: Math.max(mc.fMax.flange, mc.fMin.flange) },
      tauMax: mc.tau,
      equipmentShare: share,
      deflection: defl,
    });
    const g = sectionGroup(rb, prefix, `${name}: tributary breadth ${tribK.toFixed(1)} mm, ${st.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends`, eb, sec, E);
    g.steps.push(...beamSteps(sol, `${prefix}.beam`));
    const Mgov = Math.abs(sol.Mmax.value) >= Math.abs(sol.Mmin.value) ? sol.Mmax.value : sol.Mmin.value;
    g.steps.push(...stressSteps(prefix, sec, Mgov, Math.abs(sol.Vabs.value), sideSign));
    memberWarnings(warnings, name, eb, sec, share, L, ctx, -Math.min(mc.fMax.plate, mc.fMin.plate, 0));

    const r = sol.residuals;
    audits.push({ id: 'AUD-03', title: `${name}: vertical equilibrium R_A + R_B = ΣP`, residual: r.forceRel, tolerance: AUDIT_TOL, pass: r.forceRel <= AUDIT_TOL });
    if (st.endCondition === 'SS')
      audits.push({ id: 'AUD-03', title: `${name}: moment closure M(L) = 0`, residual: r.momentEndRel, tolerance: AUDIT_TOL, pass: r.momentEndRel <= AUDIT_TOL });
    else {
      audits.push({ id: 'AUD-05', title: `${name}: end compatibility v(L) = 0 from case formulas`, residual: r.endDeflRel, tolerance: 1e-8, pass: r.endDeflRel <= 1e-8 });
      audits.push({ id: 'AUD-05', title: `${name}: end compatibility v′(L) = 0 from case formulas`, residual: r.endSlopeRel, tolerance: 1e-8, pass: r.endSlopeRel <= 1e-8 });
    }
    const datumRel = Math.abs(sec.I_altDatum - sec.I) / sec.I;
    audits.push({ id: 'AUD-09', title: `${name}: I_NA independent of datum`, residual: datumRel, tolerance: AUDIT_TOL, pass: datumRel <= AUDIT_TOL });
  }

  const applied = appliedTotal(inputs, p);
  const toStiff = members.reduce((a, m) => a + (m.sol.RA + m.sol.RB) * m.stiffeners.length, 0);
  const delivered = ctx.edgeLoad + toStiff;
  const aud01 = applied > 0 ? Math.abs(applied - delivered) / applied : Math.abs(delivered);
  audits.unshift({ id: 'AUD-01', title: 'Global: applied load = Σ stiffener reactions + boundary strips', residual: aud01, tolerance: AUDIT_TOL, pass: aud01 <= AUDIT_TOL });

  let gov: CheckResult | null = null;
  for (const m of members) {
    const sec2 = computeSection(st.section, m.tributary_mm / 2, plate.t_mm, mat.rho_kg_m3);
    const sol2 = solveBeam(L, E * sec2.I, st.endCondition, m.loads);
    for (const c of memberChecks(m.name, sec2, { ...sol2, supportS: [0, L] }, { value: sol2.vmax.value, limit: L / cr.memberDeflectionRatio }).list) if (!gov || c.U > gov.U) gov = c;
  }
  const ends = members.reduce((a, m) => a + m.sol.RA * m.stiffeners.length, 0);
  return {
    members,
    checks,
    audits,
    warnings,
    sensitivity: { title: 'Member checks repeated with b_e = s/2 (Clarkson, Faulkner PDF p. 14)', governing: gov },
    comparison: null,
    ledger: [
      { label: 'Applied (pressure × area + equipment)', value_N: applied },
      { label: 'Carried by stiffeners', value_N: toStiff },
      { label: '→ stiffener end A supports (bottom boundary)', value_N: ends },
      { label: '→ stiffener end B supports (top boundary)', value_N: toStiff - ends },
      { label: 'Edge strips direct to side boundaries', value_N: ctx.edgeLoad },
    ],
  };
}

/** Fraction of the peak moment due to equipment (non-pressure) loads; loads[0] is the pressure. */
function equipmentShare(loads: BeamLoad[], solve: (l: BeamLoad[]) => { Mmax: Extreme; Mmin: Extreme }): number {
  const eq = loads.slice(1);
  if (eq.length === 0) return 0;
  const t = solve(loads);
  const e = solve(eq);
  const mT = Math.max(Math.abs(t.Mmax.value), Math.abs(t.Mmin.value));
  const mE = Math.max(Math.abs(e.Mmax.value), Math.abs(e.Mmin.value));
  return mT > 0 ? mE / mT : 0;
}

/** Zero-moment points around the peak sagging moment (for C_L), or null if there is no sagging. */
function zeroMomentPoints(M: (s: number) => number, sPeak: number, Ltot: number): { value: number; s1: number; s2: number } | null {
  if (!(M(sPeak) > 0)) return null;
  let s1 = 0;
  let s2 = Ltot;
  scanRoots(M, 0, sPeak, (x) => (s1 = Math.max(s1, x)), 400);
  let found = false;
  scanRoots(M, sPeak, Ltot, (x) => {
    if (!found) {
      s2 = x;
      found = true;
    }
  }, 400);
  return { value: s2 - s1, s1, s2 };
}

function gridResponse(gm: GridMemberResult, first: number, last: number): BeamResponse {
  // Snap floating-point round-off (e.g. 1e-15 at a pinned end) to zero for display and checks.
  const mScale = Math.max(Math.abs(gm.Mmax.value), Math.abs(gm.Mmin.value));
  const snap = (x: number) => (Math.abs(x) <= 1e-9 * mScale ? 0 : x);
  return {
    L: gm.L,
    end: 'grid',
    RA: gm.delivered.get(first) ?? 0,
    RB: gm.delivered.get(last) ?? 0,
    MA: snap(gm.M(0)),
    MB: snap(gm.M(gm.L)),
    V: gm.V,
    M: gm.M,
    v: gm.v,
    breakpoints: gm.breakpoints,
    Mmax: { value: snap(gm.Mmax.value), x: gm.Mmax.x },
    Mmin: { value: snap(gm.Mmin.value), x: gm.Mmin.x },
    Vabs: gm.Vabs,
    vmax: gm.vmaxAbs,
    supportS: gm.nodeS,
  };
}

/** Largest deflection relative to the chord between adjacent support/connection nodes, per span. */
function relativeDeflection(gm: GridMemberResult, ratio: number): { value: number; x: number; limit: number; U: number } {
  let best = { value: 0, x: 0, limit: Infinity, U: 0 };
  for (let i = 0; i + 1 < gm.nodeS.length; i++) {
    const sa = gm.nodeS[i]!;
    const sb = gm.nodeS[i + 1]!;
    const wa = gm.nodeW[i]!;
    const wb = gm.nodeW[i + 1]!;
    const chord = (x: number) => wa + ((wb - wa) * (x - sa)) / (sb - sa);
    const lim = (sb - sa) / ratio;
    const consider = (x: number) => {
      const val = gm.v(x) - chord(x);
      const U = Math.abs(val) / lim;
      if (U > best.U) best = { value: val, x, limit: lim, U };
    };
    consider((sa + sb) / 2);
    scanRoots((x) => gm.slope(x) - (wb - wa) / (sb - sa), sa, sb, consider, 128);
  }
  return best;
}

// ---- Two levels: stiffeners on girders ----------------------------------------------------
function twoLevel(ctx: Ctx): Part {
  const { inputs, rb, n, xs, ys, trib, loadsFor, memberChecks, sideSign, p } = ctx;
  const { panel, plate, material: mat, stiffeners: st, criteria: cr } = inputs;
  const gi = inputs.girders!;
  const B = panel.width_mm;
  const L = panel.span_mm;
  const E = mat.E_MPa;
  const nG = ys.length;
  const hinged = gi.stiffenerConnection === 'hinged';
  const warnings: Warning[] = [];
  const checks: CheckResult[] = [];
  const audits: AuditResult[] = [];
  const members: MemberResult[] = [];

  const stiffNodesY = [0, ...ys, L];
  const solveStiffRigid = (loads: BeamLoad[], EI: number) => {
    const nodes: GridNode[] = stiffNodesY.map((y) => ({ x: 0, y, wFixed: true }));
    const g = solveGrid(nodes, [
      { name: 's', nodes: nodes.map((_, i) => i), EI, loads, fixedStart: st.endCondition === 'FF', fixedEnd: st.endCondition === 'FF', hinges: hinged ? ys.map((_, i) => i + 1) : [] },
    ]);
    return { g, gm: g.members[0]! };
  };

  // ---- Sections (from rigid-support moment diagrams, which do not depend on EI) -----------
  const stiffSec: { eb: EffectiveBreadthResult; sec: SectionProps; share: number }[] = [];
  for (let k = 1; k <= n; k++) {
    const loads = loadsFor(k);
    const share = equipmentShare(loads, (ld) => solveStiffRigid(ld, 1).gm);
    const rigid = solveStiffRigid(loads, 1).gm;
    const cl = zeroMomentPoints(rigid.M, rigid.Mmax.x, L);
    const eb = effectiveBreadth(st.effectiveBreadth.method, trib[k - 1]!, L, st.endCondition, st.effectiveBreadth.user_mm, share > 0.5, `s${k}.eb`, cl ?? undefined);
    stiffSec.push({ eb, sec: computeSection(st.section, eb.be_mm, plate.t_mm, mat.rho_kg_m3), share });
  }
  const gLines = [0, ...ys, L];
  const girderLoadsFor = (g: number): BeamLoad[] =>
    (inputs.girderLoads ?? [])
      .filter((ld) => ld.girder === g)
      .map((ld, j) =>
        ld.kind === 'point'
          ? { kind: 'point', P: ld.P_N * ld.factor, a: ld.x_mm, label: ld.label?.trim() || `Equipment ${j + 1}` }
          : { kind: 'udl', w: ld.w_N_per_mm * ld.factor, x1: ld.x1_mm, x2: ld.x2_mm, label: ld.label?.trim() || `Equipment ${j + 1}` },
      );

  // ---- Method A: series (rigid supports) ------------------------------------------------
  const A_stiff = Array.from({ length: n }, (_, i) => solveStiffRigid(loadsFor(i + 1), E * stiffSec[i]!.sec.I));
  // Reaction from stiffener k at girder g (node index g+1 in the stiffener line)
  const A_reac = (k: number, g: number) => A_stiff[k - 1]!.g.reactions.get(g + 1)!;
  const A_girderLoads = (g: number): BeamLoad[] => [
    ...xs.map((x, i) => ({ kind: 'point' as const, P: A_reac(i + 1, g), a: x, label: `Stiffener ${i + 1}` })),
    ...girderLoadsFor(g + 1),
  ];
  const girdSec: { eb: EffectiveBreadthResult; sec: SectionProps; share: number; breadth: number }[] = [];
  for (let g = 0; g < nG; g++) {
    const breadth = (gLines[g + 2]! - gLines[g]!) / 2;
    const loadsA = A_girderLoads(g);
    // Stiffener reactions are treated as distributed for the shear-lag rule; only girder equipment counts.
    const eq = girderLoadsFor(g + 1);
    let share = 0;
    if (eq.length) {
      const tA = solveBeam(B, 1, gi.endCondition, loadsA);
      const eA = solveBeam(B, 1, gi.endCondition, eq);
      const mT = Math.max(Math.abs(tA.Mmax.value), Math.abs(tA.Mmin.value));
      share = mT > 0 ? Math.max(Math.abs(eA.Mmax.value), Math.abs(eA.Mmin.value)) / mT : 0;
    }
    const eb = effectiveBreadth(gi.effectiveBreadth.method, breadth, B, gi.endCondition, gi.effectiveBreadth.user_mm, share > 0.5, `g${g + 1}.eb`);
    girdSec.push({ eb, sec: computeSection(gi.section, eb.be_mm, plate.t_mm, mat.rho_kg_m3), share, breadth });
  }
  const A_gird = Array.from({ length: nG }, (_, g) => solveBeam(B, E * girdSec[g]!.sec.I, gi.endCondition, A_girderLoads(g)));

  // ---- Method B: coupled grid -------------------------------------------------------------
  const nodes: GridNode[] = [];
  const nodeId = new Map<string, number>();
  const node = (x: number, y: number, fixed: boolean) => {
    const key = `${x}|${y}`;
    if (!nodeId.has(key)) {
      nodeId.set(key, nodes.length);
      nodes.push({ x, y, wFixed: fixed });
    }
    return nodeId.get(key)!;
  };
  const gmembers: GridMember[] = [];
  xs.forEach((x, i) => {
    const ns = [node(x, 0, true), ...ys.map((y) => node(x, y, false)), node(x, L, true)];
    gmembers.push({ name: `Stiffener ${i + 1}`, nodes: ns, EI: E * stiffSec[i]!.sec.I, loads: loadsFor(i + 1), fixedStart: st.endCondition === 'FF', fixedEnd: st.endCondition === 'FF', hinges: hinged ? ns.slice(1, -1) : [] });
  });
  ys.forEach((y, g) => {
    const ns = [node(0, y, true), ...xs.map((x) => node(x, y, false)), node(B, y, true)];
    gmembers.push({ name: `Girder ${g + 1}`, nodes: ns, EI: E * girdSec[g]!.sec.I, loads: girderLoadsFor(g + 1), fixedStart: gi.endCondition === 'FF', fixedEnd: gi.endCondition === 'FF', hinges: [] });
  });
  const Bsol = solveGrid(nodes, gmembers);

  // ---- Member results (Method B governs) ---------------------------------------------------
  const rowsCmp: ComparisonRow[] = [];
  const maxU = (list: CheckResult[]) => list.reduce((a, c) => (c.U > a.U ? c : a), list[0]!);
  for (let k = 1; k <= n; k++) {
    const gm = Bsol.members[k - 1]!;
    const gmDef = gmembers[k - 1]!;
    const { eb, sec, share } = stiffSec[k - 1]!;
    const name = `Stiffener ${k}`;
    const resp = gridResponse(gm, gmDef.nodes[0]!, gmDef.nodes[gmDef.nodes.length - 1]!);
    const rd = relativeDeflection(gm, cr.memberDeflectionRatio);
    const defl = { value: rd.value, x: rd.x, limit: rd.limit, basis: 'relative to the chord between adjacent supports (girders may deflect)' };
    const mc = memberChecks(name, sec, resp, defl);
    checks.push(...mc.list);
    // Method A for comparison
    const aGm = A_stiff[k - 1]!.gm;
    const aResp = gridResponse(aGm, 0, stiffNodesY.length - 1);
    const aRd = relativeDeflection(aGm, cr.memberDeflectionRatio);
    const mA = memberChecks(name, sec, aResp, { value: aRd.value, limit: aRd.limit });
    const gA = maxU(mA.list);
    const gB = maxU(mc.list);
    rowsCmp.push({ member: name, UA: gA.U, checkA: gA.title, UB: gB.U, checkB: gB.title });
    members.push({
      name,
      family: 'stiffener',
      stiffeners: [k],
      tributary_mm: trib[k - 1]!,
      loads: loadsFor(k),
      sol: resp,
      eb,
      section: sec,
      plateFibre: { min: Math.min(mc.fMax.plate, mc.fMin.plate), max: Math.max(mc.fMax.plate, mc.fMin.plate) },
      flangeFibre: { min: Math.min(mc.fMax.flange, mc.fMin.flange), max: Math.max(mc.fMax.flange, mc.fMin.flange) },
      tauMax: mc.tau,
      equipmentShare: share,
      deflection: defl,
    });
    const longest = Math.max(...stiffNodesY.slice(1).map((y, i) => y - stiffNodesY[i]!));
    memberWarnings(warnings, name, eb, sec, share, longest, ctx, -Math.min(mc.fMax.plate, mc.fMin.plate, 0));
    const datumRel = Math.abs(sec.I_altDatum - sec.I) / sec.I;
    audits.push({ id: 'AUD-09', title: `${name}: I_NA independent of datum`, residual: datumRel, tolerance: AUDIT_TOL, pass: datumRel <= AUDIT_TOL });
  }
  const girderLoadCmp: { girder: string; A: number; B: number }[] = [];
  for (let g = 0; g < nG; g++) {
    const idx = n + g;
    const gm = Bsol.members[idx]!;
    const gmDef = gmembers[idx]!;
    const { eb, sec, share, breadth } = girdSec[g]!;
    const name = `Girder ${g + 1}`;
    const resp = gridResponse(gm, gmDef.nodes[0]!, gmDef.nodes[gmDef.nodes.length - 1]!);
    const defl = { value: gm.vmaxAbs.value, x: gm.vmaxAbs.x, limit: B / cr.memberDeflectionRatio, basis: 'absolute' };
    const mc = memberChecks(name, sec, resp, defl);
    checks.push(...mc.list);
    const aSol = A_gird[g]!;
    const mA = memberChecks(name, sec, { ...aSol, supportS: [0, ...xs, B] }, { value: aSol.vmax.value, limit: B / cr.memberDeflectionRatio });
    const gA = maxU(mA.list);
    const gB = maxU(mc.list);
    rowsCmp.push({ member: name, UA: gA.U, checkA: gA.title, UB: gB.U, checkB: gB.title });
    // Load received from stiffeners (B) vs A
    const recvB = xs.reduce((a, _x, i) => a + (Bsol.members[i]!.delivered.get(gmembers[i]!.nodes[g + 1]!) ?? 0), 0);
    const recvA = xs.reduce((a, _x, i) => a + A_reac(i + 1, g), 0);
    girderLoadCmp.push({ girder: name, A: recvA, B: recvB });
    members.push({
      name,
      family: 'girder',
      stiffeners: [],
      tributary_mm: breadth,
      loads: [...gmDef.loads],
      sol: resp,
      eb,
      section: sec,
      plateFibre: { min: Math.min(mc.fMax.plate, mc.fMin.plate), max: Math.max(mc.fMax.plate, mc.fMin.plate) },
      flangeFibre: { min: Math.min(mc.fMax.flange, mc.fMin.flange), max: Math.max(mc.fMax.flange, mc.fMin.flange) },
      tauMax: mc.tau,
      equipmentShare: share,
      deflection: defl,
    });
    memberWarnings(warnings, name, eb, sec, share, B, ctx, -Math.min(mc.fMax.plate, mc.fMin.plate, 0));
    const datumRel = Math.abs(sec.I_altDatum - sec.I) / sec.I;
    audits.push({ id: 'AUD-09', title: `${name}: I_NA independent of datum`, residual: datumRel, tolerance: AUDIT_TOL, pass: datumRel <= AUDIT_TOL });
  }

  // ---- Support flexibility (EQ-W4, informational under Method B) -----------------------------
  let flex = 0;
  for (let k = 1; k <= n; k++) {
    const gm = Bsol.members[k - 1]!;
    const own = Math.abs(relativeDeflection(gm, 1).value);
    const sup = Math.max(...gm.nodeW.map(Math.abs));
    if (own > 0) flex = Math.max(flex, sup / own);
  }
  if (flex > 0.2)
    warnings.push({
      id: 'EQ-W4',
      kind: 'informational',
      target: 'Girders',
      message: `Girder deflection reaches ${flex.toFixed(2)} × the stiffeners' own span deflection, so the rigid-support series model (Method A) is not representative; the verdict uses the coupled model (Method B).`,
    });

  // ---- Audits (Method B) -------------------------------------------------------------------
  const applied = appliedTotal(inputs, p);
  const Rsum = [...Bsol.reactions.values()].reduce((a, b) => a + b, 0);
  const aud01 = applied > 0 ? Math.abs(applied - (Rsum + ctx.edgeLoad)) / applied : Math.abs(Rsum + ctx.edgeLoad);
  audits.unshift({ id: 'AUD-01', title: 'Global (Method B): applied load = Σ boundary reactions + edge strips', residual: aud01, tolerance: AUDIT_TOL, pass: aud01 <= AUDIT_TOL });
  // Level 1: stiffener loads = delivered to boundary + delivered to girders
  const stiffLoad = Bsol.members.slice(0, n).reduce((a, m) => a + m.totalLoad, 0);
  let stiffToBoundary = 0;
  let stiffToGirders = 0;
  for (let i = 0; i < n; i++)
    for (const [nid, f] of Bsol.members[i]!.delivered) {
      if (nodes[nid]!.wFixed) stiffToBoundary += f;
      else stiffToGirders += f;
    }
  const scale = Math.max(applied, 1e-30);
  const aud02a = Math.abs(stiffLoad - stiffToBoundary - stiffToGirders) / scale;
  audits.push({ id: 'AUD-02', title: 'Level 1 (stiffeners): load in = delivered to boundary + delivered to girders', residual: aud02a, tolerance: AUDIT_TOL, pass: aud02a <= AUDIT_TOL });
  const girdEq = Bsol.members.slice(n).reduce((a, m) => a + m.totalLoad, 0);
  let girdToBoundary = 0;
  let girdAtInter = 0;
  for (let g = 0; g < nG; g++)
    for (const [nid, f] of Bsol.members[n + g]!.delivered) {
      if (nodes[nid]!.wFixed) girdToBoundary += f;
      else girdAtInter += f;
    }
  // Node equilibrium at free intersections: what stiffeners deliver = −what girders deliver there.
  const aud02b = Math.abs(stiffToGirders + girdEq - girdToBoundary) / scale;
  audits.push({ id: 'AUD-02', title: 'Level 2 (girders): load from stiffeners + girder loads = girder end reactions', residual: aud02b, tolerance: AUDIT_TOL, pass: aud02b <= AUDIT_TOL });
  const aud02c = Math.abs(stiffToGirders + girdAtInter) / scale;
  audits.push({ id: 'AUD-02', title: 'Intersections: force from stiffeners = force taken by girders', residual: aud02c, tolerance: AUDIT_TOL, pass: aud02c <= AUDIT_TOL });
  // Per member equilibrium
  let worst = 0;
  Bsol.members.forEach((m) => {
    const dsum = [...m.delivered.values()].reduce((a, b) => a + b, 0);
    worst = Math.max(worst, Math.abs(dsum - m.totalLoad) / scale);
  });
  audits.push({ id: 'AUD-03', title: 'Every member: Σ forces delivered to its nodes = its applied load', residual: worst, tolerance: AUDIT_TOL, pass: worst <= AUDIT_TOL });
  // AUD-05 independent compatibility: closed-form single-span solutions with the solved transfer forces
  const wScale = Math.max(1e-30, ...Bsol.w.map(Math.abs));
  let comp = 0;
  for (let g = 0; g < nG; g++) {
    const gmDef = gmembers[n + g]!;
    const loadsCF: BeamLoad[] = [
      ...xs.map((x, i) => ({ kind: 'point' as const, P: Bsol.members[i]!.delivered.get(gmembers[i]!.nodes[g + 1]!) ?? 0, a: x, label: `S${i + 1}` })),
      ...gmDef.loads,
    ];
    const cf = solveBeam(B, gmDef.EI, gi.endCondition, loadsCF);
    xs.forEach((x, i) => (comp = Math.max(comp, Math.abs(cf.v(x) - Bsol.w[gmDef.nodes[i + 1]!]!) / wScale)));
  }
  if (!hinged)
    for (let i = 0; i < n; i++) {
      const gmDef = gmembers[i]!;
      const loadsCF: BeamLoad[] = [
        ...gmDef.loads,
        ...ys.map((y, g) => ({ kind: 'point' as const, P: -(Bsol.members[i]!.delivered.get(gmDef.nodes[g + 1]!) ?? 0), a: y, label: `G${g + 1}` })),
      ];
      const cf = solveBeam(L, gmDef.EI, st.endCondition, loadsCF);
      ys.forEach((y, g) => (comp = Math.max(comp, Math.abs(cf.v(y) - Bsol.w[gmDef.nodes[g + 1]!]!) / wScale)));
    }
  audits.push({
    id: 'AUD-05',
    title: hinged
      ? 'Compatibility: girder deflection at each stiffener recomputed by closed form (stiffeners hinged: their own check is not applicable)'
      : 'Compatibility: girder and stiffener deflections at every intersection recomputed independently by closed form',
    residual: comp,
    tolerance: 1e-6,
    pass: comp <= 1e-6,
  });
  const resTol = Math.max(1e-9, 1e-14 * Bsol.pivotRatio);
  audits.push({ id: 'AUD-06', title: `Solver residual ‖Kd − F‖/‖F‖ (pivot ratio ${Bsol.pivotRatio.toExponential(1)})`, residual: Bsol.residualRel, tolerance: resTol, pass: Bsol.residualRel <= resTol });
  // Method A global closure
  const aStiffEnds = A_stiff.reduce((a, s) => a + s.g.reactions.get(0)! + s.g.reactions.get(stiffNodesY.length - 1)!, 0);
  const aGirdEnds = A_gird.reduce((a, s) => a + s.RA + s.RB, 0);
  const aud01A = applied > 0 ? Math.abs(applied - (aStiffEnds + aGirdEnds + ctx.edgeLoad)) / applied : 0;
  audits.push({ id: 'AUD-01', title: 'Global (Method A): applied = stiffener end reactions + girder end reactions + edge strips', residual: aud01A, tolerance: AUDIT_TOL, pass: aud01A <= AUDIT_TOL });

  // ---- Record ---------------------------------------------------------------------------------
  // Representative interior stiffener (most heavily utilised) and every girder.
  const govStiff = members.filter((m) => m.family === 'stiffener').reduce((a, m) => (memberMaxU(checks, m.name) > memberMaxU(checks, a.name) ? m : a));
  const kGov = govStiff.stiffeners[0]!;
  const gs = sectionGroup(rb, 'stiff', `Stiffener section: ${govStiff.name} (governing stiffener), tributary breadth ${govStiff.tributary_mm.toFixed(1)} mm`, govStiff.eb, govStiff.section, E);
  gs.steps.push({
    id: 'stiff.A',
    title: `Method A (rigid supports): ${govStiff.name} reactions on boundaries and girders`,
    category: 'NUM',
    ref: 'EQ-22/23',
    note: `Solved as a ${hinged ? 'chain of simply supported spans (hinged at the girders)' : 'continuous beam'} on rigid supports at y = ${stiffNodesY.map((y) => y.toFixed(0)).join(', ')} mm by the exact direct-stiffness method. Reactions: ${stiffNodesY.map((_y, j) => fmtN(A_stiff[kGov - 1]!.g.reactions.get(j)!)).join(', ')} N.`,
    result: { value: A_stiff[kGov - 1]!.g.reactions.get(1)!, unit: 'N' },
  });
  gs.steps.push(...stressSteps('stiff', govStiff.section, Math.abs(govStiff.sol.Mmax.value) >= Math.abs(govStiff.sol.Mmin.value) ? govStiff.sol.Mmax.value : govStiff.sol.Mmin.value, Math.abs(govStiff.sol.Vabs.value), sideSign));
  for (let g = 0; g < nG; g++) {
    const m = members.find((mm) => mm.name === `Girder ${g + 1}`)!;
    const gg = sectionGroup(rb, `g${g + 1}`, `Girder ${g + 1} at y = ${ys[g]!.toFixed(0)} mm: plate breadth ${m.tributary_mm.toFixed(1)} mm, ${gi.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends`, m.eb, m.section, E);
    const ga = rb.group(`g${g + 1}A`, `Girder ${g + 1}, Method A (series): stiffener reactions as point loads, Roark closed form (hand-checkable)`);
    ga.steps.push(...beamSteps(A_gird[g]!, `g${g + 1}.A`));
    gg.steps.push(...stressSteps(`g${g + 1}`, m.section, Math.abs(m.sol.Mmax.value) >= Math.abs(m.sol.Mmin.value) ? m.sol.Mmax.value : m.sol.Mmin.value, Math.abs(m.sol.Vabs.value), sideSign));
  }
  const gb = rb.group('B', 'Method B (coupled): all stiffeners and girders in one torsion-free beam grid (verdict basis)');
  gb.steps.push({
    id: 'B.model',
    title: 'Coupled model',
    category: 'NUM',
    ref: 'EQ-22/23',
    note: `${nodes.length} nodes, ${Bsol.dofCount} degrees of freedom; members connected at ${n * nG} intersections, ${hinged ? 'stiffeners hinged at the girders' : 'stiffeners continuous over the girders'}; no torsion (P-06); member neutral-axis offsets ignored (P-08). Exact Euler–Bernoulli elements.`,
  });
  girderLoadCmp.forEach((c, g) =>
    gb.steps.push({
      id: `B.g${g + 1}`,
      title: `${c.girder}: load received from the stiffeners (Method B; Method A = ${fmtN(c.A)} N)`,
      category: 'NUM',
      ref: 'EQ-25',
      result: { value: c.B, unit: 'N' },
    }),
  );

  // ---- Sensitivity b_e = s/2 for stiffeners (Method B forces held) ---------------------------
  let gov: CheckResult | null = null;
  for (const m of members.filter((mm) => mm.family === 'stiffener')) {
    const sec2 = computeSection(st.section, m.tributary_mm / 2, plate.t_mm, mat.rho_kg_m3);
    const scaleDef = m.section.I / sec2.I;
    for (const c of memberChecks(m.name, sec2, m.sol, { value: m.deflection.value * scaleDef, limit: m.deflection.limit }).list) if (!gov || c.U > gov.U) gov = c;
  }

  return {
    members,
    checks,
    audits,
    warnings,
    sensitivity: { title: 'Stiffener checks repeated with b_e = s/2 (Clarkson), Method B forces held, deflection scaled by I', governing: gov },
    comparison: {
      rows: rowsCmp,
      girderLoads: girderLoadCmp,
      supportFlexibility: flex,
      girderA: A_gird.map((sol, g) => ({ name: `Girder ${g + 1}`, RA: sol.RA, RB: sol.RB, Mmax: sol.Mmax.value })),
      stiffenerEndsA_N: aStiffEnds,
    },
    ledger: [
      { label: 'Applied (pressure × area + equipment)', value_N: applied },
      { label: 'Carried by stiffeners', value_N: stiffLoad },
      { label: '→ stiffener ends at top/bottom boundaries', value_N: stiffToBoundary },
      { label: '→ girders (from stiffeners)', value_N: stiffToGirders },
      { label: 'Equipment applied directly to girders', value_N: girdEq },
      { label: '→ girder ends at side boundaries', value_N: girdToBoundary },
      { label: 'Edge strips direct to side boundaries', value_N: ctx.edgeLoad },
    ],
  };
}

function memberMaxU(checks: CheckResult[], name: string): number {
  return Math.max(...checks.filter((c) => c.target === name).map((c) => c.U));
}

function fmtN(x: number): string {
  return Math.abs(x) >= 100 ? x.toFixed(0) : x.toPrecision(4);
}


