// Member and plating stresses for post-processing (feedback round 2). PLOT ONLY: nothing here is
// used by any check or by the verdict (decided by the user 2026-12-02). Beam-and-plate idealisation,
// not finite-element stresses.
//
// Members (beam theory on the composite section, EQ-01..03):
//   σ(y) = s·M·(y − ȳ)/I, y from the plate outer face, s = +1 for pressure on the plate side
//   (fibreStresses convention: sagging M puts the plate fibre in compression), and
//   τ(y) = V·Q(y)/(I·t_w) (shear flow, Derived), Q = first moment about the NA of the part beyond y.
//   von Mises σ_vm = √(σ² + 3τ²) (plane stress with one normal component; Derived).
//   Points: flange tip (τ = 0), web–flange junction, web–plate junction, plate outer face (τ = 0).
//   τ here is the peak shear-flow value at the junction, not the average V/A_v of the check (EQ-41).
// Plating (one value per bay between member lines; Engineering idealisation):
//   local plate bending across the short side σ_s from Roark Table 11.4 (EQ-35/36, as in the check),
//   along the long side ν·σ_s (exact at a clamped edge, where the long-direction curvature is zero;
//   cylindrical-bending approximation at the centre);
//   plus the primary bending stress of each bounding member at its plate fibre, in that member's
//   direction, taken as the largest |σ| along the bay;
//   both plate faces and both signs of each primary stress are tried and the largest von Mises kept
//   (upper-bound combination: local and primary peaks are assumed to coincide). τ = 0 (bay centre
//   and edge midpoints are symmetry points), so σ_x and σ_y are the principal stresses.

import type { CalcResult, MemberResult } from './run';
import type { MemberLine } from './geometry';
import type { SectionProps } from './section';
import { platePanel } from './plate';

export const vonMises2 = (s1: number, s2: number, t = 0) => Math.sqrt(s1 * s1 - s1 * s2 + s2 * s2 + 3 * t * t);

/** Principal stresses of a plane stress state (σx, σy, τxy). */
export function principal(sx: number, sy: number, txy: number): { s1: number; s2: number } {
  const c = (sx + sy) / 2;
  const r = Math.hypot((sx - sy) / 2, txy);
  return { s1: c + r, s2: c - r };
}

interface Geo {
  tp: number;
  /** Web from y = tp to yTop; flange from yTop to H (none for a flat bar). */
  yTop: number;
  tw: number;
  hasFlange: boolean;
}

function geometry(sec: SectionProps): Geo {
  const web = sec.components.find((c) => c.name === 'Web' || c.name === 'Flat bar')!;
  const tw = web.b;
  const yTop = web.y + web.t / 2;
  return { tp: sec.tp_mm, yTop, tw, hasFlange: sec.components.some((c) => c.name === 'Flange') };
}

/** First moment about the NA of the section area above y (towards the flange), |Q|. */
export function Qabove(sec: SectionProps, y: number): number {
  let q = 0;
  for (const c of sec.components) {
    const lo = c.y - c.t / 2;
    const hi = c.y + c.t / 2;
    const a = Math.max(lo, y);
    if (hi <= a) continue;
    q += c.b * (hi - a) * ((a + hi) / 2 - sec.ybar);
  }
  return Math.abs(q);
}

export interface MemberStressPoint {
  /** Bending stress at the flange tip, web–flange junction, web–plate junction, plate face (MPa). */
  sTip: number;
  sWebTop: number;
  sWebBottom: number;
  sPlate: number;
  /** Shear-flow τ at the junctions (MPa). */
  tWebTop: number;
  tWebBottom: number;
  /** von Mises at each point; vm = the largest. */
  vmTip: number;
  vmWebTop: number;
  vmWebBottom: number;
  vmPlate: number;
  vm: number;
}

export function memberStressAt(sec: SectionProps, M: number, V: number, sideSign: number): MemberStressPoint {
  const g = geometry(sec);
  const sAt = (y: number) => (sideSign * M * (y - sec.ybar)) / sec.I;
  const sTip = sAt(sec.H_mm);
  const sWebTop = sAt(g.yTop);
  const sWebBottom = sAt(g.tp);
  const sPlate = sAt(0);
  const tWebTop = g.hasFlange ? (Math.abs(V) * Qabove(sec, g.yTop)) / (sec.I * g.tw) : 0;
  const tWebBottom = (Math.abs(V) * Qabove(sec, g.tp)) / (sec.I * g.tw);
  const vm = (s: number, t: number) => Math.sqrt(s * s + 3 * t * t);
  const p = {
    sTip,
    sWebTop,
    sWebBottom,
    sPlate,
    tWebTop,
    tWebBottom,
    vmTip: Math.abs(sTip),
    vmWebTop: vm(sWebTop, tWebTop),
    vmWebBottom: vm(sWebBottom, tWebBottom),
    vmPlate: Math.abs(sPlate),
    vm: 0,
  };
  p.vm = Math.max(p.vmTip, p.vmWebTop, p.vmWebBottom, p.vmPlate);
  return p;
}

/** The solved result that describes a layout member (one-level runs group identical stiffeners). */
export function resultOf(r: CalcResult, m: MemberLine): MemberResult | null {
  return r.members.find((mm) => mm.name === m.name || (m.family === 'stiffener' && mm.family === 'stiffener' && mm.stiffeners.includes(m.k))) ?? null;
}

export interface MemberStressFn {
  at: (s: number) => MemberStressPoint;
  /** Largest von Mises along the member and where. */
  max: { vm: number; s: number };
}

export function memberStress(r: CalcResult, m: MemberLine, n = 200): MemberStressFn | null {
  const res = resultOf(r, m);
  if (!res) return null;
  const at = (s: number) => {
    const ss = Math.max(0, Math.min(res.sol.L, s));
    // Take the larger shear magnitude either side of a point load.
    const V = Math.max(Math.abs(res.sol.V(ss, 'left')), Math.abs(res.sol.V(ss, 'right')));
    return memberStressAt(res.section, res.sol.M(ss), V, r.sideSign);
  };
  let max = { vm: 0, s: 0 };
  const stations = [...Array.from({ length: n + 1 }, (_, i) => (res.sol.L * i) / n), ...res.sol.breakpoints];
  for (const s of stations) {
    const v = at(s).vm;
    if (v > max.vm) max = { vm: v, s };
  }
  return { at, max };
}

export interface BayStress {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Local plate bending across the short side (MPa), and the primary stresses in x and y. */
  local: number;
  primaryX: number;
  primaryY: number;
  /** Principal stresses of the governing combination and its von Mises (MPa). */
  s1: number;
  s2: number;
  vm: number;
}

/** Plating stress per bay between member lines (see the header). */
export function plateStresses(r: CalcResult): BayStress[] {
  const lay = r.layout;
  if (!lay || !r.members.length) return [];
  const inp = r.inputs;
  const nu = inp.material.nu;
  const V = lay.members.filter((m) => m.dir === 'v').sort((a, b) => a.pos - b.pos);
  const H = lay.members.filter((m) => m.dir === 'h').sort((a, b) => a.pos - b.pos);
  const xs = [lay.xMin, ...V.map((m) => m.pos), lay.xMax];
  const ys = [lay.yMin, ...H.map((m) => m.pos), lay.yMax];
  const plateFibre = new Map<number, (s: number) => number>();
  for (const m of lay.members) {
    const res = resultOf(r, m);
    if (res) plateFibre.set(m.id, (s) => Math.abs((-r.sideSign * res.sol.M(Math.max(0, Math.min(res.sol.L, s))) * res.section.ybar) / res.section.I));
  }
  /** Largest |σ_plate| of member m over the plan coordinate range [a, b] along it. */
  const primary = (m: MemberLine | undefined, a: number, b: number) => {
    const f = m && plateFibre.get(m.id);
    if (!m || !f) return 0;
    const lo = Math.max(a, m.s0);
    const hi = Math.min(b, m.s1);
    if (!(hi > lo)) return 0;
    let mx = 0;
    for (let i = 0; i <= 12; i++) mx = Math.max(mx, f(lo + ((hi - lo) * i) / 12 - m.s0));
    return mx;
  };
  const cache = new Map<string, number>();
  const local = (dx: number, dy: number) => {
    const key = `${dx.toFixed(3)}|${dy.toFixed(3)}`;
    if (!cache.has(key)) {
      let s = 0;
      try {
        s = platePanel(dy, dx, inp.plate.t_mm, r.p_MPa, inp.material.E_MPa, inp.plate.edgeCondition, 'pp').sigmaMax;
      } catch {
        s = 0;
      }
      cache.set(key, Number.isFinite(s) ? s : 0);
    }
    return cache.get(key)!;
  };
  const R = lay.R;
  const out: BayStress[] = [];
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ys.length; j++) {
      const x0 = xs[i]!;
      const x1 = xs[i + 1]!;
      const y0 = ys[j]!;
      const y1 = ys[j + 1]!;
      // A bay entirely outside the circle carries nothing.
      if (R !== null) {
        const nx = Math.max(x0, Math.min(0, x1));
        const ny = Math.max(y0, Math.min(0, y1));
        if (nx * nx + ny * ny >= R * R) continue;
      }
      const dx = x1 - x0;
      const dy = y1 - y0;
      const sl = local(dx, dy);
      // Members on the bay edges (vertical members carry stress along y, horizontal along x).
      const pY = Math.max(primary(V[i - 1], y0, y1), primary(V[i], y0, y1));
      const pX = Math.max(primary(H[j - 1], x0, x1), primary(H[j], x0, x1));
      const shortIsX = dx <= dy;
      let best = { s1: 0, s2: 0, vm: -1 };
      for (const face of [1, -1])
        for (const sx of [1, -1])
          for (const sy of [1, -1]) {
            const lx = face * sl * (shortIsX ? 1 : nu);
            const ly = face * sl * (shortIsX ? nu : 1);
            const tx = lx + sx * pX;
            const ty = ly + sy * pY;
            const v = vonMises2(tx, ty);
            if (v > best.vm) best = { s1: Math.max(tx, ty), s2: Math.min(tx, ty), vm: v };
          }
      out.push({ x0, x1, y0, y1, local: sl, primaryX: pX, primaryY: pY, ...best });
    }
  return out;
}
