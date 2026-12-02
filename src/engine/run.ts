// Calculation orchestration (Stage 3).
// The plan layout (geometry.ts) turns either boundary — rectangle (minor bulkhead / deck) or
// circle (major bulkhead) — into member lines with their own spans, strips and crossings;
// everything below works from that layout, so the templates share one load path and one set of
// audits. Member families: stiffeners (vertical), transverse stiffeners and girders (horizontal).
//
// Stiffeners only: closed-form single-span members (Stage 1 path).
// Otherwise, two methods side by side:
//   Method A (hand-checkable series model): members are solved level by level on rigid supports
//   at the members of the next level, and their reactions are applied as point loads to those
//   members. Levels follow the load path: plating → transverses → stiffeners → girders → boundary
//   when the plating spans to the transverses; plating → stiffeners → girders → boundary when it
//   spans to the stiffeners (transverses then only share load in Method B and carry nothing in A).
//   Method B (preferred, D-B): all members in one torsion-free beam grid. The verdict uses B.
// Order (01 §5.2): validate → layout & loads → members → plate panels → checks →
// audits → warnings → status. The returned record is rendered by UI and report alike.

import type { EndCondition, ProjectInputs, SectionInput, EffectiveBreadthMethod } from './types';
import { validateInputs, type InputError } from './validate';
import { RecordBuilder, tex, type Step, type StepGroup } from './record';
import { solveBeam, beamSteps, type BeamLoad, type BeamSolution, type Extreme } from './beam1d';
import { computeSection, sectionSteps, fibreStresses, type SectionProps } from './section';
import { effectiveBreadth, type EffectiveBreadthResult } from './effectiveBreadth';
import { platePanel, type PlateResult } from './plate';
import { solveGrid, scanRoots, GridError, type GridMember, type GridMemberResult, type GridNode } from './beamGrid';
import { buildLayout, stripF, GeometryError, planPoint, transverseBays, FAMILIES, isPrimary, type Family, type Layout, type MemberLine } from './geometry';
import { rankFamilies, type FamilyRank } from './hierarchy';
import { etaEstimate, type EtaResult } from './eta';
import { methodC, type MethodCMember } from './methodC';

export const ENGINE_VERSION = '0.4.0';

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
  family: Family;
  /** Stiffener numbers represented by this result (one-level runs group identical stiffeners). */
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

/** One member under the three load-path methods (feedback round 2): C = tributary-area hand check
 *  (P-27), A = series on rigid supports, B = coupled grid (the verdict). */
export interface MethodRow {
  member: string;
  family: Family;
  UA: number;
  UB: number;
  UC: number;
  checkC: string;
  /** Method C span lengths, mm. */
  spansC: number[];
  /** Method C: reactions received from the members it supports, N. */
  receivedC_N: number;
  /** Method C hand-check trace of the span that governs this member (report worked example). */
  traceC: TraceC | null;
}

export interface TraceC {
  /** Span length, mm, and its end condition. */
  L: number;
  end: EndCondition;
  /** Own pressure line load p·b̄ (0 if the plating does not span to it), and received ΣR/L, N/mm. */
  wOwn: number;
  wRec: number;
  /** Largest |M| in the span, N·mm (closed form, all loads), and the governing check of the span. */
  M: number;
  check: string;
  demand: number;
  capacity: number;
  unit: string;
  /** True when the span carries only uniform load (so M = wL²/8 or wL²/12 by hand). */
  uniformOnly: boolean;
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
  /** Plan layout (member lines, chords, strips); null when the inputs are in error. */
  layout: Layout | null;
  positions_mm: number[];
  girderPositions_mm: number[];
  tributaries_mm: number[];
  /** Widths of the outboard pressure strips on the centre line (rectangle: half the edge bay). */
  edgeStrips_mm: [number, number];
  /** Load delivered straight to the boundary by the outboard strips (pressure + footprints), N. */
  edgeLoad_N: number;
  members: MemberResult[];
  plates: PlateGroup[];
  checks: CheckResult[];
  governing: CheckResult | null;
  audits: AuditResult[];
  warnings: Warning[];
  mass: { plate_kg: number; stiffeners_kg: number; transverses_kg: number; girders_kg: number; vgirders_kg: number; total_kg: number; perArea_kg_m2: number };
  sensitivity: { title: string; governing: CheckResult | null } | null;
  /** Multi-level runs: Method A (series, rigid supports) vs Method B (coupled). */
  comparison: {
    rows: ComparisonRow[];
    girderLoads: { girder: string; A: number; B: number }[];
    supportFlexibility: number;
    /** Method A girder results (closed form) and stiffener end reactions on the boundary. */
    girderA: { name: string; RA: number; RB: number; Mmax: number }[];
    stiffenerEndsA_N: number;
    /** Families carried by Method A, in load-path order (flattened). */
    levels: Family[];
    /** Method A levels; a level with two families (crossing primaries, P-26) is solved as one grid. */
    groups: Family[][];
    /** EQ-20 Rankine–Grashof estimate (comparison only) when exactly two families cross; null otherwise. */
    eta: { families: [Family, Family]; s: [number, number]; L: [number, number]; I: [number, number]; result: EtaResult; shareB: [number, number] } | null;
    /** How the Method A order was chosen (P-24) and the stiffness ranking behind it. */
    orderBasis: 'stiffness' | 'declared';
    ranking: FamilyRank[];
  } | null;
  /** Methods A, B and C side by side, per member; null when the inputs are in error. */
  methods: { rows: MethodRow[]; applied_N: number; cToBoundary_N: number; edge_N: number } | null;
  /** Method B grid: plan position and deflection (mm, + in the pressure direction) of every node. */
  grid: { nodes: { x: number; y: number; fixed: boolean }[]; w: number[] } | null;
  ledger: LedgerEntry[];
  groups: StepGroup[];
}

/** One line of the load path ledger. Transfers are stated in the direction the load actually
 *  flows (value ≥ 0 unless a family both gives and takes load across the whole panel). */
export interface LedgerEntry {
  label: string;
  value_N: number;
  kind: 'applied' | 'direct' | 'transfer' | 'boundary' | 'edge';
  /** Family the load leaves (transfer, boundary) or arrives at (direct). */
  from?: Family;
  to?: Family;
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
    layout: null,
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
    mass: { plate_kg: NaN, stiffeners_kg: NaN, transverses_kg: NaN, girders_kg: NaN, vgirders_kg: NaN, total_kg: NaN, perArea_kg_m2: NaN },
    sensitivity: null,
    comparison: null,
    methods: null,
    grid: null,
    ledger: [],
    groups: [],
  };
  if (inputErrors.length > 0) return empty;
  try {
    return calculate(inputs, opts);
  } catch (e) {
    if (e instanceof GridError || e instanceof GeometryError) return { ...empty, inputErrors: [{ field: 'structure', message: e.message }] };
    throw e;
  }
}

/** Section, end condition and effective-breadth settings of a member's family. */
function familyInput(inp: ProjectInputs, f: Family): { section: SectionInput; end: EndCondition; eb: { method: EffectiveBreadthMethod; user_mm?: number } } {
  if (f === 'stiffener') return { section: inp.stiffeners.section, end: inp.stiffeners.endCondition, eb: inp.stiffeners.effectiveBreadth };
  if (f === 'girder') return { section: inp.girders!.section, end: inp.girders!.endCondition, eb: inp.girders!.effectiveBreadth };
  if (f === 'vgirder') return { section: inp.vgirders!.section, end: inp.vgirders!.endCondition, eb: inp.vgirders!.effectiveBreadth };
  return { section: inp.transverses!.section, end: inp.transverses!.endCondition, eb: inp.transverses!.effectiveBreadth };
}

function calculate(inputs: ProjectInputs, opts: RunOptions): CalcResult {
  const rb = new RecordBuilder();
  const { plate, material: mat, stiffeners: st, criteria: cr } = inputs;
  const E = mat.E_MPa;
  const layout = buildLayout(inputs);
  const circle = layout.shape === 'circle';
  const vDir = layout.pressureDir === 'v';
  const S = layout.stiffeners;
  const P = layout.members.filter((m) => m.strip).sort((a, b) => a.pos - b.pos);
  const xs = S.map((m) => m.pos);
  const ys = layout.girders.map((m) => m.pos);
  const [plo, phi] = vDir ? [layout.xMin, layout.xMax] : [layout.yMin, layout.yMax];
  const strips: [number, number] = [P[0]!.strip!.lo - plo, phi - P[P.length - 1]!.strip!.hi];

  // ---- Loads and layout -------------------------------------------------------------
  const p = inputs.pressure.unit === 'kPa' ? inputs.pressure.value / 1000 : inputs.pressure.value;
  const sideSign = inputs.pressure.side === 'plate' ? 1 : -1;
  const overlap = (a1: number, a2: number, b1: number, b2: number) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
  /** Footprint extents across and along the pressure-carrying direction. */
  const across = (pl: { x1_mm: number; x2_mm: number; y1_mm: number; y2_mm: number }) => (vDir ? [pl.x1_mm, pl.x2_mm] : [pl.y1_mm, pl.y2_mm]) as [number, number];
  const along = (pl: { x1_mm: number; x2_mm: number; y1_mm: number; y2_mm: number }) => (vDir ? [pl.y1_mm, pl.y2_mm] : [pl.x1_mm, pl.x2_mm]) as [number, number];

  // Equipment footprints on plating (route (a), EQ-26)
  const plateLoads = inputs.plateLoads ?? [];
  let plateEdge = 0;
  for (const pl of plateLoads) {
    const q = (pl.P_N * pl.factor) / ((pl.x2_mm - pl.x1_mm) * (pl.y2_mm - pl.y1_mm));
    const [a1, a2] = across(pl);
    const [b1, b2] = along(pl);
    plateEdge += q * (overlap(a1, a2, ...layout.edge.lo) + overlap(a1, a2, ...layout.edge.hi)) * (b2 - b1);
  }
  const edgeLoad = p * (layout.edge.areaLo + layout.edge.areaHi) + plateEdge;

  if (circle) geometryGroup(rb, layout, p);

  const carrier = vDir ? layout.names.stiffener.many : `${layout.names.transverse.many} (and the parallel ${layout.names.girder.many})`;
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
    title: circle ? 'Number of stiffeners (offsets x from the circle centre, |x| < R)' : 'Number of stiffeners (at x = s, 2s, … inside the panel)',
    category: 'IDL',
    ref: 'EQ-16',
    result: { value: S.length, unit: '' },
    note: `Stiffener ${circle ? 'offsets' : 'positions'} x = ${xs.map((x) => x.toFixed(0)).join(', ')} mm${
      circle ? ` (${inputs.boundary.shape === 'circle' && inputs.boundary.stiffenerOnCentreline ? 'a stiffener on the centre line' : 'centre line midway between two stiffeners'})` : ''
    }.${layout.transverses.length ? ` Transverse stiffeners at y = ${layout.transverses.map((m) => m.pos.toFixed(0)).join(', ')} mm (each bay between girders or the boundary divided equally).` : ''} The plating spans to the ${carrier} (P-05${vDir ? '' : ', P-21'}): tributary strip = half-way to the neighbouring parallel member, or half-way to the boundary for the outer ones; the plating outboard of the outer strips goes directly to the boundary.`,
  });
  if (vDir && !circle)
    gL.steps.push({
      id: 'loads.w',
      title: 'Line load on a stiffener of tributary breadth s (pressure to line load)',
      category: 'IDL',
      ref: 'EQ-16',
      symbolic: 'w = p\\,s',
      substituted: `w = ${tex(p)}\\cdot${tex(st.spacing_mm)}`,
      result: { value: p * st.spacing_mm, unit: 'N/mm' },
    });
  else
    gL.steps.push({
      id: 'loads.w',
      title: `Line load on each member the plating spans to: strip pressure load spread uniformly over its ${circle ? 'chord' : 'span'}`,
      category: 'IDL',
      ref: circle ? 'EQ-33' : 'EQ-16',
      symbolic: circle ? 'w_k = p\\,\\bar{b}_k = \\frac{p\\,A_k}{c_k}' : 'w_k = p\\,b_k',
      note: `Each member carries exactly the pressure on its own strip. Values for every member are in the tables of the report; the representative member groups show the substitution.${vDir ? '' : ' Girders are parallel to the transverses, so they take the pressure on their own strips directly (P-21).'}`,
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
      note: `Routed to each member the plating spans to as a patch load q_e × (overlap of the footprint with its tributary strip) over the footprint length; overlap with the outboard strips goes to the boundary. Local plate bending under the footprint is NOT checked.`,
    });
  });

  /** A member's own loads: [pressure (if it has a strip), equipment …, footprints …]. */
  const ownLoads = (m: MemberLine): { loads: BeamLoad[]; nPressure: number } => {
    const loads: BeamLoad[] = [];
    if (m.strip) loads.push({ kind: 'udl', w: p * m.strip.bEq, x1: 0, x2: m.span, label: 'Pressure' });
    const nPressure = loads.length;
    const eq = m.family === 'stiffener' ? inputs.memberLoads.filter((ld) => ld.stiffener === m.k) : m.family === 'girder' ? (inputs.girderLoads ?? []).filter((ld) => ld.girder === m.k) : [];
    eq.forEach((ld, j) => {
      const lbl = ld.label?.trim() || `Equipment ${j + 1}`;
      if (ld.kind === 'point') loads.push({ kind: 'point', P: ld.P_N * ld.factor, a: ld.x_mm, label: lbl });
      else loads.push({ kind: 'udl', w: ld.w_N_per_mm * ld.factor, x1: ld.x1_mm, x2: ld.x2_mm, label: lbl });
    });
    if (m.strip)
      plateLoads.forEach((pl, j) => {
        const q = (pl.P_N * pl.factor) / ((pl.x2_mm - pl.x1_mm) * (pl.y2_mm - pl.y1_mm));
        const ov = overlap(...across(pl), m.strip!.lo, m.strip!.hi);
        const [b1, b2] = along(pl);
        if (ov > 0) loads.push({ kind: 'udl', w: q * ov, x1: b1 - m.s0, x2: b2 - m.s0, label: pl.label?.trim() || `Footprint load ${j + 1}` });
      });
    return { loads, nPressure };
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

  // Plate width for the compression warning EQ-W2: the short side of the plate panels.
  const plateWidth = Math.min(st.spacing_mm, inputs.transverses ? inputs.transverses.spacing_mm : Infinity);
  const ctx: Ctx = { inputs, rb, p, sideSign, layout, ownLoads, memberChecks, edgeLoad, plateWidth };
  const part = inputs.girders || inputs.transverses || inputs.vgirders ? multiLevel(ctx) : oneLevel(ctx);
  const { members, checks, audits, warnings } = part;
  if (layout.replacedStiffeners_mm.length)
    warnings.push({
      id: 'EQ-W20',
      kind: 'informational',
      target: layout.names.vgirder.many,
      message: `${layout.names.vgirder.one}s stand on the stiffener line${layout.replacedStiffeners_mm.length > 1 ? 's' : ''} at x = ${layout.replacedStiffeners_mm.map((x) => x.toFixed(0)).join(', ')} mm, so those stiffeners are omitted (the girder takes their place); the remaining ${layout.names.stiffener.many} are numbered ${layout.stiffeners.length ? `1 to ${layout.stiffeners.length}` : ''} from the left.`,
    });
  if (inputs.transverses) {
    const empty = transverseBays(inputs).filter((bay) => bay.ys.length === 0);
    if (empty.length)
      warnings.push({
        id: 'EQ-W21',
        kind: 'informational',
        target: layout.names.transverse.many,
        message: `${empty.length} bay${empty.length > 1 ? 's' : ''} between ${layout.names.girder.many} or the boundary (${empty.map((bay) => `y = ${bay.a.toFixed(0)} to ${bay.b.toFixed(0)} mm`).join('; ')}) ${empty.length > 1 ? 'are' : 'is'} no longer than the maximum spacing ${inputs.transverses.spacing_mm} mm, so no ${layout.names.transverse.one.toLowerCase()} is placed there. Reduce the spacing below the bay length to add one.`,
      });
  }
  for (const d of layout.droppedCrossings)
    warnings.push({ id: 'EQ-W16', kind: 'informational', target: `${d.a} / ${d.b}`, message: `These members meet within 1 mm of the boundary, so they are treated as both ending at the boundary there and are not connected.` });

  // ---- Plate panels -----------------------------------------------------------------
  // For each bay between adjacent stiffener lines (or the boundary), panels run between the
  // support lines (girders, transverses, chord ends) of the longer bounding stiffener; for a circle
  // the bay width is taken on the centre line, which is the widest point of the bay (P-20).
  // Bays between adjacent vertical members (stiffeners and vertical girders) or the boundary.
  const V = layout.members.filter((m) => m.dir === 'v').sort((a, b) => a.pos - b.pos);
  const lines = [layout.xMin, ...V.map((m) => m.pos), layout.xMax];
  const panelMap = new Map<string, { w: number; l: number; count: number }>();
  for (let j = 0; j <= V.length; j++) {
    const gw = lines[j + 1]! - lines[j]!;
    const nb = [V[j - 1], V[j]].filter((v): v is MemberLine => !!v);
    const longer = nb.reduce((a, b) => (b.span > a.span ? b : a));
    const sup = [longer.s0, ...longer.crossings.map((c) => layout.members[c]!.pos), longer.s1];
    for (let i = 0; i + 1 < sup.length; i++) {
      const sl = sup[i + 1]! - sup[i]!;
      const key = `${gw.toPrecision(12)}|${sl.toPrecision(12)}`;
      const ex = panelMap.get(key);
      if (ex) ex.count++;
      else panelMap.set(key, { w: gw, l: sl, count: 1 });
    }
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
  if (circle)
    warnings.push({
      id: 'EQ-W14',
      kind: 'informational',
      target: 'Plate panels',
      message: 'Panels next to the hull are not rectangular. They are checked as rectangles: bay width on the centre line (the widest point) × segment length of the longer bounding stiffener (P-20).',
    });

  // ---- Generic audits -----------------------------------------------------------------
  const areaSum = P.reduce((a, m) => a + m.strip!.area, 0) + layout.edge.areaLo + layout.edge.areaHi;
  const aud04 = Math.abs(areaSum - layout.area) / layout.area;
  audits.splice(1, 0, {
    id: 'AUD-04',
    title: circle ? 'Σ strip areas of the members the plating spans to (EQ-31) + outer segments = πR²' : 'Σ tributary strip areas + boundary strips = panel area',
    residual: aud04,
    tolerance: AUDIT_TOL,
    pass: aud04 <= AUDIT_TOL,
  });
  const finite = checks.every((c) => Number.isFinite(c.U) && Number.isFinite(c.demand));
  audits.push({ id: 'AUD-08', title: 'All results finite (no NaN or infinity)', residual: finite ? 0 : 1, tolerance: 0, pass: finite });
  if (opts.faultInject)
    for (const a of audits)
      if (a.id === opts.faultInject) {
        a.residual = 1;
        a.pass = false;
      }

  // ---- Mass ---------------------------------------------------------------------------
  const kgPerMm3 = mat.rho_kg_m3 * 1e-9;
  const plateKg = kgPerMm3 * plate.t_mm * layout.area;
  const famKg = (f: Family) => members.filter((m) => m.family === f).reduce((acc, m) => acc + m.section.A_stiffener * m.sol.L * kgPerMm3 * Math.max(1, m.stiffeners.length), 0);
  const stiffKg = famKg('stiffener');
  const transKg = famKg('transverse');
  const girdKg = famKg('girder');
  const vgirdKg = famKg('vgirder');
  const total = plateKg + stiffKg + transKg + girdKg + vgirdKg;
  const mass = { plate_kg: plateKg, stiffeners_kg: stiffKg, transverses_kg: transKg, girders_kg: girdKg, vgirders_kg: vgirdKg, total_kg: total, perArea_kg_m2: total / (layout.area * 1e-6) };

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
    layout,
    positions_mm: xs,
    girderPositions_mm: ys,
    tributaries_mm: S.map((m) => m.b),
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
    methods: part.methods,
    grid: part.grid,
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
  layout: Layout;
  ownLoads: (m: MemberLine) => { loads: BeamLoad[]; nPressure: number };
  memberChecks: (
    name: string,
    sec: SectionProps,
    sol: BeamResponse,
    defl: { value: number; limit: number },
  ) => { list: CheckResult[]; fMax: { plate: number; flange: number }; fMin: { plate: number; flange: number }; tau: number };
  edgeLoad: number;
  plateWidth: number;
}

interface Part {
  members: MemberResult[];
  checks: CheckResult[];
  audits: AuditResult[];
  warnings: Warning[];
  sensitivity: CalcResult['sensitivity'];
  comparison: CalcResult['comparison'];
  methods: CalcResult['methods'];
  grid: CalcResult['grid'];
  ledger: CalcResult['ledger'];
}

function appliedTotal(inp: ProjectInputs, p: number, area: number): number {
  const eq = inp.memberLoads.reduce((a, ld) => a + (ld.kind === 'point' ? ld.P_N * ld.factor : ld.w_N_per_mm * ld.factor * (ld.x2_mm - ld.x1_mm)), 0);
  const gl = (inp.girderLoads ?? []).reduce((a, ld) => a + (ld.kind === 'point' ? ld.P_N * ld.factor : ld.w_N_per_mm * ld.factor * (ld.x2_mm - ld.x1_mm)), 0);
  const pl = (inp.plateLoads ?? []).reduce((a, ld) => a + ld.P_N * ld.factor, 0);
  return p * area + eq + gl + pl;
}


/** Ledger wording that depends on the boundary. */
function boundaryWords(layout: Layout) {
  const c = layout.shape === 'circle';
  const NM = (f: Family) => layout.names[f].many;
  const S = layout.names.stiffener.many;
  // Boundaries across the stiffener ends (y = 0 and y = L) and along the sides (x = 0 and x = B).
  const deck = layout.names.stiffener.one === 'Longitudinal';
  const [endsB, sideB, lo, hi] = deck ? ['end (y = 0 / y = L)', 'side (x = 0 / x = B)', 'y = 0', 'y = L'] : ['top/bottom', 'side', 'bottom', 'top'];
  return {
    applied: c ? 'Applied (p × πR² + equipment)' : 'Applied (pressure × area + equipment)',
    ends: (f: Family) => (c ? `→ hull at the ${NM(f)} ends` : `→ ${f === 'stiffener' ? endsB : sideB} boundaries at the ${NM(f)} ends`),
    edge: c ? 'Outer segments direct to the hull' : layout.pressureDir === 'v' ? `Edge strips direct to ${sideB} boundaries` : `Edge strips direct to ${endsB} boundaries`,
    stiffEndA: c ? `→ hull at the ${S} end A (lower ends)` : `→ ${S} end A supports (${lo} boundary)`,
    stiffEndB: c ? `→ hull at the ${S} end B (upper ends)` : `→ ${S} end B supports (${hi} boundary)`,
    edgeAudit: c ? 'outer segments' : 'edge strips',
  };
}

function memberWarnings(warnings: Warning[], name: string, eb: EffectiveBreadthResult, sec: SectionProps, share: number, span: number, ctx: Ctx, plateComp: number) {
  const { E_MPa: E, nu } = ctx.inputs.material;
  if (eb.capped) warnings.push({ id: 'EQ-W5', kind: 'informational', target: name, message: 'Faulkner effective breadth exceeded the tributary breadth and was capped at b_e = b.' });
  // EQ-W19: only a user b_e can exceed b (Faulkner is capped, EQ-12; stiffener user values are validated).
  const avail = ctx.layout.members.find((m) => m.name === name)?.b;
  if (avail !== undefined && eb.be_mm > avail * (1 + 1e-9))
    warnings.push({ id: 'EQ-W19', kind: 'applicability', target: name, message: `Effective breadth ${eb.be_mm.toFixed(0)} mm exceeds the plating available to this member (half-way to its neighbours): the neighbours' plating is counted twice. Check the user value.` });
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
  const sigCr = ((4 * Math.PI ** 2 * E) / (12 * (1 - nu ** 2))) * (t / ctx.plateWidth) ** 2;
  if (plateComp > 0.75 * sigCr)
    warnings.push({
      id: 'EQ-W2',
      kind: 'applicability',
      target: name,
      message: `Plating compressive stress ${plateComp.toFixed(1)} MPa exceeds 0.75·σ_cr = ${(0.75 * sigCr).toFixed(1)} MPa (σ_cr = 4π²E(t/b)²/12(1−ν²), b = ${ctx.plateWidth.toFixed(0)} mm); compression effective width (Faulkner Part II) would govern and is not modelled.`,
    });
}

/** EQ-W6 (circle only): short chord or deep member near the boundary. Thresholds are placeholders (D-13). */
function shortChordWarning(warnings: Warning[], ctx: Ctx, name: string, chordLen: number, depth: number, spacing: number) {
  if (ctx.layout.shape !== 'circle') return;
  const reasons: string[] = [];
  if (chordLen / depth < 10) reasons.push(`chord/depth = ${(chordLen / depth).toFixed(1)} < 10`);
  if (chordLen < 2 * spacing) reasons.push(`chord ${chordLen.toFixed(0)} mm < 2 × spacing (${(2 * spacing).toFixed(0)} mm)`);
  if (reasons.length)
    warnings.push({
      id: 'EQ-W6',
      kind: 'applicability',
      target: name,
      message: `Short member near the circular boundary (${reasons.join('; ')}): beam theory, effective breadth and the rectangular plate idealisation all weaken here (01 §8 item 7).`,
    });
}

function sectionGroup(rb: RecordBuilder, prefix: string, title: string, eb: EffectiveBreadthResult, sec: SectionProps, E: number, pre: Step[] = []) {
  const g = rb.group(prefix, title);
  g.steps.push(...pre, ...eb.steps, ...sectionSteps(sec, `${prefix}.sec`));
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

// ---- Circular geometry steps (EQ-30, EQ-31, EQ-33) -----------------------------------------
function geometryGroup(rb: RecordBuilder, layout: Layout, p: number) {
  const R = layout.R!;
  const d = layout.pressureDir === 'v' ? 'x' : 'y';
  const g = rb.group('geo', `Circular boundary geometry (R = ${R.toFixed(0)} mm, origin at the centre)`);
  g.steps.push({
    id: 'geo.A',
    title: 'Plating area inside the boundary',
    category: 'DER',
    ref: 'EQ-31',
    symbolic: 'A = \\pi R^2',
    substituted: `A = \\pi\\cdot${tex(R)}^2`,
    result: { value: layout.area, unit: 'mm^2' },
  });
  const de = layout.edge.hi[0];
  g.steps.push({
    id: 'geo.seg',
    title: 'Plating outboard of each outer strip (circular segment), delivered directly to the hull',
    category: 'DER',
    ref: 'EQ-31',
    symbolic: `A_{seg} = F(R) - F(${d}_e),\\; F(d) = d\\sqrt{R^2 - d^2} + R^2 \\arcsin(d / R)`,
    substituted: `A_{seg} = F(${tex(R)}) - F(${tex(de)})`,
    result: { value: layout.edge.areaHi, unit: 'mm^2' },
    note: `${d}_e = ${de.toFixed(1)} mm is the outer edge of the outermost strip (half-way to the circle). Same area on the other side by symmetry: ${layout.edge.areaLo.toPrecision(6)} mm².`,
  });
  g.steps.push({
    id: 'geo.p',
    title: 'Pressure load on the outer segments (to the hull)',
    category: 'IDL',
    ref: 'EQ-16',
    symbolic: 'P_{seg} = p\\,(A_{seg,1} + A_{seg,2})',
    substituted: `P_{seg} = ${tex(p)}\\cdot(${tex(layout.edge.areaLo)} + ${tex(layout.edge.areaHi)})`,
    result: { value: p * (layout.edge.areaLo + layout.edge.areaHi), unit: 'N' },
  });
  layout.girders.forEach((gl) => g.steps.push(chordStep(`geo.g${gl.k}`, gl, R, layout)));
}

function chordStep(prefix: string, m: MemberLine, R: number, layout: Layout): Step {
  const d = m.dir === 'v' ? 'x' : 'y';
  return {
    id: `${prefix}.c`,
    title: `Chord of ${m.name.toLowerCase()} at offset ${d} = ${m.pos.toFixed(1)} mm (span between hull supports)`,
    category: 'DER',
    ref: 'EQ-30',
    symbolic: `c = 2\\sqrt{R^2 - ${d}^2}`,
    substituted: `c = 2\\sqrt{${tex(R)}^2 - ${tex(m.pos)}^2}`,
    result: { value: m.span, unit: 'mm' },
    note: m.crossings.length
      ? `Crossed by ${m.crossings.length} member${m.crossings.length === 1 ? '' : 's'}: ${m.crossings.map((c) => layout.members[c]!.name).join(', ')} (EQ-32).`
      : 'No member crosses it inside its span (EQ-32).',
  };
}

function memberGeomSteps(prefix: string, m: MemberLine, layout: Layout, p: number): Step[] {
  if (layout.shape !== 'circle') return [];
  const R = layout.R!;
  const steps: Step[] = [chordStep(prefix, m, R, layout)];
  if (!m.strip) return steps;
  const d = m.dir === 'v' ? 'x' : 'y';
  steps.push(
    {
      id: `${prefix}.A`,
      title: `Strip area between ${d} = ${m.strip.lo.toFixed(1)} and ${m.strip.hi.toFixed(1)} mm (nominal breadth b = ${(m.strip.hi - m.strip.lo).toFixed(1)} mm)`,
      category: 'DER',
      ref: 'EQ-31',
      symbolic: 'A = F(d_2) - F(d_1),\\; F(d) = d\\sqrt{R^2 - d^2} + R^2 \\arcsin(d / R)',
      substituted: `A = ${tex(stripF(R, m.strip.hi), 7)} - ${tex(stripF(R, m.strip.lo), 7)}`,
      result: { value: m.strip.area, unit: 'mm^2' },
    },
    {
      id: `${prefix}.bEq`,
      title: 'Equivalent uniform breadth (strip load spread over the chord)',
      category: 'IDL',
      ref: 'EQ-33',
      symbolic: '\\bar{b} = \\frac{A}{c}',
      substituted: `\\bar{b} = \\frac{${tex(m.strip.area)}}{${tex(m.span)}}`,
      result: { value: m.strip.bEq, unit: 'mm' },
      note: 'Nominal b is used for effective breadth; b̄ only for the pressure line load.',
    },
    {
      id: `${prefix}.w`,
      title: 'Pressure line load on the member',
      category: 'IDL',
      ref: 'EQ-33',
      symbolic: 'w = p\\,\\bar{b}',
      substituted: `w = ${tex(p)}\\cdot${tex(m.strip.bEq)}`,
      result: { value: p * m.strip.bEq, unit: 'N/mm' },
    },
  );
  return steps;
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

// ---- One level (stiffeners only; closed form, each stiffener on its own span) -----------------
/** Method C (P-27) for every member, with its checks on each simple span; audit AUD-10 (closure). */
function runMethodC(
  ctx: Ctx,
  groups: Family[][],
  supporters: (m: MemberLine) => number[],
  secOf: (m: MemberLine) => SectionProps,
  endOf: (m: MemberLine) => EndCondition,
  audits: AuditResult[],
): { byId: Map<number, MethodCMember & { UC: number; checkC: string; trace: TraceC | null }>; toBoundary: number } {
  const M = ctx.layout.members;
  const E = ctx.inputs.material.E_MPa;
  const ratio = ctx.inputs.criteria.memberDeflectionRatio;
  const res = methodC({
    M,
    groups,
    supporters,
    at: (m, o) => o.pos - m.s0,
    ownLoads: (m) => ctx.ownLoads(m).loads,
    EI: (m) => E * secOf(m).I,
    end: endOf,
  });
  const byId = new Map<number, MethodCMember & { UC: number; checkC: string; trace: TraceC | null }>();
  let toBoundary = 0;
  for (const m of M) {
    const c = res.get(m.id)!;
    toBoundary += c.toBoundary_N;
    let UC = 0;
    let checkC = '';
    let trace: TraceC | null = null;
    const own = ctx.ownLoads(m).loads;
    const uniformOnly = own.every((l) => l.kind !== 'point' && l.x1 <= 1e-9 && l.x2 >= m.span - 1e-9);
    for (const sp of c.spans) {
      const L = sp.s1 - sp.s0;
      for (const ck of ctx.memberChecks(m.name, secOf(m), { ...sp.sol, supportS: [0, L] }, { value: sp.sol.vmax.value, limit: L / ratio }).list)
        if (ck.U > UC) {
          UC = ck.U;
          checkC = ck.title;
          trace = {
            L,
            end: sp.end,
            wOwn: m.strip ? ctx.p * m.strip.bEq : 0,
            wRec: c.wReceived,
            M: Math.max(Math.abs(sp.sol.Mmax.value), Math.abs(sp.sol.Mmin.value)),
            check: ck.title,
            demand: ck.demand,
            capacity: ck.capacity,
            unit: ck.unit,
            uniformOnly,
          };
        }
    }
    byId.set(m.id, { ...c, UC, checkC, trace });
  }
  const applied = appliedTotal(ctx.inputs, ctx.p, ctx.layout.area);
  const r = applied > 0 ? Math.abs(applied - (toBoundary + ctx.edgeLoad)) / applied : 0;
  audits.push({ id: 'AUD-10', title: 'Method C (tributary-area hand check): applied = Σ boundary reactions + outboard strips', residual: r, tolerance: AUDIT_TOL, pass: r <= AUDIT_TOL });
  return { byId, toBoundary };
}

function oneLevel(ctx: Ctx): Part {
  const { inputs, rb, layout, ownLoads, memberChecks, sideSign, p } = ctx;
  const { plate, material: mat, stiffeners: st, criteria: cr } = inputs;
  const S = layout.stiffeners;
  const E = mat.E_MPa;
  const words = boundaryWords(layout);
  // Stiffeners with the same span, strip and loads are one group (e.g. ±x pairs on a circle).
  const groupsMap = new Map<string, number[]>();
  for (const sl of S) {
    const key = JSON.stringify({ L: sl.span.toPrecision(12), b: sl.b.toPrecision(12), w: sl.strip!.bEq.toPrecision(12), l: ownLoads(sl).loads.slice(1) });
    groupsMap.set(key, [...(groupsMap.get(key) ?? []), sl.k]);
  }
  const members: MemberResult[] = [];
  const warnings: Warning[] = [];
  const checks: CheckResult[] = [];
  const audits: AuditResult[] = [];
  let gi = 0;
  for (const ks of groupsMap.values()) {
    gi++;
    const k0 = ks[0]!;
    const sl = S[k0 - 1]!;
    const L = sl.span;
    const name = ks.length === 1 ? `${layout.names.stiffener.one} ${k0}` : `${layout.names.stiffener.one}s ${ks.join(', ')}`;
    const prefix = `m${gi}`;
    const loads = ownLoads(sl).loads;
    const tribK = sl.b;
    const share = equipmentShare(loads, 1, (ld) => solveBeam(L, 1, st.endCondition, ld));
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
    const g = sectionGroup(
      rb,
      prefix,
      `${name}: ${layout.shape === 'circle' ? `offset |x| = ${Math.abs(sl.pos).toFixed(0)} mm, chord ${L.toFixed(0)} mm, ` : ''}tributary breadth ${tribK.toFixed(1)} mm, ${st.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends`,
      eb,
      sec,
      E,
      memberGeomSteps(`${prefix}.geo`, sl, layout, p),
    );
    g.steps.push(...beamSteps(sol, `${prefix}.beam`));
    const Mgov = Math.abs(sol.Mmax.value) >= Math.abs(sol.Mmin.value) ? sol.Mmax.value : sol.Mmin.value;
    g.steps.push(...stressSteps(prefix, sec, Mgov, Math.abs(sol.Vabs.value), sideSign));
    memberWarnings(warnings, name, eb, sec, share, L, ctx, -Math.min(mc.fMax.plate, mc.fMin.plate, 0));
    shortChordWarning(warnings, ctx, name, L, sec.H_mm, st.spacing_mm);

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

  const applied = appliedTotal(inputs, p, layout.area);
  const toStiff = members.reduce((a, m) => a + (m.sol.RA + m.sol.RB) * m.stiffeners.length, 0);
  const delivered = ctx.edgeLoad + toStiff;
  const aud01 = applied > 0 ? Math.abs(applied - delivered) / applied : Math.abs(delivered);
  audits.unshift({ id: 'AUD-01', title: `Global: applied load = Σ stiffener reactions + ${words.edgeAudit === 'edge strips' ? 'boundary strips' : 'outer segments'}`, residual: aud01, tolerance: AUDIT_TOL, pass: aud01 <= AUDIT_TOL });

  let gov: CheckResult | null = null;
  for (const m of members) {
    const L = m.sol.L;
    const sec2 = computeSection(st.section, m.tributary_mm / 2, plate.t_mm, mat.rho_kg_m3);
    const sol2 = solveBeam(L, E * sec2.I, st.endCondition, m.loads);
    for (const c of memberChecks(m.name, sec2, { ...sol2, supportS: [0, L] }, { value: sol2.vmax.value, limit: L / cr.memberDeflectionRatio }).list) if (!gov || c.U > gov.U) gov = c;
  }
  const ends = members.reduce((a, m) => a + m.sol.RA * m.stiffeners.length, 0);
  // Methods A, B and C coincide for one family on its end supports; C is still solved on its own.
  const resOf = (sl: MemberLine) => members.find((mm) => mm.stiffeners.includes(sl.k))!;
  const C = runMethodC(ctx, [['stiffener']], () => [], (sl) => resOf(sl).section, () => st.endCondition, audits);
  const methodRows: MethodRow[] = members.map((m) => {
    const U = memberMaxU(checks, m.name);
    const cs = S.filter((sl) => m.stiffeners.includes(sl.k)).map((sl) => C.byId.get(sl.id)!);
    const worst = cs.reduce((a, b) => (b.UC > a.UC ? b : a));
    return { member: m.name, family: 'stiffener', UA: U, UB: U, UC: worst.UC, checkC: worst.checkC, spansC: worst.spans.map((sp) => sp.s1 - sp.s0), receivedC_N: 0, traceC: worst.trace };
  });
  return {
    members,
    checks,
    audits,
    warnings,
    sensitivity: { title: 'Member checks repeated with b_e = s/2 (Clarkson, Faulkner PDF p. 14)', governing: gov },
    comparison: null,
    methods: { rows: methodRows, applied_N: applied, cToBoundary_N: C.toBoundary, edge_N: ctx.edgeLoad },
    grid: null,
    ledger: [
      { label: words.applied, value_N: applied, kind: 'applied' },
      { label: 'Carried by stiffeners', value_N: toStiff, kind: 'direct', to: 'stiffener' },
      { label: words.stiffEndA, value_N: ends, kind: 'boundary', from: 'stiffener' },
      { label: words.stiffEndB, value_N: toStiff - ends, kind: 'boundary', from: 'stiffener' },
      { label: words.edge, value_N: ctx.edgeLoad, kind: 'edge' },
    ],
  };
}

/** Fraction of the peak moment due to the equipment loads (all loads after the first `skip`, up to `nOwn`). */
function equipmentShare(loads: BeamLoad[], skip: number, solve: (l: BeamLoad[]) => { Mmax: Extreme; Mmin: Extreme }, nOwn = loads.length): number {
  const eq = loads.slice(skip, nOwn);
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

/** Largest deflection relative to the chord between adjacent supports `sup` (positions along the member). */
function relativeDeflection(v: (s: number) => number, slope: (s: number) => number, sup: number[], ratio: number): { value: number; x: number; limit: number; U: number } {
  let best = { value: 0, x: 0, limit: (sup[1]! - sup[0]!) / ratio, U: 0 };
  for (let i = 0; i + 1 < sup.length; i++) {
    const sa = sup[i]!;
    const sb = sup[i + 1]!;
    const wa = v(sa);
    const wb = v(sb);
    const chordV = (x: number) => wa + ((wb - wa) * (x - sa)) / (sb - sa);
    const lim = (sb - sa) / ratio;
    const consider = (x: number) => {
      const val = v(x) - chordV(x);
      const U = Math.abs(val) / lim;
      if (U > best.U) best = { value: val, x, limit: lim, U };
    };
    consider((sa + sb) / 2);
    scanRoots((x) => slope(x) - (wb - wa) / (sb - sa), sa, sb, consider, 128);
  }
  return best;
}

// ---- Several levels: transverses / stiffeners / girders -----------------------------------
interface ASolution {
  resp: BeamResponse;
  slope: (s: number) => number;
  /** Closed-form solution when the member has no intermediate supports (hand-checkable). */
  closed: BeamSolution | null;
  /** Reaction (upward, on the member) at each supporting member, keyed by member id. */
  reac: Map<number, number>;
  ends: [number, number];
}

function multiLevel(ctx: Ctx): Part {
  const { inputs, rb, layout, ownLoads, memberChecks, sideSign, p } = ctx;
  const { plate, material: mat, stiffeners: st, criteria: cr } = inputs;
  const M = layout.members;
  const E = mat.E_MPa;
  const circle = layout.shape === 'circle';
  const hDir = layout.pressureDir === 'h';
  const hinged = inputs.girders?.stiffenerConnection === 'hinged';
  const intercostal = inputs.transverses?.connection === 'intercostal';
  const words = boundaryWords(layout);
  const NM = (f: Family) => layout.names[f].many;
  const warnings: Warning[] = [];
  const checks: CheckResult[] = [];
  const audits: AuditResult[] = [];
  const members: MemberResult[] = [];

  // ---- Hierarchy (Method A) -----------------------------------------------------------------
  // P-24: by stiffness (default) or the fixed order by member type ('declared', pre-v5 files).
  const declared: Family[] = (hDir ? (['transverse', 'stiffener', 'girder', 'vgirder'] as Family[]) : (['stiffener', 'girder', 'vgirder'] as Family[])).filter((f) => M.some((m) => m.family === f));
  const ranked = rankFamilies(layout, (f) => {
    const fi = familyInput(inputs, f);
    return { section: fi.section, end: fi.end, eb: fi.eb };
  }, plate.t_mm, mat.rho_kg_m3, E, { hinged, intercostal });
  const byStiffness = inputs.loadPathOrder === 'stiffness';
  const flat: Family[] = byStiffness ? ranked.order : declared;
  // P-26: horizontal and vertical girders cross at the same level, so Method A solves them together
  // as one grid (on the boundary, or on any stiffer level), placed at the stiffer of the two.
  const bothPrimaries = flat.includes('girder') && flat.includes('vgirder');
  const topPrimary = Math.max(flat.indexOf('girder'), flat.indexOf('vgirder'));
  const groups: Family[][] = [];
  flat.forEach((f, i) => {
    if (!bothPrimaries || !isPrimary(f)) groups.push([f]);
    else if (i === topPrimary) groups.push(flat.filter(isPrimary));
  });
  const order: Family[] = groups.flat();
  const rank = (f: Family) => groups.findIndex((g) => g.includes(f));
  const inA = (m: MemberLine) => rank(m.family) >= 0;
  /** Members that support m in the series model: crossing members of a higher level. */
  const supporters = (m: MemberLine) => (inA(m) ? m.crossings.filter((c) => rank(M[c]!.family) > rank(m.family)) : []);
  const at = (m: MemberLine, other: MemberLine) => other.pos - m.s0;
  const hingeAt = (m: MemberLine, other: MemberLine) =>
    (m.family === 'stiffener' && other.family === 'girder' && hinged) || (m.family === 'transverse' && (other.family === 'stiffener' || other.family === 'vgirder') && intercostal);
  const fam = (m: MemberLine) => familyInput(inputs, m.family);
  const own = M.map((m) => ownLoads(m));

  const solveA = (m: MemberLine, loads: BeamLoad[], EI: number): ASolution => {
    const sup = supporters(m);
    const end = fam(m).end;
    if (sup.length === 0) {
      const sol = solveBeam(m.span, EI, end, loads);
      return { resp: { ...sol, supportS: [0, m.span] }, slope: sol.slope, closed: sol, reac: new Map(), ends: [sol.RA, sol.RB] };
    }
    const sPos = [0, ...sup.map((c) => at(m, M[c]!)), m.span];
    const nodes: GridNode[] = sPos.map((s) => ({ x: 0, y: s, wFixed: true }));
    const hinges = sup.map((c, j) => (hingeAt(m, M[c]!) ? j + 1 : -1)).filter((j) => j > 0);
    const g = solveGrid(nodes, [{ name: m.name, nodes: nodes.map((_, i) => i), EI, loads, fixedStart: end === 'FF', fixedEnd: end === 'FF', hinges }]);
    const gm = g.members[0]!;
    const reac = new Map<number, number>();
    sup.forEach((c, j) => reac.set(c, g.reactions.get(j + 1)!));
    return { resp: gridResponse(gm, 0, sPos.length - 1), slope: gm.slope, closed: null, reac, ends: [g.reactions.get(0)!, g.reactions.get(sPos.length - 1)!] };
  };

  /** P-26: the members of a multi-family level solved together as one grid: crossings inside the
   *  level are shared nodes, crossings with higher levels are rigid supports. */
  const solveGroupA = (ms: MemberLine[], loadsOf: (m: MemberLine) => BeamLoad[], EIm: (m: MemberLine) => number): Map<number, ASolution> => {
    const inGroup = new Set(ms.map((m) => m.id));
    const gn: GridNode[] = [];
    const key = new Map<string, number>();
    const nd = (x: number, y: number, fixed: boolean) => {
      const k = `${x}|${y}`;
      if (!key.has(k)) {
        key.set(k, gn.length);
        gn.push({ x, y, wFixed: fixed });
      }
      return key.get(k)!;
    };
    const cross = (a: MemberLine, b: MemberLine, fixed: boolean) => (a.dir === 'v' ? nd(a.pos, b.pos, fixed) : nd(b.pos, a.pos, fixed));
    const defs = ms.map((m) => {
      const pa = planPoint(m, 0);
      const pb = planPoint(m, m.span);
      const sup = supporters(m);
      const inner = m.crossings.filter((c) => inGroup.has(c) || sup.includes(c)).map((c) => cross(m, M[c]!, !inGroup.has(c)));
      const ns = [nd(pa.x, pa.y, true), ...inner, nd(pb.x, pb.y, true)];
      const end = fam(m).end;
      const hinges = sup.filter((c) => hingeAt(m, M[c]!)).map((c) => cross(m, M[c]!, true));
      const gm: GridMember = { name: m.name, nodes: ns, EI: EIm(m), loads: loadsOf(m), fixedStart: end === 'FF', fixedEnd: end === 'FF', hinges };
      return { m, ns, sup, gm };
    });
    const g = solveGrid(gn, defs.map((d) => d.gm));
    const out = new Map<number, ASolution>();
    defs.forEach((d, i) => {
      const gm = g.members[i]!;
      const reac = new Map<number, number>();
      for (const c of d.sup) reac.set(c, gm.delivered.get(cross(d.m, M[c]!, true)) ?? 0);
      const first = d.ns[0]!;
      const last = d.ns[d.ns.length - 1]!;
      out.set(d.m.id, { resp: gridResponse(gm, first, last), slope: gm.slope, closed: null, reac, ends: [gm.delivered.get(first) ?? 0, gm.delivered.get(last) ?? 0] });
    });
    return out;
  };

  // Level by level with EI = 1: reactions on rigid supports do not depend on EI, so the transfer
  // loads, the moment diagrams (for C_L) and the equipment shares are fixed before sections exist.
  const recv: BeamLoad[][] = M.map(() => []);
  const sections: { eb: EffectiveBreadthResult; sec: SectionProps; share: number }[] = new Array(M.length);
  const ebPrefix = (m: MemberLine) => `${m.family === 'vgirder' ? 'vg' : m.family[0]}${m.k}.eb`;
  for (const grp of groups) {
    const gms = M.filter((mm) => grp.includes(mm.family));
    // A multi-family level (crossing primaries): its transfer loads to higher levels depend on the
    // members' relative stiffness, so they come from a solve with the real sections.
    const joint = grp.length > 1;
    for (const m of gms) {
      const loadsA = [...own[m.id]!.loads, ...recv[m.id]!];
      const unit = solveA(m, loadsA, 1);
      // Equipment share for the shear-lag rule: own equipment only (pressure and transferred member reactions count as distributed).
      const share = equipmentShare(loadsA, own[m.id]!.nPressure, (ld) => solveA(m, ld, 1).resp, own[m.id]!.loads.length);
      const cl = isPrimary(m.family) ? null : zeroMomentPoints(unit.resp.M, unit.resp.Mmax.x, m.span);
      const fi = fam(m);
      const eb = effectiveBreadth(fi.eb.method, m.b, m.span, fi.end, fi.eb.user_mm, share > 0.5, ebPrefix(m), cl ?? undefined);
      sections[m.id] = { eb, sec: computeSection(fi.section, eb.be_mm, plate.t_mm, mat.rho_kg_m3), share };
      if (!joint) for (const [c, R] of unit.reac) recv[c]!.push({ kind: 'point', P: R, a: at(M[c]!, m), label: m.name });
    }
    if (joint) {
      const sol = solveGroupA(gms, (m) => [...own[m.id]!.loads, ...recv[m.id]!], (m) => E * sections[m.id]!.sec.I);
      for (const m of gms) for (const [c, R] of sol.get(m.id)!.reac) recv[c]!.push({ kind: 'point', P: R, a: at(M[c]!, m), label: m.name });
    }
  }
  for (const m of M.filter((mm) => !inA(mm))) {
    // Members outside the series model (transverses when the plating spans to the stiffeners): no Method A loads.
    const fi = fam(m);
    const eb = effectiveBreadth(fi.eb.method, m.b, m.span, fi.end, fi.eb.user_mm, false, ebPrefix(m));
    sections[m.id] = { eb, sec: computeSection(fi.section, eb.be_mm, plate.t_mm, mat.rho_kg_m3), share: 0 };
  }
  const EIof = (m: MemberLine) => E * sections[m.id]!.sec.I;
  const A: (ASolution | null)[] = M.map((m) => (inA(m) && groups[rank(m.family)]!.length === 1 ? solveA(m, [...own[m.id]!.loads, ...recv[m.id]!], EIof(m)) : null));
  for (const grp of groups.filter((g) => g.length > 1)) {
    const gms = M.filter((mm) => grp.includes(mm.family));
    for (const [id, a] of solveGroupA(gms, (m) => [...own[m.id]!.loads, ...recv[m.id]!], EIof)) A[id] = a;
  }

  // ---- Method C: tributary-area hand check (P-27) ------------------------------------------
  const C = runMethodC(ctx, groups, supporters, (m) => sections[m.id]!.sec, (m) => fam(m).end, audits);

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
  /** Node of the crossing between members a and b. */
  const crossNode = (a: MemberLine, b: MemberLine) => (a.dir === 'v' ? node(a.pos, b.pos, false) : node(b.pos, a.pos, false));
  const gmembers: GridMember[] = M.map((m) => {
    const pa = planPoint(m, 0);
    const pb = planPoint(m, m.span);
    const inner = m.crossings.map((c) => crossNode(m, M[c]!));
    const ns = [node(pa.x, pa.y, true), ...inner, node(pb.x, pb.y, true)];
    const end = fam(m).end;
    return {
      name: m.name,
      nodes: ns,
      EI: EIof(m),
      loads: own[m.id]!.loads,
      fixedStart: end === 'FF',
      fixedEnd: end === 'FF',
      hinges: m.crossings.filter((c) => hingeAt(m, M[c]!)).map((c) => crossNode(m, M[c]!)),
    };
  });
  const Bsol = solveGrid(nodes, gmembers);
  /** Force delivered by member a onto the node it shares with member b (Method B, downward +). */
  const transferB = (a: MemberLine, b: MemberLine) => Bsol.members[a.id]!.delivered.get(crossNode(a, b)) ?? 0;

  // ---- Member results (Method B governs) ---------------------------------------------------
  const rowsCmp: ComparisonRow[] = [];
  const maxU = (list: CheckResult[]) => list.reduce((a, c) => (c.U > a.U ? c : a), list[0]!);
  const supportS = (m: MemberLine) => [0, ...supporters(m).map((c) => at(m, M[c]!)), m.span];
  for (const m of M) {
    const gm = Bsol.members[m.id]!;
    const gmDef = gmembers[m.id]!;
    const { eb, sec, share } = sections[m.id]!;
    const resp = gridResponse(gm, gmDef.nodes[0]!, gmDef.nodes[gmDef.nodes.length - 1]!);
    const sup = supportS(m);
    const rd = relativeDeflection(gm.v, gm.slope, sup, cr.memberDeflectionRatio);
    const basis =
      sup.length > 2
        ? `relative to the chord between adjacent supports (${supporters(m).map((c) => NM(M[c]!.family)).filter((v, i, arr) => arr.indexOf(v) === i).join(', ')} may deflect)`
        : 'absolute (between the end supports)';
    const defl = { value: rd.value, x: rd.x, limit: rd.limit, basis };
    const mc = memberChecks(m.name, sec, resp, defl);
    checks.push(...mc.list);
    const gB = maxU(mc.list);
    const a = A[m.id];
    if (a) {
      const aRd = relativeDeflection(a.resp.v, a.slope, sup, cr.memberDeflectionRatio);
      const gA = maxU(memberChecks(m.name, sec, a.resp, { value: aRd.value, limit: aRd.limit }).list);
      rowsCmp.push({ member: m.name, UA: gA.U, checkA: gA.title, UB: gB.U, checkB: gB.title });
    } else rowsCmp.push({ member: m.name, UA: 0, checkA: 'not in Method A (load sharing only)', UB: gB.U, checkB: gB.title });
    members.push({
      name: m.name,
      family: m.family,
      stiffeners: m.family === 'stiffener' ? [m.k] : [],
      tributary_mm: m.b,
      loads: own[m.id]!.loads,
      sol: resp,
      eb,
      section: sec,
      plateFibre: { min: Math.min(mc.fMax.plate, mc.fMin.plate), max: Math.max(mc.fMax.plate, mc.fMin.plate) },
      flangeFibre: { min: Math.min(mc.fMax.flange, mc.fMin.flange), max: Math.max(mc.fMax.flange, mc.fMin.flange) },
      tauMax: mc.tau,
      equipmentShare: share,
      deflection: defl,
    });
    const longest = Math.max(...sup.slice(1).map((s, j) => s - sup[j]!));
    memberWarnings(warnings, m.name, eb, sec, share, longest, ctx, -Math.min(mc.fMax.plate, mc.fMin.plate, 0));
    shortChordWarning(warnings, ctx, m.name, m.span, sec.H_mm, m.family === 'stiffener' ? st.spacing_mm : m.b);
    if (isPrimary(m.family) && m.crossings.length === 0)
      warnings.push({ id: 'EQ-W15', kind: 'informational', target: m.name, message: 'No stiffener crosses this girder (its chord ends before the nearest stiffener); it carries only loads applied to it directly.' });
    const datumRel = Math.abs(sec.I_altDatum - sec.I) / sec.I;
    audits.push({ id: 'AUD-09', title: `${m.name}: I_NA independent of datum`, residual: datumRel, tolerance: AUDIT_TOL, pass: datumRel <= AUDIT_TOL });
  }

  // ---- Support flexibility (EQ-W4, informational under Method B) -----------------------------
  let flex = 0;
  for (const m of M) {
    const sup = supporters(m);
    if (!sup.length) continue;
    const gm = Bsol.members[m.id]!;
    const own_ = Math.abs(relativeDeflection(gm.v, gm.slope, supportS(m), 1).value);
    const move = Math.max(...sup.map((c) => Math.abs(gm.v(at(m, M[c]!)))));
    if (own_ > 0) flex = Math.max(flex, move / own_);
  }
  if (flex > 0.2)
    warnings.push({
      id: 'EQ-W4',
      kind: 'informational',
      target: 'Supporting members',
      message: `Supporting members deflect up to ${flex.toFixed(2)} × the supported members' own span deflection, so the rigid-support series model (Method A) is not representative; the verdict uses the coupled model (Method B).`,
    });
  if (!byStiffness && !hDir && layout.transverses.length)
    warnings.push({
      id: 'EQ-W17',
      kind: 'informational',
      target: `${layout.names.transverse.one}s`,
      message: 'The plating spans to the stiffeners, so the transverse stiffeners carry no pressure directly: they only share load through the coupled model (Method B). Method A ignores them (one-way independent check).',
    });

  if (!byStiffness) {
    // EQ-W18: the declared order puts a stiffer family under a softer one, or leaves out a family
    // that is stiffer than one it includes (that family would really carry the softer one).
    const sub = ranked.order.filter((f) => declared.includes(f));
    const stifferOmitted = ranked.order.filter((f) => !declared.includes(f) && ranked.order.indexOf(f) > ranked.order.indexOf(declared[0]!));
    if (sub.join('>') !== declared.join('>') || stifferOmitted.length)
      warnings.push({
        id: 'EQ-W18',
        kind: 'informational',
        target: 'Load path (Method A)',
        message: `The declared Method A order (${declared.map((f) => NM(f)).join(' → ')}) differs from the stiffness ranking (${ranked.order.map((f) => NM(f)).join(' → ')})${
          stifferOmitted.length ? `; the ${stifferOmitted.map((f) => NM(f)).join(', ')} are stiffer but are left out of Method A` : ''
        }. A softer family is being treated as carrying a stiffer one, so Method A utilisations can be badly wrong. Method B (the verdict) is not affected; choose "load path by stiffness".`,
      });
  }
  if (byStiffness && ranked.constrained)
    warnings.push({
      id: 'EQ-W18',
      kind: 'informational',
      target: 'Load path (Method A)',
      message: `Hinged/intercostal connections fix part of the Method A order (a member cut at a crossing must be supported there), so it departs from the pure stiffness ranking: ${ranked.order.map((f) => NM(f)).join(' → ')}.`,
    });

  // ---- Audits (Method B) -------------------------------------------------------------------
  const applied = appliedTotal(inputs, p, layout.area);
  const scale = Math.max(applied, 1e-30);
  const Rsum = [...Bsol.reactions.values()].reduce((a, b) => a + b, 0);
  const aud01 = applied > 0 ? Math.abs(applied - (Rsum + ctx.edgeLoad)) / applied : Math.abs(Rsum + ctx.edgeLoad);
  audits.unshift({ id: 'AUD-01', title: `Global (Method B): applied load = Σ boundary reactions + ${words.edgeAudit}`, residual: aud01, tolerance: AUDIT_TOL, pass: aud01 <= AUDIT_TOL });
  // Per family: own loads = delivered to the boundary + delivered to other members.
  const fams = FAMILIES.filter((f) => M.some((m) => m.family === f));
  const famTotals = new Map<Family, { load: number; toBoundary: number; toMembers: number }>();
  for (const f of fams) {
    const t = { load: 0, toBoundary: 0, toMembers: 0 };
    for (const m of M.filter((mm) => mm.family === f)) {
      const gm = Bsol.members[m.id]!;
      t.load += gm.totalLoad;
      for (const [nid, force] of gm.delivered) {
        if (nodes[nid]!.wFixed) t.toBoundary += force;
        else t.toMembers += force;
      }
    }
    famTotals.set(f, t);
    const r = Math.abs(t.load - t.toBoundary - t.toMembers) / scale;
    audits.push({ id: 'AUD-02', title: `${NM(f)[0]!.toUpperCase()}${NM(f).slice(1)}: own loads = delivered to the boundary + delivered to other members`, residual: r, tolerance: AUDIT_TOL, pass: r <= AUDIT_TOL });
  }
  // Node equilibrium at every free intersection: the forces the members deliver there sum to zero.
  const nodeSum = new Map<number, number>();
  for (const gm of Bsol.members) for (const [nid, force] of gm.delivered) if (!nodes[nid]!.wFixed) nodeSum.set(nid, (nodeSum.get(nid) ?? 0) + force);
  const aud02n = Math.max(0, ...[...nodeSum.values()].map((v) => Math.abs(v) / scale));
  audits.push({ id: 'AUD-02', title: 'Every intersection: force delivered by one member = force taken by the other', residual: aud02n, tolerance: AUDIT_TOL, pass: aud02n <= AUDIT_TOL });
  // Per member equilibrium
  let worst = 0;
  Bsol.members.forEach((gm) => {
    const dsum = [...gm.delivered.values()].reduce((a, b) => a + b, 0);
    worst = Math.max(worst, Math.abs(dsum - gm.totalLoad) / scale);
  });
  audits.push({ id: 'AUD-03', title: 'Every member: Σ forces delivered to its nodes = its applied load', residual: worst, tolerance: AUDIT_TOL, pass: worst <= AUDIT_TOL });
  // AUD-05 independent compatibility: each member without hinges is re-solved in closed form on its
  // own end supports, with the solved intersection forces as point loads; its deflection at every
  // intersection must equal the grid displacement there.
  const wScale = Math.max(1e-30, ...Bsol.w.map(Math.abs));
  let comp = 0;
  let nComp = 0;
  let skipped = 0;
  for (const m of M) {
    if (!m.crossings.length) continue;
    if (gmembers[m.id]!.hinges.length) {
      skipped++;
      continue;
    }
    const loadsCF: BeamLoad[] = [...own[m.id]!.loads, ...m.crossings.map((c) => ({ kind: 'point' as const, P: -transferB(m, M[c]!), a: at(m, M[c]!), label: M[c]!.name }))];
    const cf = solveBeam(m.span, EIof(m), fam(m).end, loadsCF);
    m.crossings.forEach((c) => (comp = Math.max(comp, Math.abs(cf.v(at(m, M[c]!)) - Bsol.w[crossNode(m, M[c]!)]!) / wScale)));
    nComp++;
  }
  audits.push({
    id: 'AUD-05',
    title: `Compatibility: deflections at every intersection recomputed independently by closed form for ${nComp} members${skipped ? ` (${skipped} members with hinges are not re-solved; the members they connect to are)` : ''}`,
    residual: comp,
    tolerance: 1e-6,
    pass: comp <= 1e-6,
  });
  const resTol = Math.max(1e-9, 1e-14 * Bsol.pivotRatio);
  audits.push({ id: 'AUD-06', title: `Solver residual ‖Kd − F‖/‖F‖ (pivot ratio ${Bsol.pivotRatio.toExponential(1)})`, residual: Bsol.residualRel, tolerance: resTol, pass: Bsol.residualRel <= resTol });
  // Method A global closure: every series member's end reactions + outboard strips = applied.
  const aEnds = (f: Family) => M.filter((m) => m.family === f && A[m.id]).reduce((s, m) => s + A[m.id]!.ends[0] + A[m.id]!.ends[1], 0);
  const aAll = order.reduce((s, f) => s + aEnds(f), 0);
  const aud01A = applied > 0 ? Math.abs(applied - (aAll + ctx.edgeLoad)) / applied : 0;
  audits.push({ id: 'AUD-01', title: `Global (Method A): applied = Σ end reactions of ${order.map((f) => NM(f)).join(', ')} + ${words.edgeAudit}`, residual: aud01A, tolerance: AUDIT_TOL, pass: aud01A <= AUDIT_TOL });

  // ---- Comparison of loads into the girders -------------------------------------------------
  const girderLoadCmp = layout.girders.map((g) => ({
    girder: g.name,
    A: g.crossings.reduce((s, c) => s + (A[c]?.reac.get(g.id) ?? 0), 0),
    B: g.crossings.reduce((s, c) => s + transferB(M[c]!, g), 0),
  }));

  // ---- Record ---------------------------------------------------------------------------------
  const memberMax = (name: string) => memberMaxU(checks, name);
  for (const f of fams.filter((ff) => !isPrimary(ff))) {
    const list = M.filter((m) => m.family === f);
    const gov = list.reduce((a, m) => (memberMax(m.name) > memberMax(a.name) ? m : a));
    const res = members[gov.id]!;
    const fi = fam(gov);
    const prefix = f === 'stiffener' ? 'stiff' : 'trans';
    const g = sectionGroup(
      rb,
      prefix,
      `${NM(f)[0]!.toUpperCase()}${NM(f).slice(1)}: ${gov.name} (governing), ${circle ? `chord ${gov.span.toFixed(0)} mm, ` : ''}attached breadth ${gov.b.toFixed(1)} mm, ${fi.end === 'SS' ? 'simply supported' : 'fixed'} ends`,
      res.eb,
      res.section,
      E,
      memberGeomSteps(`${prefix}.geo`, gov, layout, p),
    );
    const a = A[gov.id];
    if (a) {
      const sPos = supportS(gov);
      const sup = supporters(gov);
      const recvTotal = recv[gov.id]!.reduce((s, l) => s + (l.kind === 'point' ? l.P : 0), 0);
      g.steps.push({
        id: `${prefix}.A`,
        title: `Method A (rigid supports): ${gov.name} reactions on the boundary${sup.length ? ` and on the ${[...new Set(sup.map((c) => NM(M[c]!.family)))].join(', ')}` : ''}`,
        category: 'NUM',
        ref: 'EQ-22/23',
        note: `${recv[gov.id]!.length ? `Receives ${recv[gov.id]!.length} point loads from the level below (Σ ${fmtN(recvTotal)} N, EQ-25). ` : ''}Solved as ${
          sup.length === 0 ? 'a single span' : sup.some((c) => hingeAt(gov, M[c]!)) ? 'a chain of simply supported spans (hinged at its supports)' : 'a continuous beam'
        } on rigid supports at s = ${sPos.map((s) => s.toFixed(0)).join(', ')} mm from end A by the exact direct-stiffness method. Reactions: ${[a.ends[0], ...sup.map((c) => a.reac.get(c)!), a.ends[1]].map(fmtN).join(', ')} N.`,
        result: { value: sup.length ? a.reac.get(sup[0]!)! : a.ends[0], unit: 'N' },
      });
    }
    g.steps.push(...stressSteps(prefix, res.section, Math.abs(res.sol.Mmax.value) >= Math.abs(res.sol.Mmin.value) ? res.sol.Mmax.value : res.sol.Mmin.value, Math.abs(res.sol.Vabs.value), sideSign));
  }
  for (const gl of [...layout.girders, ...layout.vgirders]) {
    const res = members[gl.id]!;
    const fi = fam(gl);
    const gp = gl.family === 'vgirder' ? 'vg' : 'g';
    const gg = sectionGroup(
      rb,
      `${gp}${gl.k}`,
      `${gl.name} at ${gl.dir === 'v' ? 'x' : 'y'} = ${gl.pos.toFixed(0)} mm: ${circle ? `chord ${gl.span.toFixed(0)} mm, ` : ''}plate breadth ${gl.b.toFixed(1)} mm, ${fi.end === 'SS' ? 'simply supported' : 'fixed'} ends`,
      res.eb,
      res.section,
      E,
    );
    const aG = A[gl.id];
    if (aG?.closed) {
      const ga = rb.group(`${gp}${gl.k}A`, `${gl.name}, Method A (series): ${hDir ? 'pressure on its strip and ' : ''}reactions of the members it supports as point loads, Roark closed form (hand-checkable)`);
      ga.steps.push(...beamSteps(aG.closed, `${gp}${gl.k}.A`));
    }
    gg.steps.push(...stressSteps(`${gp}${gl.k}`, res.section, Math.abs(res.sol.Mmax.value) >= Math.abs(res.sol.Mmin.value) ? res.sol.Mmax.value : res.sol.Mmin.value, Math.abs(res.sol.Vabs.value), sideSign));
  }
  for (const grp of groups.filter((g) => g.length > 1)) {
    const gms = M.filter((m) => grp.includes(m.family));
    const nX = gms.filter((m) => m.dir === 'v').reduce((a, m) => a + m.crossings.filter((c) => grp.includes(M[c]!.family)).length, 0);
    const gp = rb.group('P', `Method A, primary level: ${grp.map((x) => NM(x)).join(' and ')} solved together as one grid (P-26)`);
    gp.steps.push({
      id: 'P.model',
      title: 'Crossing primaries as one level',
      category: 'IDL',
      ref: 'EQ-22/23',
      note: `The ${grp.map((x) => NM(x)).join(' and ')} cross at the same level, so neither is a rigid support for the other: they are solved together (${gms.length} members, ${nX} crossings) by the direct-stiffness grid, with the loads received from the level below and the boundary as rigid supports. Their own sharing therefore follows their stiffness, as in Method B; the difference from Method B is only that lower levels sit on rigid supports.`,
    });
    for (const m of gms) {
      const a = A[m.id]!;
      gp.steps.push({
        id: `P.${m.id}`,
        title: `${m.name}: end reactions on the boundary (Method A)`,
        category: 'NUM',
        ref: 'EQ-25',
        note: `Received ${recv[m.id]!.length} point loads from the level below (Σ ${fmtN(recv[m.id]!.reduce((t, l) => t + (l.kind === 'point' ? l.P : 0), 0))} N). End reactions ${fmtN(a.ends[0])} N and ${fmtN(a.ends[1])} N; max moment ${fmtN(a.resp.Mmax.value)} N·mm.`,
        result: { value: a.ends[0] + a.ends[1], unit: 'N' },
      });
    }
  }
  const nInter = M.filter((m) => m.dir === 'v').reduce((a, m) => a + m.crossings.length, 0);
  const gb = rb.group('B', `Method B (coupled): all ${fams.map((f) => NM(f)).join(', ')} in one torsion-free beam grid (verdict basis)`);
  gb.steps.push({
    id: 'B.model',
    title: 'Coupled model',
    category: 'NUM',
    ref: 'EQ-22/23',
    note: `${nodes.length} nodes, ${Bsol.dofCount} degrees of freedom; members connected at ${nInter} intersections${inputs.girders ? `; stiffeners ${hinged ? 'hinged at' : 'continuous over'} the girders` : ''}${inputs.transverses ? `; transverses ${intercostal ? 'intercostal (hinged at each stiffener)' : 'continuous over the stiffeners'}` : ''}; no torsion (P-06); member neutral-axis offsets ignored (P-08). Exact Euler–Bernoulli elements.`,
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

  // ---- Record: Method C, governing member of each family (hand-checkable) ------------------
  const gc = rb.group('C', 'Method C (tributary-area hand check, P-27): each member simply supported between its supports, loaded by the area it supports');
  gc.steps.push({
    id: 'C.rule',
    title: 'Load on a member',
    category: 'IDL',
    ref: 'EQ-28',
    symbolic: 'w = p\\,\\bar{b} + \\frac{\\Sigma R}{L}',
    note: 'Own strip pressure p·b̄ (members the plating spans to), plus the reactions of the members it supports spread uniformly over its span: the pressure on the area it supports. Spans between supports are simply supported (no continuity); a member with no intermediate support keeps its own end condition. Comparison only: the verdict uses Method B.',
  });
  for (const f of fams) {
    const ms = M.filter((m) => m.family === f);
    const g = ms.reduce((a, m) => (C.byId.get(m.id)!.UC > C.byId.get(a.id)!.UC ? m : a));
    const c = C.byId.get(g.id)!;
    const sp = c.spans.reduce((a, x) => (Math.abs(x.sol.Mmax.value) > Math.abs(a.sol.Mmax.value) ? x : a));
    gc.steps.push({
      id: `C.${g.id}`,
      title: `${g.name}: ${c.spans.length} span${c.spans.length > 1 ? 's' : ''} (${c.spans.map((x) => (x.s1 - x.s0).toFixed(0)).join(', ')} mm); governing span ${(sp.s1 - sp.s0).toFixed(0)} mm, ${sp.end === 'SS' ? 'simply supported' : 'fixed ends'}`,
      category: 'NUM',
      ref: 'EQ-28',
      note: `${c.received_N ? `Receives ${fmtN(c.received_N)} N from the members it supports, spread as w = ${fmtN(c.wReceived)} N/mm over ${g.span.toFixed(0)} mm. ` : ''}Governing check ${c.checkC}, U = ${c.UC.toFixed(3)}.`,
      result: { value: sp.sol.Mmax.value, unit: 'N mm' },
    });
    gc.steps.push(...beamSteps(sp.sol, `C.${g.id}.b`));
  }

  // ---- Sensitivity b_e = s/2 for the members the plating spans to (Method B forces held) ----
  let gov: CheckResult | null = null;
  for (const m of M.filter((mm) => mm.strip && !isPrimary(mm.family))) {
    const res = members[m.id]!;
    const sec2 = computeSection(fam(m).section, m.b / 2, plate.t_mm, mat.rho_kg_m3);
    const scaleDef = res.section.I / sec2.I;
    for (const c of memberChecks(m.name, sec2, res.sol, { value: res.deflection.value * scaleDef, limit: res.deflection.limit }).list) if (!gov || c.U > gov.U) gov = c;
  }

  // ---- η estimate (EQ-20): exactly two crossing families --------------------------------------
  const dirOfF = (x: Family) => (x === 'stiffener' || x === 'vgirder' ? 'v' : 'h');
  let eta: NonNullable<CalcResult['comparison']>['eta'] = null;
  if (fams.length === 2 && dirOfF(fams[0]!) !== dirOfF(fams[1]!)) {
    const two = fams as [Family, Family];
    const rep = two.map((x) => M.filter((m) => m.family === x).reduce((a, b) => (b.span > a.span ? b : a)));
    const sOf = (x: Family) => {
      const ms = M.filter((m) => m.family === x);
      return ms.reduce((a, m) => a + m.b, 0) / ms.length;
    };
    const ins = two.map((x, i) => ({ E, I: sections[rep[i]!.id]!.sec.I, end: fam(rep[i]!).end, s: sOf(x), L: rep[i]!.span })) as [Parameters<typeof etaEstimate>[0][0], Parameters<typeof etaEstimate>[0][0]];
    const result = etaEstimate(ins, p);
    const toB = two.map((x) => famTotals.get(x)!.toBoundary);
    const tot = toB[0]! + toB[1]!;
    eta = {
      families: two,
      s: [ins[0].s, ins[1].s],
      L: [ins[0].L, ins[1].L],
      I: [ins[0].I, ins[1].I],
      result,
      shareB: [toB[0]! / tot, toB[1]! / tot],
    };
    const r7 = Math.abs(result.eta[0] + result.eta[1] - 1);
    audits.push({ id: 'AUD-07', title: 'η estimate (EQ-20): Σ η = 1', residual: r7, tolerance: 1e-12, pass: r7 <= 1e-12 });
    if (result.mixedEnds)
      warnings.push({
        id: 'EQ-W7',
        kind: 'informational',
        target: 'η estimate',
        message: `The two families have different end conditions (C = ${result.C.map((c) => (c === 5 / 384 ? '5/384' : '1/384')).join(' and ')}), so the η split is heuristic (EQ-21). It is a comparison only; the verdict uses Method B.`,
      });
  }

  // ---- Ledger (Method B) ------------------------------------------------------------------------
  const ledger: CalcResult['ledger'] = [{ label: words.applied, value_N: applied, kind: 'applied' }];
  for (const f of fams) ledger.push({ label: `Applied directly to the ${NM(f)} (pressure strips + equipment)`, value_N: famTotals.get(f)!.load, kind: 'direct', to: f });
  // Net transfer between each pair of crossing families, stated in the direction it flows (Method B).
  // Every pair of perpendicular families (transverse/stiffener, transverse/vertical girder,
  // stiffener/girder, girder/vertical girder), in a fixed order.
  const dirOf = (x: Family) => (x === 'stiffener' || x === 'vgirder' ? 'v' : 'h');
  const pairs: [Family, Family][] = [];
  FAMILIES.forEach((x, i) => FAMILIES.slice(i + 1).forEach((y) => dirOf(x) !== dirOf(y) && pairs.push([x, y])));
  for (const [a0, b0] of pairs) {
    const ms = M.filter((m) => m.family === a0);
    if (!ms.length || !M.some((m) => m.family === b0)) continue;
    const v0 = ms.reduce((s, m) => s + m.crossings.filter((c) => M[c]!.family === b0).reduce((t, c) => t + transferB(m, M[c]!), 0), 0);
    const [a, b, v] = v0 < 0 ? [b0, a0, -v0] : [a0, b0, v0];
    ledger.push({ label: `${NM(a)[0]!.toUpperCase()}${NM(a).slice(1)} → ${NM(b)} (net)`, value_N: v, kind: 'transfer', from: a, to: b });
  }
  for (const f of fams) ledger.push({ label: words.ends(f), value_N: famTotals.get(f)!.toBoundary, kind: 'boundary', from: f });
  ledger.push({ label: words.edge, value_N: ctx.edgeLoad, kind: 'edge' });

  return {
    members,
    checks,
    audits,
    warnings,
    sensitivity: gov ? { title: `Checks of the members the plating spans to repeated with b_e = b/2 (Clarkson), Method B forces held, deflection scaled by I`, governing: gov } : null,
    methods: {
      rows: M.map((m) => {
        const c = C.byId.get(m.id)!;
        const row = rowsCmp[m.id]!;
        return { member: m.name, family: m.family, UA: row.UA, UB: row.UB, UC: c.UC, checkC: c.checkC, spansC: c.spans.map((sp) => sp.s1 - sp.s0), receivedC_N: c.received_N, traceC: c.trace };
      }),
      applied_N: applied,
      cToBoundary_N: C.toBoundary,
      edge_N: ctx.edgeLoad,
    },
    comparison: {
      rows: rowsCmp,
      girderLoads: girderLoadCmp,
      supportFlexibility: flex,
      girderA: layout.girders.filter((g) => A[g.id]).map((g) => ({ name: g.name, RA: A[g.id]!.ends[0], RB: A[g.id]!.ends[1], Mmax: A[g.id]!.resp.Mmax.value })),
      stiffenerEndsA_N: aEnds('stiffener'),
      levels: order,
      groups,
      eta,
      orderBasis: byStiffness ? 'stiffness' : 'declared',
      ranking: ranked.ranking,
    },
    grid: { nodes: nodes.map((n) => ({ x: n.x, y: n.y, fixed: !!n.wFixed })), w: [...Bsol.w] },
    ledger,
  };
}

function memberMaxU(checks: CheckResult[], name: string): number {
  return Math.max(...checks.filter((c) => c.target === name).map((c) => c.U));
}

function fmtN(x: number): string {
  return Math.abs(x) >= 100 ? x.toFixed(0) : x.toPrecision(4);
}
