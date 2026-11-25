// Direct-stiffness beam grid (EQ-22/23). Torsion-free (P-06): each member carries its own
// rotation DOFs; members meeting at a node share only the transverse displacement w.
// Element loads enter as fixed-end actions from the closed-form fixed–fixed solution
// (Roark 7th Table 8.1 cases 1d/2d via beam1d.ts), and internal actions are recovered by
// superposing that particular solution on the Hermite (end-displacement) solution, so the
// results are exact for Euler–Bernoulli members (no discretisation error).
//
// Conventions as beam1d: w positive downward (load direction), θ = dw/ds along the member,
// sagging moment positive, EI w'' = −M, V = dM/ds.

import { solveBeam, type BeamLoad, type BeamSolution, type Extreme } from './beam1d';

export interface GridNode {
  x: number;
  y: number;
  /** Rigid support: w = 0. */
  wFixed: boolean;
  /** Point load applied at the node (downward positive), N. */
  P?: number;
}

export interface GridMember {
  name: string;
  /** Ordered node indices along the member; s is measured from the first node. */
  nodes: number[];
  EI: number;
  /** Loads in member coordinate s (0 … total length). */
  loads: BeamLoad[];
  /** Rotation fixed at the first / last node (built-in end). */
  fixedStart: boolean;
  fixedEnd: boolean;
  /** Node indices (interior) at which the member has a hinge (rotation released). */
  hinges: number[];
}

interface Element {
  m: number;
  a: number; // node index
  b: number;
  s0: number;
  L: number;
  dofs: [number, number, number, number]; // w_a, θ_a, w_b, θ_b (−1 = fixed)
  part: BeamSolution; // fixed–fixed particular solution for the element loads
  f: [number, number, number, number]; // equivalent nodal loads
  d: [number, number, number, number];
  r: [number, number, number, number]; // k d − f
}

export interface GridMemberResult {
  name: string;
  L: number;
  /** Node positions along the member (s), in order. */
  nodeS: number[];
  nodeW: number[];
  V: (s: number, side?: 'left' | 'right') => number;
  M: (s: number) => number;
  v: (s: number) => number;
  slope: (s: number) => number;
  breakpoints: number[];
  Mmax: Extreme;
  Mmin: Extreme;
  Vabs: Extreme;
  vmaxAbs: Extreme;
  /** Load delivered by this member onto each of its nodes (downward positive), keyed by node index. */
  delivered: Map<number, number>;
  totalLoad: number;
}

export interface GridSolution {
  w: number[];
  members: GridMemberResult[];
  /** Upward support reaction at rigidly supported nodes (positive = upward). */
  reactions: Map<number, number>;
  residualRel: number;
  pivotRatio: number;
  dofCount: number;
}

export class GridError extends Error {}

const k4 = (EI: number, L: number): number[][] => {
  const c = EI / L ** 3;
  return [
    [12 * c, 6 * L * c, -12 * c, 6 * L * c],
    [6 * L * c, 4 * L * L * c, -6 * L * c, 2 * L * L * c],
    [-12 * c, -6 * L * c, 12 * c, -6 * L * c],
    [6 * L * c, 2 * L * L * c, -6 * L * c, 4 * L * L * c],
  ];
};

function clipLoads(loads: BeamLoad[], s0: number, s1: number, isLast: boolean): BeamLoad[] {
  const out: BeamLoad[] = [];
  for (const ld of loads) {
    if (ld.kind === 'point') {
      // A point load at an interior node goes to the element on its right (half-open interval);
      // at the far end of the member it goes to the last element.
      if ((ld.a >= s0 && ld.a < s1) || (isLast && ld.a === s1)) out.push({ ...ld, a: ld.a - s0 });
    } else {
      const x1 = Math.max(ld.x1, s0);
      const x2 = Math.min(ld.x2, s1);
      if (x2 > x1) out.push({ ...ld, x1: x1 - s0, x2: x2 - s0 });
    }
  }
  return out;
}

export function solveGrid(nodes: GridNode[], members: GridMember[]): GridSolution {
  // ---- DOF numbering ----------------------------------------------------------------
  let nd = 0;
  const wDof = nodes.map((n) => (n.wFixed ? -1 : nd++));
  const elements: Element[] = [];
  members.forEach((mem, mi) => {
    if (mem.nodes.length < 2) throw new GridError(`${mem.name}: needs at least two nodes`);
    const pos = mem.nodes.map((ni) => nodes[ni]!);
    const s: number[] = [0];
    for (let i = 1; i < pos.length; i++) {
      const L = Math.hypot(pos[i]!.x - pos[i - 1]!.x, pos[i]!.y - pos[i - 1]!.y);
      if (!(L > 0)) throw new GridError(`${mem.name}: coincident nodes`);
      s.push(s[i - 1]! + L);
    }
    // rotation DOFs: one per node, or two (left/right) at a hinge
    const rotLeft: number[] = [];
    const rotRight: number[] = [];
    mem.nodes.forEach((ni, i) => {
      const fixed = (i === 0 && mem.fixedStart) || (i === mem.nodes.length - 1 && mem.fixedEnd);
      if (fixed) {
        rotLeft.push(-1);
        rotRight.push(-1);
      } else if (i > 0 && i < mem.nodes.length - 1 && mem.hinges.includes(ni)) {
        rotLeft.push(nd++);
        rotRight.push(nd++);
      } else {
        const d = nd++;
        rotLeft.push(d);
        rotRight.push(d);
      }
    });
    for (let i = 0; i + 1 < mem.nodes.length; i++) {
      const a = mem.nodes[i]!;
      const b = mem.nodes[i + 1]!;
      const L = s[i + 1]! - s[i]!;
      const loads = clipLoads(mem.loads, s[i]!, s[i + 1]!, i + 2 === mem.nodes.length);
      const part = solveBeam(L, mem.EI, 'FF', loads);
      elements.push({
        m: mi,
        a,
        b,
        s0: s[i]!,
        L,
        dofs: [wDof[a]!, rotRight[i]!, wDof[b]!, rotLeft[i + 1]!],
        part,
        f: [part.RA, -part.MA, part.RB, part.MB],
        d: [0, 0, 0, 0],
        r: [0, 0, 0, 0],
      });
    }
  });

  // ---- Assembly -----------------------------------------------------------------------
  const K = Array.from({ length: nd }, () => new Float64Array(nd));
  const F = new Float64Array(nd);
  nodes.forEach((n, i) => {
    const d = wDof[i]!;
    if (d >= 0 && n.P) F[d] = F[d]! + n.P;
  });
  for (const e of elements) {
    const k = k4(members[e.m]!.EI, e.L);
    for (let i = 0; i < 4; i++) {
      const di = e.dofs[i]!;
      if (di < 0) continue;
      F[di] = F[di]! + e.f[i]!;
      for (let j = 0; j < 4; j++) {
        const dj = e.dofs[j]!;
        if (dj >= 0) K[di]![dj] = K[di]![dj]! + k[i]![j]!;
      }
    }
  }
  // Rotation DOFs that belong to no element would be singular; none can arise by construction.
  const { x: d, pivotRatio } = solveDense(K, F);

  // Residual ‖K d − F‖ / ‖F‖ (AUD-06)
  let rn = 0;
  let fn = 0;
  for (let i = 0; i < nd; i++) {
    let s = 0;
    for (let j = 0; j < nd; j++) s += K[i]![j]! * d[j]!;
    rn += (s - F[i]!) ** 2;
    fn += F[i]! ** 2;
  }
  const residualRel = fn > 0 ? Math.sqrt(rn / fn) : Math.sqrt(rn);

  const w = nodes.map((_, i) => (wDof[i]! >= 0 ? d[wDof[i]!]! : 0));
  for (const e of elements) {
    e.d = e.dofs.map((q) => (q >= 0 ? d[q]! : 0)) as Element['d'];
    const k = k4(members[e.m]!.EI, e.L);
    e.r = [0, 1, 2, 3].map((i) => k[i]!.reduce((acc, kij, j) => acc + kij * e.d[j]!, 0) - e.f[i]!) as Element['r'];
  }

  // Support reactions: Σ r_w at the node − nodal load = reaction force on the structure (downward +).
  const reactions = new Map<number, number>();
  const sumR = new Map<number, number>();
  for (const e of elements) {
    sumR.set(e.a, (sumR.get(e.a) ?? 0) + e.r[0]);
    sumR.set(e.b, (sumR.get(e.b) ?? 0) + e.r[2]);
  }
  nodes.forEach((n, i) => {
    if (n.wFixed) reactions.set(i, -((sumR.get(i) ?? 0) - (n.P ?? 0)));
  });

  // ---- Member results -------------------------------------------------------------------
  const memberResults = members.map((mem, mi) => {
    const els = elements.filter((e) => e.m === mi);
    const L = els.reduce((acc, e) => acc + e.L, 0);
    const find = (s: number) => {
      for (const e of els) if (s <= e.s0 + e.L + 1e-12 * L) return e;
      return els[els.length - 1]!;
    };
    const herm = (e: Element, s: number) => {
      const Le = e.L;
      const xi = (s - e.s0) / Le;
      const [wa, ta, wb, tb] = e.d;
      const EI = mem.EI;
      const v = (1 - 3 * xi * xi + 2 * xi ** 3) * wa + Le * (xi - 2 * xi * xi + xi ** 3) * ta + (3 * xi * xi - 2 * xi ** 3) * wb + Le * (-xi * xi + xi ** 3) * tb;
      const v1 = ((-6 * xi + 6 * xi * xi) / Le) * wa + (1 - 4 * xi + 3 * xi * xi) * ta + ((6 * xi - 6 * xi * xi) / Le) * wb + (-2 * xi + 3 * xi * xi) * tb;
      const v2 = ((-6 + 12 * xi) / Le ** 2) * wa + ((-4 + 6 * xi) / Le) * ta + ((6 - 12 * xi) / Le ** 2) * wb + ((-2 + 6 * xi) / Le) * tb;
      const v3 = (12 / Le ** 3) * wa + (6 / Le ** 2) * ta - (12 / Le ** 3) * wb + (6 / Le ** 2) * tb;
      return { v, v1, M: -EI * v2, V: -EI * v3 };
    };
    const v = (s: number) => {
      const e = find(s);
      return herm(e, s).v + e.part.v(s - e.s0);
    };
    const slope = (s: number) => {
      const e = find(s);
      return herm(e, s).v1 + e.part.slope(s - e.s0);
    };
    const M = (s: number) => {
      const e = find(s);
      return herm(e, s).M + e.part.M(s - e.s0);
    };
    const V = (s: number, side: 'left' | 'right' = 'right') => {
      // At an element boundary, 'right' uses the element to the right.
      let e = find(s);
      if (side === 'right') {
        const next = els.find((q) => Math.abs(q.s0 - s) <= 1e-12 * L);
        if (next) e = next;
      }
      return herm(e, s).V + e.part.V(s - e.s0, side);
    };

    const bp = new Set<number>();
    for (const e of els) for (const b of e.part.breakpoints) bp.add(e.s0 + b);
    const breakpoints = [...bp].sort((p, q) => p - q);

    // Extremes: breakpoints + zero-shear points (V linear within segments)
    let Mmax: Extreme = { value: -Infinity, x: 0 };
    let Mmin: Extreme = { value: Infinity, x: 0 };
    let Vabs: Extreme = { value: 0, x: 0 };
    const cand = [...breakpoints];
    for (let i = 0; i + 1 < breakpoints.length; i++) {
      const p = breakpoints[i]!;
      const q = breakpoints[i + 1]!;
      const Vp = V(p, 'right');
      const Vq = V(q, 'left');
      if (Vp * Vq < 0) cand.push(p + (Vp / (Vp - Vq)) * (q - p));
      for (const [xx, vv] of [[p, Vp], [q, Vq]] as const) if (Math.abs(vv) > Math.abs(Vabs.value)) Vabs = { value: vv, x: xx };
    }
    for (const x of cand) {
      const m = M(x);
      if (m > Mmax.value) Mmax = { value: m, x };
      if (m < Mmin.value) Mmin = { value: m, x };
    }
    let vmaxAbs: Extreme = { value: 0, x: 0 };
    const consider = (x: number) => {
      const val = v(x);
      if (Math.abs(val) > Math.abs(vmaxAbs.value)) vmaxAbs = { value: val, x };
    };
    breakpoints.forEach(consider);
    for (let i = 0; i + 1 < breakpoints.length; i++) scanRoots(slope, breakpoints[i]!, breakpoints[i + 1]!, consider);

    const delivered = new Map<number, number>();
    for (const e of els) {
      delivered.set(e.a, (delivered.get(e.a) ?? 0) - e.r[0]);
      delivered.set(e.b, (delivered.get(e.b) ?? 0) - e.r[2]);
    }
    const nodeS = [0, ...els.map((e) => e.s0 + e.L)];
    const totalLoad = mem.loads.reduce((acc, ld) => acc + (ld.kind === 'point' ? ld.P : ld.w * (ld.x2 - ld.x1)), 0);
    return {
      name: mem.name,
      L,
      nodeS,
      nodeW: mem.nodes.map((ni) => w[ni]!),
      V,
      M,
      v,
      slope,
      breakpoints,
      Mmax,
      Mmin,
      Vabs,
      vmaxAbs,
      delivered,
      totalLoad,
    } satisfies GridMemberResult;
  });

  return { w, members: memberResults, reactions, residualRel, pivotRatio, dofCount: nd };
}

/** Locate sign changes of f on [p, q] by sampling, refine by bisection, and pass each root on. */
export function scanRoots(f: (x: number) => number, p: number, q: number, onRoot: (x: number) => void, n = 64): void {
  let x0 = p;
  let f0 = f(p);
  for (let k = 1; k <= n; k++) {
    const x1 = p + ((q - p) * k) / n;
    const f1 = f(x1);
    if (f0 === 0) onRoot(x0);
    else if (f0 * f1 < 0) {
      let a = x0;
      let b = x1;
      let fa = f0;
      for (let i = 0; i < 80; i++) {
        const m = (a + b) / 2;
        const fm = f(m);
        if (fa * fm <= 0) b = m;
        else {
          a = m;
          fa = fm;
        }
      }
      onRoot((a + b) / 2);
    }
    x0 = x1;
    f0 = f1;
  }
}

/** Dense Gaussian elimination with partial pivoting (EQ-N3). Throws GridError if singular. */
function solveDense(Kin: Float64Array[], Fin: Float64Array): { x: Float64Array; pivotRatio: number } {
  const n = Fin.length;
  const A = Kin.map((r) => Float64Array.from(r));
  const b = Float64Array.from(Fin);
  let scale = 0;
  for (const r of A) for (const v of r) scale = Math.max(scale, Math.abs(v));
  let pmin = Infinity;
  let pmax = 0;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[piv]![c]!)) piv = r;
    const pv = Math.abs(A[piv]![c]!);
    if (!(pv > 1e-14 * scale)) throw new GridError('Structure is a mechanism (singular stiffness matrix): a member or node is not adequately supported.');
    pmin = Math.min(pmin, pv);
    pmax = Math.max(pmax, pv);
    if (piv !== c) {
      [A[c], A[piv]] = [A[piv]!, A[c]!];
      [b[c], b[piv]] = [b[piv]!, b[c]!];
    }
    const rowC = A[c]!;
    for (let r = c + 1; r < n; r++) {
      const row = A[r]!;
      const f = row[c]! / rowC[c]!;
      if (f === 0) continue;
      for (let k = c; k < n; k++) row[k] = row[k]! - f * rowC[k]!;
      b[r] = b[r]! - f * b[c]!;
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    const row = A[r]!;
    for (let k = r + 1; k < n; k++) s -= row[k]! * x[k]!;
    x[r] = s / row[r]!;
  }
  return { x, pivotRatio: n ? pmax / pmin : 1 };
}
