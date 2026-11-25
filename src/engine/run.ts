// Stage 1 calculation: one-level stiffened panel (minor bulkhead template).
// Order (01 §5.2): validate → layout & loads → members → plate panels → checks →
// audits → warnings → status. The returned record is rendered by UI and report alike.

import type { ProjectInputs } from './types';
import { validateInputs, countStiffeners, type InputError } from './validate';
import { RecordBuilder, tex, type StepGroup } from './record';
import { solveBeam, beamSteps, type BeamLoad, type BeamSolution } from './beam1d';
import { computeSection, sectionSteps, fibreStresses, type SectionProps } from './section';
import { effectiveBreadth, type EffectiveBreadthResult } from './effectiveBreadth';
import { platePanel, type PlateResult } from './plate';

export const ENGINE_VERSION = '0.1.0';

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

export interface MemberResult {
  name: string;
  stiffeners: number[];
  tributary_mm: number;
  loads: BeamLoad[];
  sol: BeamSolution;
  eb: EffectiveBreadthResult;
  section: SectionProps;
  plateFibre: { min: number; max: number };
  flangeFibre: { min: number; max: number };
  tauMax: number;
  equipmentShare: number;
}

export interface PlateGroup {
  name: string;
  width_mm: number;
  count: number;
  result: PlateResult;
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
  tributaries_mm: number[];
  edgeStrips_mm: [number, number];
  members: MemberResult[];
  plates: PlateGroup[];
  checks: CheckResult[];
  governing: CheckResult | null;
  audits: AuditResult[];
  warnings: Warning[];
  mass: { plate_kg: number; stiffeners_kg: number; total_kg: number; perArea_kg_m2: number };
  sensitivity: { title: string; governing: CheckResult | null } | null;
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
    tributaries_mm: [],
    edgeStrips_mm: [NaN, NaN],
    members: [],
    plates: [],
    checks: [],
    governing: null,
    audits: [],
    warnings: [],
    mass: { plate_kg: NaN, stiffeners_kg: NaN, total_kg: NaN, perArea_kg_m2: NaN },
    sensitivity: null,
    groups: [],
  };
  if (inputErrors.length > 0) return empty;

  const rb = new RecordBuilder();
  const { panel, plate, material: mat, stiffeners: st, criteria: cr } = inputs;
  const B = panel.width_mm;
  const L = panel.span_mm;
  const s = st.spacing_mm;
  const E = mat.E_MPa;

  // ---- Loads and layout -------------------------------------------------------------
  const p = inputs.pressure.unit === 'kPa' ? inputs.pressure.value / 1000 : inputs.pressure.value;
  const sideSign = inputs.pressure.side === 'plate' ? 1 : -1;
  const n = countStiffeners(B, s);
  const xs = Array.from({ length: n }, (_, i) => (i + 1) * s);
  const lines = [0, ...xs, B];
  const trib = xs.map((_, i) => (lines[i + 2]! - lines[i]!) / 2);
  const strips: [number, number] = [xs[0]! / 2, (B - xs[n - 1]!) / 2];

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
    note: `Stiffener positions x = ${xs.map((x) => x.toFixed(0)).join(', ')} mm. Tributary breadth = half the distance to each neighbouring line; the strips between the boundary and the outer stiffeners deliver half their load directly to the boundary (B12 convention).`,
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

  // ---- Members: group identical stiffeners -------------------------------------------
  const memberLoadsFor = (k: number): BeamLoad[] => {
    const loads: BeamLoad[] = [{ kind: 'udl', w: p * trib[k - 1]!, x1: 0, x2: L, label: 'Pressure' }];
    inputs.memberLoads
      .filter((ld) => ld.stiffener === k)
      .forEach((ld, j) => {
        const lbl = ld.label?.trim() || `Equipment ${j + 1}`;
        if (ld.kind === 'point') loads.push({ kind: 'point', P: ld.P_N * ld.factor, a: ld.x_mm, label: lbl });
        else loads.push({ kind: 'udl', w: ld.w_N_per_mm * ld.factor, x1: ld.x1_mm, x2: ld.x2_mm, label: lbl });
      });
    return loads;
  };
  const groupsMap = new Map<string, number[]>();
  for (let k = 1; k <= n; k++) {
    const key = JSON.stringify({ t: trib[k - 1]!.toPrecision(12), l: memberLoadsFor(k).slice(1) });
    groupsMap.set(key, [...(groupsMap.get(key) ?? []), k]);
  }

  const members: MemberResult[] = [];
  const warnings: Warning[] = [];
  const checks: CheckResult[] = [];
  const audits: AuditResult[] = [];
  const sigAllow = cr.fBending * mat.sigmaY_MPa;
  const tauAllow = (cr.fShear * mat.sigmaY_MPa) / Math.sqrt(3);
  const dAllow = L / cr.memberDeflectionRatio;

  const memberChecks = (name: string, sec: SectionProps, sol: BeamSolution) => {
    const fMax = fibreStresses(sec, sol.Mmax.value, sideSign);
    const fMin = fibreStresses(sec, sol.Mmin.value, sideSign);
    const plateAbs = Math.max(Math.abs(fMax.plate), Math.abs(fMin.plate));
    const flangeAbs = Math.max(Math.abs(fMax.flange), Math.abs(fMin.flange));
    const tau = Math.abs(sol.Vabs.value) / sec.Av;
    const defl = Math.abs(sol.vmax.value);
    const list: CheckResult[] = [
      { id: 'member.flange', target: name, title: 'Bending stress, stiffener tip', demand: flangeAbs, capacity: sigAllow, unit: 'MPa', U: flangeAbs / sigAllow, ref: 'EQ-40/42' },
      { id: 'member.plate', target: name, title: 'Bending stress, plate fibre', demand: plateAbs, capacity: sigAllow, unit: 'MPa', U: plateAbs / sigAllow, ref: 'EQ-40/42' },
      { id: 'member.shear', target: name, title: 'Web shear stress', demand: tau, capacity: tauAllow, unit: 'MPa', U: tau / tauAllow, ref: 'EQ-41/42' },
      { id: 'member.deflection', target: name, title: 'Member deflection', demand: defl, capacity: dAllow, unit: 'mm', U: defl / dAllow, ref: 'EQ-43' },
    ];
    return { list, fMax, fMin, tau };
  };

  let gi = 0;
  for (const ks of groupsMap.values()) {
    gi++;
    const k0 = ks[0]!;
    const name = ks.length === 1 ? `Stiffener ${k0}` : `Stiffeners ${ks.join(', ')}`;
    const prefix = `m${gi}`;
    const loads = memberLoadsFor(k0);
    const tribK = trib[k0 - 1]!;
    // Equipment share of peak moment (M2): moments are independent of EI for SS and prismatic FF members.
    const solTotalForShare = solveBeam(L, 1, st.endCondition, loads);
    const equip = loads.slice(1);
    let share = 0;
    if (equip.length > 0) {
      const solEq = solveBeam(L, 1, st.endCondition, equip);
      const mT = Math.max(Math.abs(solTotalForShare.Mmax.value), Math.abs(solTotalForShare.Mmin.value));
      const mE = Math.max(Math.abs(solEq.Mmax.value), Math.abs(solEq.Mmin.value));
      share = mT > 0 ? mE / mT : 0;
    }
    const eb = effectiveBreadth(st.effectiveBreadth.method, tribK, L, st.endCondition, st.effectiveBreadth.user_mm, share > 0.5, `${prefix}.eb`);
    const sec = computeSection(st.section, eb.be_mm, plate.t_mm, mat.rho_kg_m3);
    const EI = E * sec.I;
    const sol = solveBeam(L, EI, st.endCondition, loads);
    const mc = memberChecks(name, sec, sol);
    checks.push(...mc.list);
    members.push({
      name,
      stiffeners: ks,
      tributary_mm: tribK,
      loads,
      sol,
      eb,
      section: sec,
      plateFibre: { min: Math.min(mc.fMax.plate, mc.fMin.plate), max: Math.max(mc.fMax.plate, mc.fMin.plate) },
      flangeFibre: { min: Math.min(mc.fMax.flange, mc.fMin.flange), max: Math.max(mc.fMax.flange, mc.fMin.flange) },
      tauMax: mc.tau,
      equipmentShare: share,
    });

    const g = rb.group(prefix, `${name}: tributary breadth ${tribK.toFixed(1)} mm, ${st.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends`);
    g.steps.push(...eb.steps);
    g.steps.push(...sectionSteps(sec, `${prefix}.sec`));
    g.steps.push({
      id: `${prefix}.EI`,
      title: 'Flexural rigidity',
      category: 'REF',
      ref: 'EQ-17/18',
      symbolic: 'EI',
      substituted: `EI = ${tex(E)}\\cdot${tex(sec.I)}`,
      result: { value: EI, unit: 'N mm^2' },
    });
    g.steps.push(...beamSteps(sol, `${prefix}.beam`));
    const Mgov = Math.abs(sol.Mmax.value) >= Math.abs(sol.Mmin.value) ? sol.Mmax.value : sol.Mmin.value;
    g.steps.push({
      id: `${prefix}.sf`,
      title: 'Bending stress at stiffener tip (governing moment)',
      category: 'REF',
      ref: 'EQ-40',
      symbolic: '\\sigma_f = \\frac{M}{Z_f}',
      substituted: `\\sigma_f = \\frac{${tex(Mgov)}}{${tex(sec.Z_flange)}}`,
      result: { value: fibreStresses(sec, Mgov, sideSign).flange, unit: 'MPa' },
      note: 'Sign: tension positive.',
    });
    g.steps.push({
      id: `${prefix}.sp`,
      title: 'Bending stress at plate outer fibre (governing moment)',
      category: 'REF',
      ref: 'EQ-40',
      symbolic: '\\sigma_p = -\\frac{M}{Z_p}',
      substituted: `\\sigma_p = -\\frac{${tex(Mgov)}}{${tex(sec.Z_plateOuter)}}`,
      result: { value: fibreStresses(sec, Mgov, sideSign).plate, unit: 'MPa' },
      note: 'Sign: tension positive. Plate-side pressure with sagging puts the plating in compression.',
    });
    g.steps.push({
      id: `${prefix}.tau`,
      title: 'Average web shear stress',
      category: 'IDL',
      ref: 'EQ-41',
      symbolic: '\\tau = \\frac{|V|_{max}}{A_v}',
      substituted: `\\tau = \\frac{${tex(Math.abs(sol.Vabs.value))}}{${tex(sec.Av)}}`,
      result: { value: mc.tau, unit: 'MPa' },
    });

    // Warnings for this member
    if (eb.capped)
      warnings.push({ id: 'EQ-W5', kind: 'informational', target: name, message: 'Faulkner effective breadth exceeded the spacing and was capped at b_e = b.' });
    if (eb.fallback)
      warnings.push({
        id: 'EQ-W11',
        kind: 'applicability',
        target: name,
        message: `Point/patch loads cause ${(share * 100).toFixed(0)}% of the peak moment; shear-lag breadth for uniform load is not applicable, b_e = s/2 used.`,
      });
    if (sec.naInPlate)
      warnings.push({ id: 'EQ-W9', kind: 'informational', target: name, message: 'Neutral axis lies within the plate thickness; plate-face stresses use M·c/I directly.' });
    const LH = L / sec.H_mm;
    if (LH < 10)
      warnings.push({ id: 'EQ-W3', kind: 'applicability', target: name, message: `Span/depth = ${LH.toFixed(1)} < 10: shear deformation (neglected) may be significant.` });
    const sigCr = (4 * Math.PI ** 2 * E) / (12 * (1 - mat.nu ** 2)) * (plate.t_mm / s) ** 2;
    const comp = -Math.min(mc.fMax.plate, mc.fMin.plate, 0);
    if (comp > 0.75 * sigCr)
      warnings.push({
        id: 'EQ-W2',
        kind: 'applicability',
        target: name,
        message: `Plating compressive stress ${comp.toFixed(1)} MPa exceeds 0.75·σ_cr = ${(0.75 * sigCr).toFixed(1)} MPa (σ_cr = 4π²E(t/s)²/12(1−ν²)); compression effective width (Faulkner Part II) would govern and is not modelled.`,
      });

    // Per-member audits (AUD-03, AUD-09)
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

  // ---- Plate panels -----------------------------------------------------------------
  const gaps = lines.slice(1).map((x, i) => x - lines[i]!);
  const gapMap = new Map<string, number>();
  gaps.forEach((gw) => gapMap.set(gw.toPrecision(12), (gapMap.get(gw.toPrecision(12)) ?? 0) + 1));
  const plates: PlateGroup[] = [];
  let pi = 0;
  const pAllow = cr.fPlate * mat.sigmaY_MPa;
  for (const [key, count] of gapMap) {
    pi++;
    const width = Number(key);
    const name = `Plate panel ${width.toFixed(0)} × ${L.toFixed(0)} mm`;
    const res = platePanel(L, width, plate.t_mm, p, E, plate.edgeCondition, `p${pi}`);
    plates.push({ name, width_mm: width, count, result: res });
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

  // ---- Global audits ----------------------------------------------------------------
  const equipTotal = inputs.memberLoads.reduce(
    (acc, ld) => acc + (ld.kind === 'point' ? ld.P_N * ld.factor : ld.w_N_per_mm * ld.factor * (ld.x2_mm - ld.x1_mm)),
    0,
  );
  const applied = p * B * L + equipTotal;
  let delivered = p * (strips[0] + strips[1]) * L;
  for (const m of members) delivered += (m.sol.RA + m.sol.RB) * m.stiffeners.length;
  const aud01 = applied > 0 ? Math.abs(applied - delivered) / applied : Math.abs(delivered);
  audits.unshift({ id: 'AUD-01', title: 'Global: applied load = Σ stiffener reactions + boundary strips', residual: aud01, tolerance: AUDIT_TOL, pass: aud01 <= AUDIT_TOL });
  const widthSum = trib.reduce((a, b) => a + b, 0) + strips[0] + strips[1];
  const aud04 = Math.abs(widthSum - B) / B;
  audits.splice(1, 0, { id: 'AUD-04', title: 'Tributary breadths + boundary strips = panel width', residual: aud04, tolerance: AUDIT_TOL, pass: aud04 <= AUDIT_TOL });
  const finite = checks.every((c) => Number.isFinite(c.U) && Number.isFinite(c.demand));
  audits.push({ id: 'AUD-08', title: 'All results finite (no NaN or infinity)', residual: finite ? 0 : 1, tolerance: 0, pass: finite });
  if (opts.faultInject) {
    for (const a of audits) if (a.id === opts.faultInject) {
      a.residual = 1;
      a.pass = false;
    }
  }

  // ---- Mass ---------------------------------------------------------------------------
  const plateKg = mat.rho_kg_m3 * plate.t_mm * B * L * 1e-9;
  const stiffKg = members.reduce((acc, m) => acc + m.section.A_stiffener * L * 1e-9 * mat.rho_kg_m3 * m.stiffeners.length, 0);
  const mass = { plate_kg: plateKg, stiffeners_kg: stiffKg, total_kg: plateKg + stiffKg, perArea_kg_m2: (plateKg + stiffKg) / (B * L * 1e-6) };

  // ---- Sensitivity: b_e = s/2 (Clarkson) for member checks -------------------------------
  let sensitivity: CalcResult['sensitivity'] = null;
  if (members.length > 0) {
    let gov: CheckResult | null = null;
    for (const m of members) {
      const sec2 = computeSection(st.section, m.tributary_mm / 2, plate.t_mm, mat.rho_kg_m3);
      const sol2 = solveBeam(L, E * sec2.I, st.endCondition, m.loads);
      for (const c of memberChecks(m.name, sec2, sol2).list) if (!gov || c.U > gov.U) gov = c;
    }
    sensitivity = { title: 'Member checks repeated with b_e = s/2 (Clarkson, Faulkner PDF p. 14)', governing: gov };
  }

  // ---- Status (02 §F; D-A) -------------------------------------------------------------
  const governing = checks.reduce<CheckResult | null>((g, c) => (!g || c.U > g.U ? c : g), null);
  const auditsOk = audits.every((a) => a.pass);
  const outside = warnings.some((w) => w.kind === 'applicability');
  let status: Status;
  if (!auditsOk) status = 'CALCULATION INVALID';
  else status = governing && governing.U > 1 ? 'FAIL' : 'PASS';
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
    tributaries_mm: trib,
    edgeStrips_mm: strips,
    members,
    plates,
    checks,
    governing: auditsOk ? governing : null,
    audits,
    warnings,
    mass,
    sensitivity: auditsOk ? sensitivity : null,
    groups: rb.groups,
  };
}
