// Input validation (02 §G, seed case B14). Any error → status INPUT ERROR; no numbers produced.
// Scalar inputs are checked first; loads are then checked against the plan layout (geometry.ts),
// because a member's span depends on the boundary (EQ-30 chords on a circle).

import type { ProjectInputs, SectionInput } from './types';
import { buildLayout, stiffenerPositions, transversePositions, GeometryError, MIN_SEGMENT_MM, type Layout } from './geometry';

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
    const before = e.length;
    if (opts.gt !== undefined && !(v > opts.gt)) e.push({ field, message: `must be greater than ${opts.gt}` });
    if (opts.min !== undefined && !(v >= opts.min)) e.push({ field, message: `must be at least ${opts.min}` });
    if (opts.lt !== undefined && !(v < opts.lt)) e.push({ field, message: `must be less than ${opts.lt}` });
    if (opts.max !== undefined && !(v <= opts.max)) e.push({ field, message: `must be at most ${opts.max}` });
    return e.length === before;
  };
  const section = (prefix: string, sec: SectionInput) => {
    if (sec.type === 'T') {
      num(`${prefix}.hw_mm`, sec.hw_mm, { gt: 0 });
      num(`${prefix}.tw_mm`, sec.tw_mm, { gt: 0 });
      num(`${prefix}.bf_mm`, sec.bf_mm, { gt: 0 });
      num(`${prefix}.tf_mm`, sec.tf_mm, { gt: 0 });
    } else if (sec.type === 'flat') {
      num(`${prefix}.h_mm`, sec.h_mm, { gt: 0 });
      num(`${prefix}.t_mm`, sec.t_mm, { gt: 0 });
    } else e.push({ field: `${prefix}.type`, message: 'must be T or flat' });
  };

  // ---- Boundary (template ↔ shape) ----
  const bd = inp.boundary;
  let geomOk = true;
  if (inp.panelPlane !== 'bulkhead' && inp.panelPlane !== 'deck') e.push({ field: 'panelPlane', message: 'must be bulkhead or deck' });
  else if (inp.structureType === 'majorBulkhead' && inp.panelPlane !== 'bulkhead')
    e.push({ field: 'panelPlane', message: 'a major bulkhead is a bulkhead (vertical stiffeners)' });
  if (inp.structureType === 'minorBulkhead') {
    if (bd.shape !== 'rectangle') e.push({ field: 'boundary.shape', message: 'a minor bulkhead has a rectangular boundary' });
  } else if (inp.structureType === 'majorBulkhead') {
    if (bd.shape !== 'circle') e.push({ field: 'boundary.shape', message: 'a major bulkhead has a circular boundary' });
  } else e.push({ field: 'structureType', message: 'must be minorBulkhead or majorBulkhead' });
  if (bd.shape === 'rectangle') {
    geomOk = num('boundary.width_mm', bd.width_mm, { gt: 0 }) && geomOk;
    geomOk = num('boundary.span_mm', bd.span_mm, { gt: 0 }) && geomOk;
  } else if (bd.shape === 'circle') {
    geomOk = num('boundary.radius_mm', bd.radius_mm, { gt: 0 }) && geomOk;
    if (typeof bd.stiffenerOnCentreline !== 'boolean') {
      e.push({ field: 'boundary.stiffenerOnCentreline', message: 'must be true or false' });
      geomOk = false;
    }
  } else {
    e.push({ field: 'boundary.shape', message: 'must be rectangle or circle' });
    geomOk = false;
  }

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

  // ---- Stiffeners ----
  const st = inp.stiffeners;
  if (num('stiffeners.spacing_mm', st.spacing_mm, { gt: 0 })) {
    if (geomOk && bd.shape === 'rectangle' && !(st.spacing_mm < bd.width_mm)) {
      e.push({ field: 'stiffeners.spacing_mm', message: 'must be less than the panel width (at least one stiffener)' });
      geomOk = false;
    }
    if (geomOk && bd.shape === 'circle' && !bd.stiffenerOnCentreline && !(st.spacing_mm / 2 < bd.radius_mm)) {
      e.push({ field: 'stiffeners.spacing_mm', message: 'half the spacing must be less than the radius (at least one stiffener)' });
      geomOk = false;
    }
    // Sliver edge bay (P-25): a spacing that almost divides the width leaves a very narrow plate bay
    // at the far edge (e.g. 3048 / 609.16 → five stiffeners and a 2.2 mm bay). Blocking, not snapped.
    // Rectangle only: near a circular boundary a short outer chord is expected and is covered by EQ-W6.
    if (geomOk && bd.shape === 'rectangle') {
      const xs = stiffenerPositions(inp);
      const gap = bd.width_mm - Math.max(...xs);
      if (gap < SLIVER_FRACTION * st.spacing_mm) {
        const hint = ` Equal bays need a spacing of ${round(bd.width_mm / Math.max(1, Math.round(bd.width_mm / st.spacing_mm)))} mm.`;
        e.push({
          field: 'stiffeners.spacing_mm',
          message: `leaves an edge bay of only ${round(gap)} mm (${((gap / st.spacing_mm) * 100).toFixed(1)}% of the spacing) between the outer stiffener and the boundary.${hint} Check the spacing.`,
        });
        geomOk = false;
      }
    }
  } else geomOk = false;
  if (st.endCondition !== 'SS' && st.endCondition !== 'FF')
    e.push({ field: 'stiffeners.endCondition', message: 'must be SS or FF' });
  section('section', st.section);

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

  // ---- Girders (schema v2) ----
  const g = inp.girders;
  if (g) {
    if (!Array.isArray(g.positions_mm) || g.positions_mm.length === 0) {
      e.push({ field: 'girders.positions_mm', message: 'give at least one girder position, or remove the girders' });
      geomOk = false;
    }
    g.positions_mm.forEach((y, i) => {
      const f = `girders.positions_mm[${i + 1}]`;
      if (!num(f, y)) geomOk = false;
      else if (bd.shape === 'rectangle' && Number.isFinite(bd.span_mm) && !(y > 0 && y < bd.span_mm)) {
        e.push({ field: f, message: 'girder must lie strictly between the stiffener ends' });
        geomOk = false;
      } else if (bd.shape === 'circle' && Number.isFinite(bd.radius_mm) && !(Math.abs(y) < bd.radius_mm)) {
        e.push({ field: f, message: 'girder offset from the centre must be less than the radius (|y| < R): the line does not cross the circle' });
        geomOk = false;
      }
    });
    const scale = bd.shape === 'rectangle' ? bd.span_mm : 2 * (bd.shape === 'circle' ? bd.radius_mm : 0);
    const sorted = [...g.positions_mm].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++)
      if (!(sorted[i]! - sorted[i - 1]! > 1e-6 * scale)) {
        e.push({ field: 'girders.positions_mm', message: 'girder positions must be distinct' });
        geomOk = false;
      }
    if (g.endCondition !== 'SS' && g.endCondition !== 'FF') e.push({ field: 'girders.endCondition', message: 'must be SS or FF' });
    if (g.stiffenerConnection !== 'continuous' && g.stiffenerConnection !== 'hinged')
      e.push({ field: 'girders.stiffenerConnection', message: 'must be continuous or hinged' });
    section('girders.section', g.section);
    if (!['full', 'user', 'faulkner'].includes(g.effectiveBreadth.method))
      e.push({ field: 'girders.effectiveBreadth.method', message: 'must be full, user or faulkner' });
    if (g.effectiveBreadth.method === 'user') num('girders.effectiveBreadth.user_mm', g.effectiveBreadth.user_mm, { gt: 0 });
  }

  // ---- Vertical primary girders (Stage 4, schema v6) ----
  const vg = inp.vgirders;
  if (vg) {
    if (!Array.isArray(vg.positions_mm) || vg.positions_mm.length === 0) {
      e.push({ field: 'vgirders.positions_mm', message: 'give at least one position, or remove the vertical girders' });
      geomOk = false;
    }
    const xsS = geomOk && Number.isFinite(st.spacing_mm) && st.spacing_mm > 0 ? stiffenerPositions(inp) : [];
    vg.positions_mm.forEach((x, i) => {
      const f = `vgirders.positions_mm[${i + 1}]`;
      if (!num(f, x)) geomOk = false;
      else if (bd.shape === 'rectangle' && Number.isFinite(bd.width_mm) && !(x > 0 && x < bd.width_mm)) {
        e.push({ field: f, message: 'must lie strictly inside the panel width' });
        geomOk = false;
      } else if (bd.shape === 'circle' && Number.isFinite(bd.radius_mm) && !(Math.abs(x) < bd.radius_mm)) {
        e.push({ field: f, message: 'offset from the centre must be less than the radius (|x| < R)' });
        geomOk = false;
      } else {
        // Either on a stiffener line (it replaces that stiffener, EQ-W20) or clear of it (P-25 spirit).
        const d = Math.min(Infinity, ...xsS.map((xx) => Math.abs(xx - x)));
        if (d >= MIN_SEGMENT_MM && d < SLIVER_FRACTION * st.spacing_mm) {
          const near = xsS.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
          e.push({ field: f, message: `is only ${round(d)} mm from the stiffener at x = ${round(near)} mm, leaving a very narrow plate bay. Put it on that stiffener line (x = ${round(near)}; it then replaces the stiffener) or move it clear.` });
          geomOk = false;
        }
      }
    });
    const sorted = [...vg.positions_mm].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++)
      if (!(sorted[i]! - sorted[i - 1]! >= MIN_SEGMENT_MM)) {
        e.push({ field: 'vgirders.positions_mm', message: 'vertical girder positions must be distinct' });
        geomOk = false;
      }
    if (vg.endCondition !== 'SS' && vg.endCondition !== 'FF') e.push({ field: 'vgirders.endCondition', message: 'must be SS or FF' });
    section('vgirders.section', vg.section);
    if (!['full', 'user', 'faulkner'].includes(vg.effectiveBreadth.method))
      e.push({ field: 'vgirders.effectiveBreadth.method', message: 'must be full, user or faulkner' });
    if (vg.effectiveBreadth.method === 'user') num('vgirders.effectiveBreadth.user_mm', vg.effectiveBreadth.user_mm, { gt: 0 });
  }

  // ---- Transverse stiffeners (schema v4) ----
  const tr = inp.transverses;
  if (tr) {
    if (!num('transverses.spacing_mm', tr.spacing_mm, { gt: 0 })) geomOk = false;
    if (tr.endCondition !== 'SS' && tr.endCondition !== 'FF') e.push({ field: 'transverses.endCondition', message: 'must be SS or FF' });
    if (tr.connection !== 'continuous' && tr.connection !== 'intercostal')
      e.push({ field: 'transverses.connection', message: 'must be continuous or intercostal' });
    section('transverses.section', tr.section);
    if (!['full', 'user', 'faulkner'].includes(tr.effectiveBreadth.method))
      e.push({ field: 'transverses.effectiveBreadth.method', message: 'must be full, user or faulkner' });
    if (tr.effectiveBreadth.method === 'user') num('transverses.effectiveBreadth.user_mm', tr.effectiveBreadth.user_mm, { gt: 0 });
    if (geomOk && transversePositions(inp).length === 0) {
      e.push({ field: 'transverses.spacing_mm', message: 'no transverse fits: the spacing is not less than any bay between girders/boundary. Reduce it or remove the transverses' });
      geomOk = false;
    }
  }
  if (inp.plateSpansTo !== 'stiffeners' && inp.plateSpansTo !== 'transverses' && inp.plateSpansTo !== 'auto')
    e.push({ field: 'plateSpansTo', message: 'must be stiffeners, transverses or auto' });
  else if (inp.plateSpansTo === 'transverses' && !tr)
    e.push({ field: 'plateSpansTo', message: 'the plating can only span to transverse stiffeners if there are some' });

  if (inp.loadPathOrder !== 'stiffness' && inp.loadPathOrder !== 'declared')
    e.push({ field: 'loadPathOrder', message: 'must be stiffness or declared' });

  // ---- Layout, then loads against member spans ----
  let layout: Layout | null = null;
  if (geomOk) {
    try {
      layout = buildLayout(inp);
    } catch (err) {
      if (!(err instanceof GeometryError)) throw err;
      e.push({ field: 'geometry', message: err.message });
    }
  }
  const nStiff = layout ? layout.stiffeners.length : stiffenerPositions(inp).length;
  const nG = g ? g.positions_mm.length : 0;
  type OnMember =
    | { kind: 'point'; P_N: number; x_mm: number }
    | { kind: 'patch'; w_N_per_mm: number; x1_mm: number; x2_mm: number };
  const onMember = (f: string, ld: OnMember, span: number | null, what: string) => {
    if (ld.kind === 'point') {
      const l = ld;
      num(`${f}.P_N`, l.P_N, { min: 0 });
      if (num(`${f}.x_mm`, l.x_mm) && span !== null && !(l.x_mm >= 0 && l.x_mm <= span))
        e.push({ field: `${f}.x_mm`, message: `point-load position must lie within the ${what} span (0 to ${round(span)} mm from end A)` });
    } else if (ld.kind === 'patch') {
      const l = ld;
      num(`${f}.w_N_per_mm`, l.w_N_per_mm, { min: 0 });
      const ok1 = num(`${f}.x1_mm`, l.x1_mm);
      const ok2 = num(`${f}.x2_mm`, l.x2_mm);
      if (ok1 && ok2) {
        if (!(l.x2_mm > l.x1_mm)) e.push({ field: `${f}.x2_mm`, message: 'patch end x2 must be greater than x1' });
        if (span !== null && (l.x1_mm < 0 || l.x2_mm > span)) e.push({ field: f, message: `patch must lie within the ${what} span (0 to ${round(span)} mm from end A)` });
      }
    } else e.push({ field: `${f}.kind`, message: 'must be point or patch' });
  };

  inp.memberLoads.forEach((ld, i) => {
    const f = `memberLoads[${i + 1}]`;
    const okK = Number.isInteger(ld.stiffener) && ld.stiffener >= 1 && ld.stiffener <= nStiff;
    if (!okK) e.push({ field: `${f}.stiffener`, message: `must be a stiffener number from 1 to ${nStiff}` });
    num(`${f}.factor`, ld.factor, { gt: 0 });
    onMember(f, ld, okK && layout ? layout.stiffeners[ld.stiffener - 1]!.span : null, 'stiffener');
  });
  (inp.girderLoads ?? []).forEach((ld, i) => {
    const f = `girderLoads[${i + 1}]`;
    if (!g) {
      e.push({ field: f, message: 'girder loads need girders' });
      return;
    }
    const okG = Number.isInteger(ld.girder) && ld.girder >= 1 && ld.girder <= nG;
    if (!okG) e.push({ field: `${f}.girder`, message: `must be a girder number from 1 to ${nG}` });
    num(`${f}.factor`, ld.factor, { gt: 0 });
    onMember(f, ld, okG && layout ? layout.girders[ld.girder - 1]!.span : null, 'girder');
  });
  (inp.plateLoads ?? []).forEach((ld, i) => {
    const f = `plateLoads[${i + 1}]`;
    num(`${f}.P_N`, ld.P_N, { min: 0 });
    num(`${f}.factor`, ld.factor, { gt: 0 });
    const ok = [ld.x1_mm, ld.x2_mm, ld.y1_mm, ld.y2_mm].every((v, j) => num(`${f}.${['x1_mm', 'x2_mm', 'y1_mm', 'y2_mm'][j]}`, v));
    if (!ok || !layout) return;
    if (!(ld.x2_mm > ld.x1_mm) || !(ld.y2_mm > ld.y1_mm)) {
      e.push({ field: f, message: 'footprint must have x2 > x1 and y2 > y1' });
      return;
    }
    if (layout.shape === 'rectangle') {
      if (ld.x1_mm < layout.xMin || ld.x2_mm > layout.xMax || ld.y1_mm < layout.yMin || ld.y2_mm > layout.yMax)
        e.push({ field: f, message: 'footprint must lie within the panel' });
      return;
    }
    const R = layout.R!;
    const corners = [[ld.x1_mm, ld.y1_mm], [ld.x1_mm, ld.y2_mm], [ld.x2_mm, ld.y1_mm], [ld.x2_mm, ld.y2_mm]];
    if (corners.some(([x, y]) => Math.hypot(x!, y!) > R)) {
      e.push({ field: f, message: 'footprint must lie within the circular boundary (all corners inside the circle)' });
      return;
    }
    for (const m of layout.members) {
      if (!m.strip) continue;
      const [a1, a2, b1, b2] = m.dir === 'v' ? [ld.x1_mm, ld.x2_mm, ld.y1_mm, ld.y2_mm] : [ld.y1_mm, ld.y2_mm, ld.x1_mm, ld.x2_mm];
      if (Math.min(a2, m.strip.hi) > Math.max(a1, m.strip.lo) && (b1 < m.s0 || b2 > m.s1))
        e.push({ field: f, message: `footprint over the strip of ${m.name.toLowerCase()} extends beyond that member's ends (${round(m.s0)} to ${round(m.s1)} mm); it cannot be routed to it` });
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

/** Edge bays narrower than this fraction of the stiffener spacing are rejected (P-25). */
export const SLIVER_FRACTION = 0.1;

const round = (x: number) => Math.round(x * 10) / 10;
