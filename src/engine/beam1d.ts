// Single-span Euler–Bernoulli beam, closed form (EQ-17, EQ-18, EQ-19).
// Boundary values R_A, M_A from Roark 7th ed. Table 8.1 cases 1d/1e (point, printed p. 190)
// and 2d/2e (uniform from a to the right end, printed p. 193); a patch x1–x2 is
// case 2(a = x1) − case 2(a = x2). Internal actions and deflection then follow from the
// Table 8.1 general expressions (printed p. 189) with singularity functions.
//
// Sign convention (CV-3): loads positive downward (toward the stiffener side for plate-side
// pressure); deflection v positive downward; sagging moment positive; reactions positive upward.
// EI v'' = −M.

import type { EndCondition } from './types';
import { tex, type Step } from './record';

export type BeamLoad =
  | { kind: 'point'; P: number; a: number; label: string }
  | { kind: 'udl'; w: number; x1: number; x2: number; label: string };

export interface Extreme {
  value: number;
  x: number;
}

export interface BeamSolution {
  L: number;
  EI: number;
  end: EndCondition;
  loads: BeamLoad[];
  RA: number;
  RB: number;
  MA: number;
  MB: number;
  thetaA: number;
  totalLoad: number;
  V: (x: number, side?: 'left' | 'right') => number;
  M: (x: number) => number;
  slope: (x: number) => number;
  v: (x: number) => number;
  Mmax: Extreme; // most positive (sagging)
  Mmin: Extreme; // most negative (hogging)
  Vabs: Extreme;
  vmax: Extreme; // largest |v|, signed value
  breakpoints: number[];
  /** Closure residuals for audits: equilibrium and end compatibility, made dimensionless. */
  residuals: { forceRel: number; momentEndRel: number; endDeflRel: number; endSlopeRel: number };
  perLoad: { label: string; RA: number; MA: number }[];
}

const pos = (x: number) => (x > 0 ? x : 0);

/** Roark 7th Table 8.1 case 1d (fixed–fixed) / 1e (SS–SS): point load W at a. */
export function pointCase(end: EndCondition, W: number, a: number, l: number): { RA: number; MA: number } {
  if (end === 'SS') return { RA: (W / l) * (l - a), MA: 0 };
  return { RA: (W / l ** 3) * (l - a) ** 2 * (l + 2 * a), MA: (-W * a / l ** 2) * (l - a) ** 2 };
}

/** Roark 7th Table 8.1 case 2d / 2e with w_a = w_l = w: uniform load from a to the right end. */
export function udlToEndCase(end: EndCondition, w: number, a: number, l: number): { RA: number; MA: number } {
  if (end === 'SS') return { RA: (w / (2 * l)) * (l - a) ** 2, MA: 0 };
  return {
    RA: (w / (2 * l ** 3)) * (l - a) ** 3 * (l + a),
    MA: (-w / (12 * l ** 2)) * (l - a) ** 3 * (l + 3 * a),
  };
}

export function solveBeam(L: number, EI: number, end: EndCondition, loads: BeamLoad[]): BeamSolution {
  let RA = 0;
  let MA = 0;
  const perLoad: { label: string; RA: number; MA: number }[] = [];
  for (const ld of loads) {
    let r: { RA: number; MA: number };
    if (ld.kind === 'point') r = pointCase(end, ld.P, ld.a, L);
    else {
      const c1 = udlToEndCase(end, ld.w, ld.x1, L);
      const c2 = udlToEndCase(end, ld.w, ld.x2, L);
      r = { RA: c1.RA - c2.RA, MA: c1.MA - c2.MA };
    }
    RA += r.RA;
    MA += r.MA;
    perLoad.push({ label: ld.label, ...r });
  }

  const totalLoad = loads.reduce((s, ld) => s + (ld.kind === 'point' ? ld.P : ld.w * (ld.x2 - ld.x1)), 0);

  const shear = (x: number, side: 'left' | 'right' = 'right'): number => {
    let V = RA;
    for (const ld of loads) {
      if (ld.kind === 'point') {
        if (side === 'right' ? x >= ld.a : x > ld.a) V -= ld.P;
      } else V -= ld.w * (pos(x - ld.x1) - pos(x - ld.x2));
    }
    return V;
  };
  const moment = (x: number): number => {
    let M = MA + RA * x;
    for (const ld of loads) {
      if (ld.kind === 'point') M -= ld.P * pos(x - ld.a);
      else M -= (ld.w * (pos(x - ld.x1) ** 2 - pos(x - ld.x2) ** 2)) / 2;
    }
    return M;
  };
  // ∫∫M (without θ_A term) and ∫M, with v(0) = 0
  const intM = (x: number): number => {
    let s = MA * x + (RA * x * x) / 2;
    for (const ld of loads) {
      if (ld.kind === 'point') s -= (ld.P * pos(x - ld.a) ** 2) / 2;
      else s -= (ld.w * (pos(x - ld.x1) ** 3 - pos(x - ld.x2) ** 3)) / 6;
    }
    return s;
  };
  const intintM = (x: number): number => {
    let s = (MA * x * x) / 2 + (RA * x ** 3) / 6;
    for (const ld of loads) {
      if (ld.kind === 'point') s -= (ld.P * pos(x - ld.a) ** 3) / 6;
      else s -= (ld.w * (pos(x - ld.x1) ** 4 - pos(x - ld.x2) ** 4)) / 24;
    }
    return s;
  };
  // θ_A: zero for fixed end; for SS from v(L) = 0.
  const thetaA = end === 'FF' ? 0 : intintM(L) / (EI * L);
  const slope = (x: number) => thetaA - intM(x) / EI;
  const v = (x: number) => thetaA * x - intintM(x) / EI;

  const RB = totalLoad - RA;
  const MB = moment(L);

  // Breakpoints
  const bp = new Set<number>([0, L]);
  for (const ld of loads) {
    if (ld.kind === 'point') bp.add(ld.a);
    else {
      bp.add(ld.x1);
      bp.add(ld.x2);
    }
  }
  const breakpoints = [...bp].filter((x) => x >= 0 && x <= L).sort((a, b) => a - b);

  // Moment extremes: breakpoints + zero-shear points (V linear within each segment). EQ-N1.
  const mCand: number[] = [...breakpoints];
  for (let i = 0; i + 1 < breakpoints.length; i++) {
    const p = breakpoints[i]!;
    const q = breakpoints[i + 1]!;
    const Vp = shear(p, 'right');
    const Vq = shear(q, 'left');
    if (Vp !== Vq && Vp * Vq < 0) mCand.push(p + (Vp / (Vp - Vq)) * (q - p));
  }
  let Mmax: Extreme = { value: -Infinity, x: 0 };
  let Mmin: Extreme = { value: Infinity, x: 0 };
  for (const x of mCand) {
    const m = moment(x);
    if (m > Mmax.value) Mmax = { value: m, x };
    if (m < Mmin.value) Mmin = { value: m, x };
  }
  let Vabs: Extreme = { value: 0, x: 0 };
  for (const x of breakpoints) {
    for (const side of ['left', 'right'] as const) {
      const val = shear(x, side);
      if (Math.abs(val) > Math.abs(Vabs.value)) Vabs = { value: val, x };
    }
  }
  // Deflection extremes: v' piecewise cubic; sign changes located by sampling, refined by bisection.
  let vmax: Extreme = { value: 0, x: 0 };
  const consider = (x: number) => {
    const val = v(x);
    if (Math.abs(val) > Math.abs(vmax.value)) vmax = { value: val, x };
  };
  breakpoints.forEach(consider);
  for (let i = 0; i + 1 < breakpoints.length; i++) {
    const p = breakpoints[i]!;
    const q = breakpoints[i + 1]!;
    const n = 64;
    let x0 = p;
    let s0 = slope(p);
    for (let k = 1; k <= n; k++) {
      const x1 = p + ((q - p) * k) / n;
      const s1 = slope(x1);
      if (s0 === 0) consider(x0);
      else if (s0 * s1 < 0) consider(bisect(slope, x0, x1));
      x0 = x1;
      s0 = s1;
    }
  }

  // Closure residuals (AUD-03): force balance, moment closure at B, end compatibility.
  const loadScale = Math.max(Math.abs(totalLoad), 1e-30);
  const momentScale = Math.max(loadScale * L, 1e-30);
  const deflScale = Math.max((loadScale * L ** 3) / EI, 1e-300);
  const forceRel = Math.abs(RA + RB - totalLoad) / loadScale;
  const momentEndRel = end === 'SS' ? Math.abs(MB) / momentScale : 0;
  const endDeflRel = Math.abs(v(L)) / deflScale;
  const endSlopeRel = end === 'FF' ? Math.abs(slope(L)) / (deflScale / L) : 0;

  return {
    L,
    EI,
    end,
    loads,
    RA,
    RB,
    MA,
    MB,
    thetaA,
    totalLoad,
    V: shear,
    M: moment,
    slope,
    v,
    Mmax,
    Mmin,
    Vabs,
    vmax,
    breakpoints,
    residuals: { forceRel, momentEndRel, endDeflRel, endSlopeRel },
    perLoad,
  };
}

function bisect(f: (x: number) => number, a: number, b: number): number {
  let fa = f(a);
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fa * fm <= 0) b = m;
    else {
      a = m;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

/** Report steps for the boundary values (Mathcad-style), one block per load. */
export function beamSteps(sol: BeamSolution, prefix: string): Step[] {
  const { L, end } = sol;
  const l = tex(L);
  const steps: Step[] = [];
  const caseSrc = (kind: 'point' | 'udl') =>
    `Roark 7th ed., Table 8.1 case ${kind === 'point' ? '1' : '2'}${end === 'SS' ? 'e' : 'd'}, printed p. ${kind === 'point' ? 190 : 193}`;
  sol.loads.forEach((ld, i) => {
    const pl = sol.perLoad[i]!;
    if (ld.kind === 'point') {
      const W = tex(ld.P);
      const a = tex(ld.a);
      steps.push({
        id: `${prefix}.L${i}.RA`,
        title: `${ld.label}: reaction at end A`,
        category: 'REF',
        ref: 'EQ-17',
        source: caseSrc('point'),
        symbolic: end === 'SS' ? 'R_A = \\frac{W}{l}(l - a)' : 'R_A = \\frac{W}{l^3}(l - a)^2 (l + 2a)',
        substituted:
          end === 'SS'
            ? `R_A = \\frac{${W}}{${l}}(${l} - ${a})`
            : `R_A = \\frac{${W}}{${l}^3}(${l} - ${a})^2 (${l} + 2\\cdot${a})`,
        result: { value: pl.RA, unit: 'N' },
      });
      if (end === 'FF')
        steps.push({
          id: `${prefix}.L${i}.MA`,
          title: `${ld.label}: fixed-end moment at A`,
          category: 'REF',
          ref: 'EQ-17',
          source: caseSrc('point'),
          symbolic: 'M_A = -\\frac{W a}{l^2}(l - a)^2',
          substituted: `M_A = -\\frac{${W}\\cdot${a}}{${l}^2}(${l} - ${a})^2`,
          result: { value: pl.MA, unit: 'N mm' },
        });
    } else {
      const w = tex(ld.w);
      const full = ld.x1 === 0 && ld.x2 === L;
      const sym1 = (a: string) =>
        end === 'SS' ? `\\frac{w}{2l}(l - ${a})^2` : `\\frac{w}{2l^3}(l - ${a})^3 (l + ${a})`;
      const sub1 = (a: string) =>
        end === 'SS'
          ? `\\frac{${w}}{2\\cdot${l}}(${l} - ${a})^2`
          : `\\frac{${w}}{2\\cdot${l}^3}(${l} - ${a})^3 (${l} + ${a})`;
      const symM = (a: string) => `\\frac{w}{12 l^2}(l - ${a})^3 (l + 3${a})`;
      const subM = (a: string) => `\\frac{${w}}{12\\cdot${l}^2}(${l} - ${a})^3 (${l} + 3\\cdot${a})`;
      steps.push({
        id: `${prefix}.L${i}.RA`,
        title: full ? `${ld.label}: reaction at end A` : `${ld.label}: reaction at end A (patch = case(a = x_1) − case(a = x_2))`,
        category: full ? 'REF' : 'DER',
        ref: full ? 'EQ-18' : 'EQ-19',
        source: caseSrc('udl'),
        symbolic: full ? `R_A = ${sym1('0')}` : `R_A = ${sym1('x_1')} - ${sym1('x_2')}`,
        substituted: full ? `R_A = ${sub1('0')}` : `R_A = ${sub1(tex(ld.x1))} - ${sub1(tex(ld.x2))}`,
        result: { value: pl.RA, unit: 'N' },
      });
      if (end === 'FF')
        steps.push({
          id: `${prefix}.L${i}.MA`,
          title: `${ld.label}: fixed-end moment at A`,
          category: full ? 'REF' : 'DER',
          ref: full ? 'EQ-18' : 'EQ-19',
          source: caseSrc('udl'),
          symbolic: full ? `M_A = -${symM('0')}` : `M_A = -${symM('x_1')} + ${symM('x_2')}`,
          substituted: full ? `M_A = -${subM('0')}` : `M_A = -${subM(tex(ld.x1))} + ${subM(tex(ld.x2))}`,
          result: { value: pl.MA, unit: 'N mm' },
        });
    }
  });
  steps.push({
    id: `${prefix}.RA`,
    title: 'Total reaction at A (superposition)',
    category: 'DER',
    ref: 'EQ-19',
    symbolic: 'R_A = \\sum R_{A,i}',
    substituted: 'R_A = ' + sol.perLoad.map((p) => tex(p.RA)).join(' + '),
    result: { value: sol.RA, unit: 'N' },
  });
  steps.push({
    id: `${prefix}.RB`,
    title: 'Reaction at B (vertical equilibrium)',
    category: 'REF',
    ref: 'EQ-25',
    symbolic: 'R_B = \\sum P - R_A',
    substituted: `R_B = ${tex(sol.totalLoad)} - ${tex(sol.RA)}`,
    result: { value: sol.RB, unit: 'N' },
  });
  if (end === 'FF') {
    steps.push({
      id: `${prefix}.MA`,
      title: 'Total fixed-end moment at A',
      category: 'DER',
      ref: 'EQ-19',
      symbolic: 'M_A = \\sum M_{A,i}',
      substituted: 'M_A = ' + sol.perLoad.map((p) => tex(p.MA)).join(' + '),
      result: { value: sol.MA, unit: 'N mm' },
    });
    steps.push({
      id: `${prefix}.MB`,
      title: 'Fixed-end moment at B (moment equilibrium, general expression at x = l)',
      category: 'REF',
      ref: 'EQ-17/18',
      source: 'Roark 7th ed., Table 8.1 general expressions, printed p. 189',
      symbolic: 'M_B = M_A + R_A l - \\sum W_i (l - a_i) - \\sum \\frac{w_j}{2}\\left[(l - x_{1j})^2 - (l - x_{2j})^2\\right]',
      result: { value: sol.MB, unit: 'N mm' },
    });
  }
  steps.push({
    id: `${prefix}.Mmax`,
    title: 'Maximum sagging moment (evaluated at load points, patch ends and zero-shear points)',
    category: 'NUM',
    ref: 'EQ-N1',
    symbolic: 'M(x) = M_A + R_A x - \\sum W_i \\langle x - a_i \\rangle - \\sum \\frac{w_j}{2}\\left(\\langle x - x_{1j}\\rangle^2 - \\langle x - x_{2j}\\rangle^2\\right)',
    substituted: `M(${tex(sol.Mmax.x)}) = ${tex(sol.Mmax.value)}`,
    result: { value: sol.Mmax.value, unit: 'N mm' },
  });
  if (end === 'FF')
    steps.push({
      id: `${prefix}.Mmin`,
      title: 'Maximum hogging moment',
      category: 'NUM',
      ref: 'EQ-N1',
      substituted: `M(${tex(sol.Mmin.x)}) = ${tex(sol.Mmin.value)}`,
      result: { value: sol.Mmin.value, unit: 'N mm' },
    });
  steps.push({
    id: `${prefix}.V`,
    title: 'Maximum shear force',
    category: 'NUM',
    ref: 'EQ-N1',
    symbolic: 'V(x) = R_A - \\sum W_i \\langle x - a_i \\rangle^0 - \\sum w_j \\left(\\langle x - x_{1j}\\rangle - \\langle x - x_{2j}\\rangle\\right)',
    substituted: `|V(${tex(sol.Vabs.x)})| = ${tex(Math.abs(sol.Vabs.value))}`,
    result: { value: Math.abs(sol.Vabs.value), unit: 'N' },
  });
  steps.push({
    id: `${prefix}.v`,
    title: 'Maximum deflection',
    category: 'REF',
    ref: 'EQ-17/18',
    source: 'Roark 7th ed., Table 8.1 general expressions, printed p. 189 (located where the slope is zero, EQ-N1)',
    symbolic:
      'EI\\,v(x) = EI\\,\\theta_A x - \\left[\\frac{M_A x^2}{2} + \\frac{R_A x^3}{6} - \\sum \\frac{W_i}{6}\\langle x - a_i\\rangle^3 - \\sum \\frac{w_j}{24}\\left(\\langle x - x_{1j}\\rangle^4 - \\langle x - x_{2j}\\rangle^4\\right)\\right]',
    substituted: `v(${tex(sol.vmax.x)}) = ${tex(sol.vmax.value)}`,
    result: { value: sol.vmax.value, unit: 'mm' },
  });
  return steps;
}
