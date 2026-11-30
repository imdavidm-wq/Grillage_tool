// Deflection field over the whole panel, for plotting only (software / numerical method EQ-N5).
// NOT an FE field and not used by any check.
//  - On every member line the value is the solved member deflection v(s) (Method B grid, or the
//    closed form for a one-level panel); on the boundary it is zero (rigid supports, P-09).
//  - Inside each plate bay between adjacent member lines (or the boundary) the four edge curves are
//    blended by a transfinite (Coons) patch.
//  - Optionally, each bay's own plate bending is added: the Roark central deflection of that bay
//    (EQ-35/36, as in the plate check) times sin πu·sin πv (simply supported edges) or
//    ¼(1 − cos 2πu)(1 − cos 2πv) (clamped edges). Equipment footprints are not included.
// On a circle, bays cut by the hull use the straight boundary lines of the bounding box, so values
// next to the hull are approximate; points outside the circle are NaN.
// Sign: positive in the direction of the pressure (beam1d CV-3).

import type { CalcResult } from './run';
import type { MemberLine } from './geometry';
import { platePanel } from './plate';

export interface DeflectionField {
  xs: number[];
  ys: number[];
  /** Deflection at plan point (x, y), mm; NaN outside the boundary. */
  at: (x: number, y: number) => number;
  /** Largest |w| on a sample grid (for colour scales) and where it occurs. */
  max: { w: number; x: number; y: number };
  min: number;
}

export function deflectionField(r: CalcResult, opts: { plate: boolean } = { plate: true }): DeflectionField | null {
  const lay = r.layout;
  if (!lay || !r.members.length) return null;
  const inp = r.inputs;
  const vOf = (m: MemberLine) => {
    const res = r.members.find((mm) => mm.name === m.name || (m.family === 'stiffener' && mm.family === 'stiffener' && mm.stiffeners.includes(m.k)));
    return res ? res.sol.v : () => 0;
  };
  const V = [...lay.members.filter((m) => m.dir === 'v')].sort((a, b) => a.pos - b.pos);
  const H = [...lay.members.filter((m) => m.dir === 'h')].sort((a, b) => a.pos - b.pos);
  const xs = [lay.xMin, ...V.map((m) => m.pos), lay.xMax];
  const ys = [lay.yMin, ...H.map((m) => m.pos), lay.yMax];
  const vFun = V.map((m) => ({ m, v: vOf(m) }));
  const hFun = H.map((m) => ({ m, v: vOf(m) }));
  /** Deflection along vertical line i of xs at height y (0 on the boundary or beyond a chord end). */
  const along = (fs: { m: MemberLine; v: (s: number) => number }[], i: number, t: number) => {
    if (i === 0 || i === fs.length + 1) return 0;
    const { m, v } = fs[i - 1]!;
    if (t <= m.s0 || t >= m.s1) return 0;
    return v(t - m.s0);
  };
  const p = r.p_MPa;
  const plateCache = new Map<string, number>();
  const plateDelta = (a: number, b: number) => {
    const key = `${a.toFixed(3)}|${b.toFixed(3)}`;
    if (!plateCache.has(key)) {
      let d = 0;
      try {
        d = platePanel(a, b, inp.plate.t_mm, p, inp.material.E_MPa, inp.plate.edgeCondition, 'viz').deflection;
      } catch {
        d = 0;
      }
      plateCache.set(key, Number.isFinite(d) ? d : 0);
    }
    return plateCache.get(key)!;
  };
  const clamped = inp.plate.edgeCondition === 'clamped';
  const find = (arr: number[], t: number) => {
    let lo = 0;
    let hi = arr.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (arr[mid]! <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const R = lay.R;
  const at = (x: number, y: number) => {
    if (R !== null && x * x + y * y > R * R * (1 + 1e-12)) return NaN;
    if (x < lay.xMin || x > lay.xMax || y < lay.yMin || y > lay.yMax) return NaN;
    const i = find(xs, x);
    const j = find(ys, y);
    const x0 = xs[i]!;
    const x1 = xs[i + 1]!;
    const y0 = ys[j]!;
    const y1 = ys[j + 1]!;
    const u = (x - x0) / (x1 - x0);
    const w = (y - y0) / (y1 - y0);
    const L = (yy: number) => along(vFun, i, yy);
    const Rt = (yy: number) => along(vFun, i + 1, yy);
    const B = (xx: number) => along(hFun, j, xx);
    const T = (xx: number) => along(hFun, j + 1, xx);
    const coons =
      (1 - u) * L(y) + u * Rt(y) + (1 - w) * B(x) + w * T(x) -
      ((1 - u) * (1 - w) * B(x0) + u * (1 - w) * B(x1) + (1 - u) * w * T(x0) + u * w * T(x1));
    if (!opts.plate) return coons;
    const d = plateDelta(y1 - y0, x1 - x0);
    const shape = clamped ? 0.25 * (1 - Math.cos(2 * Math.PI * u)) * (1 - Math.cos(2 * Math.PI * w)) : Math.sin(Math.PI * u) * Math.sin(Math.PI * w);
    return coons + d * shape;
  };
  // Sample for the extremes: a regular grid plus the centre of every bay.
  let max = { w: 0, x: 0, y: 0 };
  let min = 0;
  const probe = (x: number, y: number) => {
    const v = at(x, y);
    if (!Number.isFinite(v)) return;
    if (Math.abs(v) > Math.abs(max.w)) max = { w: v, x, y };
    min = Math.min(min, v);
  };
  const N = 80;
  for (let a = 0; a <= N; a++)
    for (let b = 0; b <= N; b++) probe(lay.xMin + ((lay.xMax - lay.xMin) * a) / N, lay.yMin + ((lay.yMax - lay.yMin) * b) / N);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) probe((xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2);
  return { xs, ys, at, max, min };
}
