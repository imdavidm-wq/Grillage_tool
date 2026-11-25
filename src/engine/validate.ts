// Input validation (02 §G, seed case B14). Any error → status INPUT ERROR; no numbers produced.

import type { ProjectInputs } from './types';

export interface InputError {
  field: string;
  message: string;
}

export function validateInputs(inp: ProjectInputs): InputError[] {
  const e: InputError[] = [];
  const num = (field: string, v: unknown, opts: { min?: number; max?: number; gt?: number; lt?: number } = {}) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      e.push({ field, message: 'must be a finite number (blank, NaN and infinity are not allowed)' });
      return false;
    }
    if (opts.gt !== undefined && !(v > opts.gt)) e.push({ field, message: `must be greater than ${opts.gt}` });
    if (opts.min !== undefined && !(v >= opts.min)) e.push({ field, message: `must be at least ${opts.min}` });
    if (opts.lt !== undefined && !(v < opts.lt)) e.push({ field, message: `must be less than ${opts.lt}` });
    if (opts.max !== undefined && !(v <= opts.max)) e.push({ field, message: `must be at most ${opts.max}` });
    return true;
  };

  num('panel.width_mm', inp.panel.width_mm, { gt: 0 });
  num('panel.span_mm', inp.panel.span_mm, { gt: 0 });
  num('plate.t_mm', inp.plate.t_mm, { gt: 0 });
  num('material.E_MPa', inp.material.E_MPa, { gt: 0 });
  num('material.nu', inp.material.nu, { gt: 0, lt: 0.5 });
  num('material.rho_kg_m3', inp.material.rho_kg_m3, { gt: 0 });
  num('material.sigmaY_MPa', inp.material.sigmaY_MPa, { gt: 0 });
  num('pressure.value', inp.pressure.value, { min: 0 });
  if (inp.pressure.unit !== 'MPa' && inp.pressure.unit !== 'kPa')
    e.push({ field: 'pressure.unit', message: 'must be MPa or kPa' });
  if (inp.pressure.side !== 'plate' && inp.pressure.side !== 'stiffener')
    e.push({ field: 'pressure.side', message: 'must be "plate" or "stiffener"' });
  if (inp.plate.edgeCondition !== 'clamped' && inp.plate.edgeCondition !== 'simplySupported')
    e.push({ field: 'plate.edgeCondition', message: 'must be clamped or simplySupported' });

  const st = inp.stiffeners;
  if (num('stiffeners.spacing_mm', st.spacing_mm, { gt: 0 }) && Number.isFinite(inp.panel.width_mm)) {
    if (!(st.spacing_mm < inp.panel.width_mm))
      e.push({ field: 'stiffeners.spacing_mm', message: 'must be less than the panel width (at least one stiffener)' });
  }
  if (st.endCondition !== 'SS' && st.endCondition !== 'FF')
    e.push({ field: 'stiffeners.endCondition', message: 'must be SS or FF' });
  const sec = st.section;
  if (sec.type === 'T') {
    num('section.hw_mm', sec.hw_mm, { gt: 0 });
    num('section.tw_mm', sec.tw_mm, { gt: 0 });
    num('section.bf_mm', sec.bf_mm, { gt: 0 });
    num('section.tf_mm', sec.tf_mm, { gt: 0 });
  } else if (sec.type === 'flat') {
    num('section.h_mm', sec.h_mm, { gt: 0 });
    num('section.t_mm', sec.t_mm, { gt: 0 });
  } else e.push({ field: 'section.type', message: 'must be T or flat' });

  const eb = st.effectiveBreadth;
  if (!['full', 'user', 'faulkner'].includes(eb.method))
    e.push({ field: 'effectiveBreadth.method', message: 'must be full, user or faulkner' });
  if (eb.method === 'user') {
    if (num('effectiveBreadth.user_mm', eb.user_mm, { gt: 0 }) && eb.user_mm! > st.spacing_mm)
      e.push({
        field: 'effectiveBreadth.user_mm',
        message: 'must not exceed the stiffener spacing (effective breadth greater than the available plate)',
      });
  }

  const nStiff = countStiffeners(inp.panel.width_mm, st.spacing_mm);
  inp.memberLoads.forEach((ld, i) => {
    const f = `memberLoads[${i + 1}]`;
    if (!Number.isInteger(ld.stiffener) || ld.stiffener < 1 || ld.stiffener > nStiff)
      e.push({ field: `${f}.stiffener`, message: `must be a stiffener number from 1 to ${nStiff}` });
    num(`${f}.factor`, ld.factor, { gt: 0 });
    if (ld.kind === 'point') {
      num(`${f}.P_N`, ld.P_N, { min: 0 });
      if (num(`${f}.x_mm`, ld.x_mm) && !(ld.x_mm >= 0 && ld.x_mm <= inp.panel.span_mm))
        e.push({ field: `${f}.x_mm`, message: 'point-load position must lie within the span' });
    } else if (ld.kind === 'patch') {
      num(`${f}.w_N_per_mm`, ld.w_N_per_mm, { min: 0 });
      const ok1 = num(`${f}.x1_mm`, ld.x1_mm);
      const ok2 = num(`${f}.x2_mm`, ld.x2_mm);
      if (ok1 && ok2) {
        if (!(ld.x2_mm > ld.x1_mm)) e.push({ field: `${f}.x2_mm`, message: 'patch end x2 must be greater than x1' });
        if (ld.x1_mm < 0 || ld.x2_mm > inp.panel.span_mm)
          e.push({ field: f, message: 'patch must lie within the span' });
      }
    } else e.push({ field: `${f}.kind`, message: 'must be point or patch' });
  });

  // ---- Girders (schema v2) ----
  const L = inp.panel.span_mm;
  const B = inp.panel.width_mm;
  const g = inp.girders;
  const nG = g ? g.positions_mm.length : 0;
  if (g) {
    if (!Array.isArray(g.positions_mm) || g.positions_mm.length === 0)
      e.push({ field: 'girders.positions_mm', message: 'give at least one girder position, or remove the girders' });
    g.positions_mm.forEach((y, i) => {
      if (num(`girders.positions_mm[${i + 1}]`, y) && !(y > 0 && y < L))
        e.push({ field: `girders.positions_mm[${i + 1}]`, message: 'girder must lie strictly between the stiffener ends' });
    });
    const sorted = [...g.positions_mm].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++)
      if (!(sorted[i]! - sorted[i - 1]! > 1e-6 * L)) e.push({ field: 'girders.positions_mm', message: 'girder positions must be distinct' });
    if (g.endCondition !== 'SS' && g.endCondition !== 'FF') e.push({ field: 'girders.endCondition', message: 'must be SS or FF' });
    if (g.stiffenerConnection !== 'continuous' && g.stiffenerConnection !== 'hinged')
      e.push({ field: 'girders.stiffenerConnection', message: 'must be continuous or hinged' });
    const gs = g.section;
    if (gs.type === 'T') {
      num('girders.section.hw_mm', gs.hw_mm, { gt: 0 });
      num('girders.section.tw_mm', gs.tw_mm, { gt: 0 });
      num('girders.section.bf_mm', gs.bf_mm, { gt: 0 });
      num('girders.section.tf_mm', gs.tf_mm, { gt: 0 });
    } else if (gs.type === 'flat') {
      num('girders.section.h_mm', gs.h_mm, { gt: 0 });
      num('girders.section.t_mm', gs.t_mm, { gt: 0 });
    } else e.push({ field: 'girders.section.type', message: 'must be T or flat' });
    if (!['full', 'user', 'faulkner'].includes(g.effectiveBreadth.method))
      e.push({ field: 'girders.effectiveBreadth.method', message: 'must be full, user or faulkner' });
    if (g.effectiveBreadth.method === 'user') num('girders.effectiveBreadth.user_mm', g.effectiveBreadth.user_mm, { gt: 0 });
  }
  (inp.girderLoads ?? []).forEach((ld, i) => {
    const f = `girderLoads[${i + 1}]`;
    if (!g) {
      e.push({ field: f, message: 'girder loads need girders' });
      return;
    }
    if (!Number.isInteger(ld.girder) || ld.girder < 1 || ld.girder > nG)
      e.push({ field: `${f}.girder`, message: `must be a girder number from 1 to ${nG}` });
    num(`${f}.factor`, ld.factor, { gt: 0 });
    if (ld.kind === 'point') {
      num(`${f}.P_N`, ld.P_N, { min: 0 });
      if (num(`${f}.x_mm`, ld.x_mm) && !(ld.x_mm >= 0 && ld.x_mm <= B)) e.push({ field: `${f}.x_mm`, message: 'position must lie within the girder span' });
    } else {
      num(`${f}.w_N_per_mm`, ld.w_N_per_mm, { min: 0 });
      if (num(`${f}.x1_mm`, ld.x1_mm) && num(`${f}.x2_mm`, ld.x2_mm)) {
        if (!(ld.x2_mm > ld.x1_mm)) e.push({ field: `${f}.x2_mm`, message: 'patch end x2 must be greater than x1' });
        if (ld.x1_mm < 0 || ld.x2_mm > B) e.push({ field: f, message: 'patch must lie within the girder span' });
      }
    }
  });
  (inp.plateLoads ?? []).forEach((ld, i) => {
    const f = `plateLoads[${i + 1}]`;
    num(`${f}.P_N`, ld.P_N, { min: 0 });
    num(`${f}.factor`, ld.factor, { gt: 0 });
    const ok = [ld.x1_mm, ld.x2_mm, ld.y1_mm, ld.y2_mm].every((v, j) => num(`${f}.${['x1_mm', 'x2_mm', 'y1_mm', 'y2_mm'][j]}`, v));
    if (ok) {
      if (!(ld.x2_mm > ld.x1_mm) || !(ld.y2_mm > ld.y1_mm)) e.push({ field: f, message: 'footprint must have x2 > x1 and y2 > y1' });
      if (ld.x1_mm < 0 || ld.x2_mm > B || ld.y1_mm < 0 || ld.y2_mm > L) e.push({ field: f, message: 'footprint must lie within the panel' });
    }
  });

  const c = inp.criteria;
  num('criteria.fBending', c.fBending, { gt: 0 });
  num('criteria.fShear', c.fShear, { gt: 0 });
  num('criteria.fPlate', c.fPlate, { gt: 0 });
  num('criteria.memberDeflectionRatio', c.memberDeflectionRatio, { gt: 0 });
  if (c.plateDeflectionRatio !== null) num('criteria.plateDeflectionRatio', c.plateDeflectionRatio, { gt: 0 });
  return e;
}

/** Stiffeners at x = s, 2s, … strictly inside the panel width. */
export function countStiffeners(width: number, s: number): number {
  if (!(width > 0) || !(s > 0)) return 0;
  const n = Math.ceil(width / s - 1e-9) - 1;
  return Math.max(n, 0);
}
