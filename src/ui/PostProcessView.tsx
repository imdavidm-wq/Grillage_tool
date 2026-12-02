// Post-processing tab (feedback round 1 "Deflection", extended in round 2): deflection contour and
// 3D shape, bending moment and shear force diagrams, member bending stress, and von Mises stress in
// members and plating, with click-to-pin probes. Everything here is plotting only: the deflection
// field is an interpolation (EQ-N5, engine/field.ts) and the stresses are beam-and-plate
// idealisations (engine/stress.ts). Not finite-element results; no check uses them.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CalcResult } from '../engine/run';
import { fmt } from '../engine/record';
import { deflectionField, type DeflectionField } from '../engine/field';
import { planPoint, type MemberLine } from '../engine/geometry';
import { memberStress, plateStresses, resultOf, type BayStress, type MemberStressFn } from '../engine/stress';
import { Info } from './learn/Learn';

export type MapName = 'sequential' | 'rainbow';

/** Sequential single-hue ramp (light → dark blue): magnitude reads in greyscale and for colour-blind viewers. */
const SEQ: [number, number, number][] = [
  [247, 251, 255],
  [198, 219, 239],
  [107, 174, 214],
  [33, 113, 181],
  [8, 48, 107],
];
/** FEA-style rainbow (blue → cyan → green → yellow → red), offered because it is the FE convention. */
const RAINBOW: [number, number, number][] = [
  [0, 0, 200],
  [0, 170, 255],
  [0, 200, 90],
  [240, 220, 0],
  [220, 30, 30],
];
function colourAt(t: number, map: MapName): [number, number, number] {
  const stops = map === 'rainbow' ? RAINBOW : SEQ;
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  return [0, 1, 2].map((k) => Math.round(a[k]! + (b[k]! - a[k]!) * f)) as [number, number, number];
}
const css = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;

type ResultKind = 'w' | 'M' | 'V' | 'sigma' | 'vm';
const KINDS: [ResultKind, string][] = [
  ['w', 'Deflection'],
  ['M', 'Bending moment'],
  ['V', 'Shear force'],
  ['sigma', 'Member bending stress'],
  ['vm', 'von Mises stress'],
];

export interface Probe {
  x: number;
  y: number;
  text: string;
}

export function PostProcessView({ r }: { r: CalcResult }) {
  const [kind, setKind] = useState<ResultKind>('w');
  const [plate, setPlate] = useState(true);
  const [map, setMap] = useState<MapName>('sequential');
  const [view, setView] = useState<'plan' | '3d'>('plan');
  const [probes, setProbes] = useState<Probe[]>([]);
  // Probes belong to one result: clear them when the calculation or the result type changes.
  useEffect(() => setProbes([]), [r, kind, plate]);
  const field = useMemo(() => deflectionField(r, { plate }), [r, plate]);
  const post = useMemo(() => postData(r), [r]);
  if (!field || !r.layout) return null;
  const wmax = Math.max(Math.abs(field.max.w), 1e-12);
  const add = (x: number, y: number) => {
    const t = kind === 'w' ? pickDeflection(field, x, y) : pickResult(r, post, kind, x, y);
    if (t) setProbes((p) => [...p, { x, y, text: t }]);
  };
  return (
    <div>
      <div class="hint" style={{ marginBottom: '.4rem' }}>
        <b>Not a finite-element analysis.</b> These plots post-process the beam-grid idealisation (members with attached plating, plate panels between them). They are for
        insight only; the verdict comes from the checks. <Info id="tab.post" />
      </div>
      <div class="viewbar">
        <label>
          Result{' '}
          <select value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value as ResultKind)}>
            {KINDS.map(([k, t]) => (
              <option key={k} value={k}>{t}</option>
            ))}
          </select>
        </label>
        {kind === 'w' && (
          <>
            <div class="seg">
              <button class={view === 'plan' ? 'on' : ''} onClick={() => setView('plan')}>Contour (plan)</button>
              <button class={view === '3d' ? 'on' : ''} onClick={() => setView('3d')}>Deformed shape (3D)</button>
            </div>
            <label><input type="checkbox" checked={plate} onChange={(e) => setPlate((e.target as HTMLInputElement).checked)} /> include plate bending between members</label>
          </>
        )}
        {(kind === 'w' || kind === 'sigma' || kind === 'vm') && (
          <label>
            colours{' '}
            <select value={map} onChange={(e) => setMap((e.target as HTMLSelectElement).value as MapName)}>
              <option value="sequential">sequential (light → dark)</option>
              <option value="rainbow">FEA rainbow</option>
            </select>
          </label>
        )}
      </div>
      {kind === 'w' ? (
        <>
          {view === 'plan' ? <Contour r={r} f={field} map={map} wmax={wmax} probes={probes} onPick={add} /> : <Deformed r={r} f={field} map={map} wmax={wmax} />}
          <ColourBar map={map} wmax={wmax} label="|w| (mm)" />
        </>
      ) : (
        <ResultPlan r={r} post={post} kind={kind} map={map} probes={probes} onPick={add} />
      )}
      {!(kind === 'w' && view === '3d') && <ProbeTable probes={probes} setProbes={setProbes} />}
      <p class="hint">{explain(kind, r, field, post, plate)}</p>
    </div>
  );
}

/** Member stress functions and plate bay stresses, computed once per result. */
interface Post {
  members: { m: MemberLine; st: MemberStressFn | null }[];
  bays: BayStress[];
  maxM: number;
  maxV: number;
  maxSigma: number;
  maxVm: number;
}

function postData(r: CalcResult): Post {
  const lay = r.layout;
  if (!lay) return { members: [], bays: [], maxM: 0, maxV: 0, maxSigma: 0, maxVm: 0 };
  const members = lay.members.map((m) => ({ m, st: memberStress(r, m) }));
  const bays = plateStresses(r);
  let maxM = 0;
  let maxV = 0;
  let maxSigma = 0;
  for (const { m, st } of members) {
    const res = resultOf(r, m);
    if (!res || !st) continue;
    maxM = Math.max(maxM, Math.abs(res.sol.Mmax.value), Math.abs(res.sol.Mmin.value));
    maxV = Math.max(maxV, Math.abs(res.sol.Vabs.value));
    for (let i = 0; i <= 100; i++) {
      const p = st.at((res.sol.L * i) / 100);
      maxSigma = Math.max(maxSigma, Math.abs(p.sTip), Math.abs(p.sPlate));
    }
  }
  const maxVm = Math.max(0, ...members.map((x) => x.st?.max.vm ?? 0), ...bays.map((b) => b.vm));
  return { members, bays, maxM, maxV, maxSigma, maxVm };
}

function pickDeflection(f: DeflectionField, x: number, y: number): string | null {
  const w = f.at(x, y);
  return Number.isFinite(w) ? `w = ${fmt(w, 3)} mm` : null;
}

/** Nearest member to a plan point (within tol mm), with the position s along it from end A. */
function nearest(post: Post, x: number, y: number, tol: number): { m: MemberLine; st: MemberStressFn | null; s: number } | null {
  let best: { m: MemberLine; st: MemberStressFn | null; s: number; d: number } | null = null;
  for (const { m, st } of post.members) {
    const along = m.dir === 'v' ? y : x;
    const across = m.dir === 'v' ? x : y;
    if (along < m.s0 - tol || along > m.s1 + tol) continue;
    const d = Math.abs(across - m.pos);
    if (d <= tol && (!best || d < best.d)) best = { m, st, s: Math.max(0, Math.min(m.span, along - m.s0)), d };
  }
  return best;
}

function pickResult(r: CalcResult, post: Post, kind: ResultKind, x: number, y: number): string | null {
  const lay = r.layout!;
  if (lay.R !== null && x * x + y * y > lay.R * lay.R) return null;
  const tol = 0.02 * Math.max(lay.xMax - lay.xMin, lay.yMax - lay.yMin);
  const n = nearest(post, x, y, tol);
  if (n) {
    const res = resultOf(r, n.m);
    if (!res || !n.st) return null;
    const where = `${n.m.name}, s = ${fmt(n.s, 4)} mm`;
    if (kind === 'M') return `${where}: M = ${fmt(res.sol.M(n.s) / 1e6, 4)} kN·m`;
    if (kind === 'V') return `${where}: V = ${fmt(res.sol.V(n.s, 'left') / 1e3, 4)} kN`;
    const p = n.st.at(n.s);
    if (kind === 'sigma') return `${where}: σ tip = ${fmt(p.sTip, 4)} MPa, σ plate = ${fmt(p.sPlate, 4)} MPa`;
    return `${where}: σ_vm = ${fmt(p.vm, 4)} MPa (tip ${fmt(p.vmTip, 3)}, web top ${fmt(p.vmWebTop, 3)}, web foot ${fmt(p.vmWebBottom, 3)}, plate ${fmt(p.vmPlate, 3)}; τ at web foot ${fmt(p.tWebBottom, 3)} MPa)`;
  }
  if (kind !== 'vm') return 'not on a member: pick on a member line';
  const b = post.bays.find((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1);
  if (!b) return null;
  return `plating bay ${fmt(b.x1 - b.x0, 4)} × ${fmt(b.y1 - b.y0, 4)} mm: σ₁ = ${fmt(b.s1, 4)}, σ₂ = ${fmt(b.s2, 4)}, σ_vm = ${fmt(b.vm, 4)} MPa (local plate ${fmt(b.local, 3)}, primary along x ${fmt(b.primaryX, 3)}, along y ${fmt(b.primaryY, 3)} MPa)`;
}

function explain(kind: ResultKind, r: CalcResult, f: DeflectionField, post: Post, plate: boolean): string {
  const basis = r.comparison ? 'Method B, coupled grid' : 'closed form';
  switch (kind) {
    case 'w':
      return `Largest deflection ${fmt(f.max.w, 3)} mm at x = ${fmt(f.max.x, 4)}, y = ${fmt(f.max.y, 4)} mm (positive = in the direction of the pressure). Values on member lines are the solved member deflections (${basis}); between members they are a plotting interpolation (Coons blend${plate ? ' plus each bay’s Roark plate deflection' : ''}, EQ-N5).`;
    case 'M':
      return `Bending moment along each member (${basis}), drawn across the member line: blue = positive (sagging), red = negative (hogging). Largest |M| ${fmt(post.maxM / 1e6, 4)} kN·m.`;
    case 'V':
      return `Shear force along each member (${basis}), drawn across the member line: blue positive, red negative. Largest |V| ${fmt(post.maxV / 1e3, 4)} kN.`;
    case 'sigma':
      return `Larger of the flange-tip and plate-fibre bending stresses σ = M·y/I along each member (EQ-40), as used in the checks. Largest ${fmt(post.maxSigma, 4)} MPa. Click a member for both fibres.`;
    case 'vm':
      return `von Mises stress, plot only (not a check). Members: σ_vm = √(σ² + 3τ²) at the flange tip, web–flange junction, web foot and plate face, with τ = V·Q/(I·t_w) (peak shear flow, not the average V/A_v of the check); the largest is coloured. Plating, per bay: local plate bending (Roark, as in the plate check) across the short side and ν × that along the long side, plus the bounding members’ plate-fibre bending stress in their own direction, worst face and sign combination (an upper bound: the peaks are assumed to coincide). τ = 0 at those points, so σ₁ and σ₂ are σ_x and σ_y. Largest ${fmt(post.maxVm, 4)} MPa.`;
  }
}

function ProbeTable({ probes, setProbes }: { probes: Probe[]; setProbes: (fn: (p: Probe[]) => Probe[]) => void }) {
  if (!probes.length) return <div class="hint">Click on the plot to pin a value (probe).</div>;
  return (
    <div>
      <table class="ledger" style={{ marginTop: '.4rem' }}>
        <thead>
          <tr>
            <th>#</th>
            <th>x (mm)</th>
            <th>y (mm)</th>
            <th>Value</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {probes.map((p, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td class="num">{fmt(p.x, 4)}</td>
              <td class="num">{fmt(p.y, 4)}</td>
              <td>{p.text}</td>
              <td>
                <button class="small-btn" onClick={() => setProbes((q) => q.filter((_, j) => j !== i))}>remove</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button class="small-btn" onClick={() => setProbes(() => [])}>Clear probes</button>
    </div>
  );
}

/** Numbered probe markers over a plot (SVG overlay in the plot's own pixel frame). */
function Markers({ probes, W, H, X, Y }: { probes: Probe[]; W: number; H: number; X: (x: number) => number; Y: (y: number) => number }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
      {probes.map((p, i) => (
        <g key={i}>
          <circle cx={X(p.x)} cy={Y(p.y)} r={5} fill="#fff" stroke="#16191d" stroke-width={1.5} />
          <text x={X(p.x) + 7} y={Y(p.y) - 6} font-size={12} font-weight="bold" fill="#16191d" stroke="#fff" stroke-width={3} paint-order="stroke">
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Plan coordinates of a mouse event on a plot drawn with contourGeometry. */
function planAt(e: MouseEvent, r: CalcResult) {
  const lay = r.layout!;
  const { W, H, pad, sc } = contourGeometry(r);
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * W;
  const py = ((e.clientY - rect.top) / rect.height) * H;
  return { x: lay.xMin + (px - pad) / sc, y: lay.yMin + (H - pad - py) / sc };
}

/** Moment / shear diagrams across the members, or stress colouring of members (and plating). */
function ResultPlan({ r, post, kind, map, probes, onPick }: { r: CalcResult; post: Post; kind: Exclude<ResultKind, 'w'>; map: MapName; probes: Probe[]; onPick: (x: number, y: number) => void }) {
  const lay = r.layout!;
  const ref = useRef<HTMLCanvasElement>(null);
  const [tip, setTip] = useState<string | null>(null);
  const { W, H, X, Y, sc } = contourGeometry(r);
  const vmax = kind === 'M' ? post.maxM : kind === 'V' ? post.maxV : kind === 'sigma' ? post.maxSigma : post.maxVm;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr;
    cv.height = H * dpr;
    const g = cv.getContext('2d')!;
    g.scale(dpr, dpr);
    g.clearRect(0, 0, W, H);
    const outline = () => {
      g.beginPath();
      if (lay.R !== null) g.arc(X(0), Y(0), lay.R * sc, 0, 2 * Math.PI);
      else g.rect(X(lay.xMin), Y(lay.yMax), (lay.xMax - lay.xMin) * sc, (lay.yMax - lay.yMin) * sc);
    };
    if (kind === 'vm') {
      g.save();
      outline();
      g.clip();
      for (const b of post.bays) {
        g.fillStyle = css(colourAt(b.vm / Math.max(vmax, 1e-12), map));
        g.fillRect(X(b.x0), Y(b.y1), (b.x1 - b.x0) * sc, (b.y1 - b.y0) * sc);
      }
      g.restore();
    }
    g.strokeStyle = '#333';
    g.lineWidth = 2;
    outline();
    g.stroke();
    const size = Math.max(lay.xMax - lay.xMin, lay.yMax - lay.yMin);
    const amp = (0.06 * size) / Math.max(vmax, 1e-12);
    const n = 120;
    const line = (m: MemberLine) => {
      const a = planPoint(m, 0);
      const b = planPoint(m, m.span);
      g.beginPath();
      g.moveTo(X(a.x), Y(a.y));
      g.lineTo(X(b.x), Y(b.y));
      g.stroke();
    };
    for (const { m, st } of post.members) {
      const res = resultOf(r, m);
      if (!res) continue;
      const pts = Array.from({ length: n + 1 }, (_, i) => (m.span * i) / n);
      if (kind === 'M' || kind === 'V') {
        const val = (s: number) => (kind === 'M' ? res.sol.M(s) : res.sol.V(s, 'left'));
        // Diagram drawn across the member: towards +x for vertical members, +y for horizontal ones.
        const off = (s: number, v: number) => {
          const p = planPoint(m, s);
          return m.dir === 'v' ? { x: p.x + v * amp, y: p.y } : { x: p.x, y: p.y + v * amp };
        };
        for (const sign of [1, -1]) {
          g.fillStyle = sign > 0 ? '#2f6fb566' : '#c0392b66';
          g.beginPath();
          const a = planPoint(m, 0);
          g.moveTo(X(a.x), Y(a.y));
          for (const s of pts) {
            const v = val(s);
            const q = off(s, sign * v > 0 ? v : 0);
            g.lineTo(X(q.x), Y(q.y));
          }
          const b = planPoint(m, m.span);
          g.lineTo(X(b.x), Y(b.y));
          g.closePath();
          g.fill();
        }
        g.strokeStyle = '#1c2430';
        g.lineWidth = m.family === 'girder' || m.family === 'vgirder' ? 2 : 1;
        line(m);
      } else if (st) {
        g.lineWidth = m.family === 'girder' || m.family === 'vgirder' ? 7 : 5;
        g.lineCap = 'butt';
        for (let i = 0; i < n; i++) {
          const p = st.at((pts[i]! + pts[i + 1]!) / 2);
          const v = kind === 'sigma' ? Math.max(Math.abs(p.sTip), Math.abs(p.sPlate)) : p.vm;
          g.strokeStyle = css(colourAt(v / Math.max(vmax, 1e-12), map));
          const a = planPoint(m, pts[i]!);
          const b = planPoint(m, pts[i + 1]!);
          g.beginPath();
          g.moveTo(X(a.x), Y(a.y));
          g.lineTo(X(b.x), Y(b.y));
          g.stroke();
        }
        g.strokeStyle = '#1c243066';
        g.lineWidth = 1;
        line(m);
      }
    }
  }, [r, post, kind, map]);
  return (
    <div>
      <div style={{ position: 'relative', maxWidth: `${W}px` }}>
        <canvas
          ref={ref}
          style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', cursor: 'crosshair' }}
          onMouseMove={(e) => {
            const { x, y } = planAt(e as unknown as MouseEvent, r);
            setTip(pickResult(r, post, kind, x, y));
          }}
          onMouseLeave={() => setTip(null)}
          onClick={(e) => {
            const { x, y } = planAt(e as unknown as MouseEvent, r);
            onPick(x, y);
          }}
          role="img"
          aria-label={`${KINDS.find((k) => k[0] === kind)![1]} on the plan`}
        />
        <Markers probes={probes} W={W} H={H} X={X} Y={Y} />
      </div>
      <div class="hint" style={{ minHeight: '1.2em' }}>{tip ?? 'Hover to read the value; click to pin it.'}</div>
      {(kind === 'sigma' || kind === 'vm') && <ColourBar map={map} wmax={vmax} label={kind === 'sigma' ? '|σ| (MPa)' : 'σ_vm (MPa)'} />}
    </div>
  );
}

function ColourBar({ map, wmax, label }: { map: MapName; wmax: number; label: string }) {
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div class="cbar">
      <span class="muted">{label}</span>
      <div class="cbarramp" style={{ background: `linear-gradient(to right, ${ticks.map((t) => css(colourAt(t, map))).join(',')})` }} />
      <div class="cbarticks">
        {ticks.map((t) => (
          <span key={t}>{fmt(t * wmax, 3)}</span>
        ))}
      </div>
    </div>
  );
}

export function contourGeometry(r: CalcResult) {
  const lay = r.layout!;
  const W = 760;
  const pad = 24;
  const Bw = lay.xMax - lay.xMin;
  const Lh = lay.yMax - lay.yMin;
  const sc = Math.min((W - 2 * pad) / Bw, 520 / Lh);
  const H = Math.round(Lh * sc + 2 * pad);
  const X = (x: number) => pad + (x - lay.xMin) * sc;
  const Y = (y: number) => H - pad - (y - lay.yMin) * sc;
  return { W, H, pad, sc, X, Y };
}

export function paintContour(cv: HTMLCanvasElement, r: CalcResult, f: DeflectionField, map: MapName, wmax: number, dpr = window.devicePixelRatio || 1) {
  const lay = r.layout!;
  const { W, H, pad, sc, X, Y } = contourGeometry(r);
  const Bw = lay.xMax - lay.xMin;
  const Lh = lay.yMax - lay.yMin;
  {
    cv.width = W * dpr;
    cv.height = H * dpr;
    const g = cv.getContext('2d')!;
    g.scale(dpr, dpr);
    g.clearRect(0, 0, W, H);
    const step = 3;
    for (let px = pad; px < W - pad; px += step)
      for (let py = pad; py < H - pad; py += step) {
        const x = lay.xMin + (px + step / 2 - pad) / sc;
        const y = lay.yMin + (H - pad - (py + step / 2)) / sc;
        const w = f.at(x, y);
        if (!Number.isFinite(w)) continue;
        g.fillStyle = css(colourAt(Math.abs(w) / wmax, map));
        g.fillRect(px, py, step, step);
      }
    g.lineWidth = 1;
    g.strokeStyle = '#1c2430aa';
    for (const m of lay.members) {
      const a = planPoint(m, 0);
      const b = planPoint(m, m.span);
      g.lineWidth = m.family === 'girder' || m.family === 'vgirder' ? 2.5 : m.family === 'stiffener' ? 1.5 : 1;
      g.beginPath();
      g.moveTo(X(a.x), Y(a.y));
      g.lineTo(X(b.x), Y(b.y));
      g.stroke();
    }
    g.strokeStyle = '#333';
    g.lineWidth = 2;
    g.beginPath();
    if (lay.R !== null) g.arc(X(0), Y(0), lay.R * sc, 0, 2 * Math.PI);
    else g.rect(X(lay.xMin), Y(lay.yMax), Bw * sc, Lh * sc);
    g.stroke();
    // Max marker
    g.fillStyle = '#fff';
    g.strokeStyle = '#b42318';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(X(f.max.x), Y(f.max.y), 5, 0, 2 * Math.PI);
    g.fill();
    g.stroke();
    g.fillStyle = '#16191d';
    g.font = '12px Segoe UI, sans-serif';
    g.fillText(`max ${fmt(f.max.w, 3)} mm`, X(f.max.x) + 8, Y(f.max.y) - 8);
  }
}

function Contour({ r, f, map, wmax, probes, onPick }: { r: CalcResult; f: DeflectionField; map: MapName; wmax: number; probes: Probe[]; onPick: (x: number, y: number) => void }) {
  const lay = r.layout!;
  const ref = useRef<HTMLCanvasElement>(null);
  const [tip, setTip] = useState<string | null>(null);
  const { W, H, pad, sc, X, Y } = contourGeometry(r);
  useEffect(() => {
    if (ref.current) paintContour(ref.current, r, f, map, wmax);
  }, [f, map, wmax]);
  return (
    <div>
    <div style={{ position: 'relative', maxWidth: `${W}px` }}>
      <canvas
        ref={ref}
        style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', cursor: 'crosshair' }}
        onClick={(e) => {
          const { x, y } = planAt(e as unknown as MouseEvent, r);
          onPick(x, y);
        }}
        onMouseMove={(e) => {
          const cv = e.currentTarget as HTMLCanvasElement;
          const rect = cv.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const py = ((e.clientY - rect.top) / rect.height) * H;
          const x = lay.xMin + (px - pad) / sc;
          const y = lay.yMin + (H - pad - py) / sc;
          const w = f.at(x, y);
          setTip(Number.isFinite(w) ? `x = ${fmt(x, 4)}, y = ${fmt(y, 4)} mm: w = ${fmt(w, 3)} mm` : null);
        }}
        onMouseLeave={() => setTip(null)}
        role="img"
        aria-label="Deflection contour in plan"
      />
      <Markers probes={probes} W={W} H={H} X={X} Y={Y} />
    </div>
      <div class="hint" style={{ minHeight: '1.2em' }}>{tip ?? 'Hover over the panel to read the deflection; click to pin it.'}</div>
    </div>
  );
}

function Deformed({ r, f, map, wmax }: { r: CalcResult; f: DeflectionField; map: MapName; wmax: number }) {
  const lay = r.layout!;
  const ref = useRef<HTMLCanvasElement>(null);
  const size = Math.max(lay.xMax - lay.xMin, lay.yMax - lay.yMin);
  /** Magnification that makes the largest deflection 12% of the panel size. */
  const autoFit = Math.max(1, (0.12 * size) / wmax);
  const [logMag, setLogMag] = useState(() => Math.log10(autoFit));
  const [az, setAz] = useState(-35);
  const [el, setEl] = useState(35);
  const mag = 10 ** logMag;
  const W = 760;
  const H = 520;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr;
    cv.height = H * dpr;
    const g = cv.getContext('2d')!;
    g.scale(dpr, dpr);
    g.clearRect(0, 0, W, H);
    const cx = (lay.xMin + lay.xMax) / 2;
    const cy = (lay.yMin + lay.yMax) / 2;
    const ca = Math.cos((az * Math.PI) / 180);
    const sa = Math.sin((az * Math.PI) / 180);
    const ce = Math.cos((el * Math.PI) / 180);
    const se = Math.sin((el * Math.PI) / 180);
    // Plan in the horizontal plane, deflection drawn downward (in the pressure direction).
    const proj = (x: number, y: number, w: number) => {
      const X1 = (x - cx) * ca - (y - cy) * sa;
      const Y1 = (x - cx) * sa + (y - cy) * ca;
      const Z = -w * mag;
      return { sx: X1, sy: -(Y1 * se + Z * ce), depth: Y1 * ce - Z * se };
    };
    const n = 44;
    const P: { sx: number; sy: number; depth: number; w: number }[][] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i <= n; i++) {
      const row: (typeof P)[number] = [];
      for (let j = 0; j <= n; j++) {
        const x = lay.xMin + ((lay.xMax - lay.xMin) * i) / n;
        const y = lay.yMin + ((lay.yMax - lay.yMin) * j) / n;
        const w = f.at(x, y);
        const q = proj(x, y, Number.isFinite(w) ? w : 0);
        row.push({ ...q, w });
        if (Number.isFinite(w)) {
          minX = Math.min(minX, q.sx);
          maxX = Math.max(maxX, q.sx);
          minY = Math.min(minY, q.sy);
          maxY = Math.max(maxY, q.sy);
        }
      }
      P.push(row);
    }
    // Keep the frame scale fixed with respect to the undeformed panel so the magnification is visible.
    const undeformed = [proj(lay.xMin, lay.yMin, 0), proj(lay.xMax, lay.yMin, 0), proj(lay.xMin, lay.yMax, 0), proj(lay.xMax, lay.yMax, 0)];
    const ux = undeformed.map((q) => q.sx);
    const uy = undeformed.map((q) => q.sy);
    const spanX = Math.max(...ux) - Math.min(...ux);
    const spanY = Math.max(...uy) - Math.min(...uy) + 0.15 * size;
    const k = Math.min((W - 40) / spanX, (H - 40) / spanY);
    const ox = W / 2;
    const oy = H / 2 - (0.075 * size * k) / 2;
    const S = (q: { sx: number; sy: number }) => [ox + q.sx * k, oy + q.sy * k] as const;
    const quads: { d: number; pts: (readonly [number, number])[]; w: number }[] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const c = [P[i]![j]!, P[i + 1]![j]!, P[i + 1]![j + 1]!, P[i]![j + 1]!];
        if (c.some((q) => !Number.isFinite(q.w))) continue;
        quads.push({ d: c.reduce((a, q) => a + q.depth, 0) / 4, pts: c.map(S), w: c.reduce((a, q) => a + q.w, 0) / 4 });
      }
    quads.sort((a, b) => b.d - a.d);
    for (const q of quads) {
      g.fillStyle = css(colourAt(Math.abs(q.w) / wmax, map));
      g.strokeStyle = '#00000018';
      g.beginPath();
      q.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
      g.stroke();
    }
    // Member lines on the deformed surface
    g.strokeStyle = '#1c2430';
    for (const m of lay.members) {
      g.lineWidth = m.family === 'girder' || m.family === 'vgirder' ? 2.5 : m.family === 'stiffener' ? 1.5 : 1;
      g.beginPath();
      for (let t = 0; t <= 40; t++) {
        const s = (m.span * t) / 40;
        const pt = planPoint(m, s);
        const w = f.at(pt.x, pt.y);
        const [x, y] = S(proj(pt.x, pt.y, Number.isFinite(w) ? w : 0));
        if (t) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    // Undeformed outline for reference
    g.strokeStyle = '#88888899';
    g.setLineDash([4, 4]);
    g.lineWidth = 1;
    g.beginPath();
    if (lay.R !== null)
      for (let t = 0; t <= 96; t++) {
        const th = (2 * Math.PI * t) / 96;
        const [x, y] = S(proj(lay.R * Math.cos(th), lay.R * Math.sin(th), 0));
        if (t) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
    else {
      const c = [proj(lay.xMin, lay.yMin, 0), proj(lay.xMax, lay.yMin, 0), proj(lay.xMax, lay.yMax, 0), proj(lay.xMin, lay.yMax, 0)].map(S);
      c.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    }
    g.stroke();
    g.setLineDash([]);
  }, [f, map, wmax, mag, az, el]);
  const drag = useRef<{ x: number; y: number; az: number; el: number } | null>(null);
  return (
    <div>
      <div class="viewbar">
        <label style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          Magnification
          <input type="range" min={0} max={Math.log10(autoFit * 3)} step={0.01} value={logMag} style={{ flex: 1 }} onInput={(e) => setLogMag(Number((e.target as HTMLInputElement).value))} />
          <b style={{ minWidth: '4.5rem' }}>× {fmt(mag, 3)}</b>
        </label>
        <button class="small-btn" onClick={() => setLogMag(0)}>1× (true scale)</button>
        <button class="small-btn" onClick={() => setLogMag(Math.log10(autoFit))}>fit</button>
      </div>
      <canvas
        ref={ref}
        style={{ width: '100%', maxWidth: `${W}px`, aspectRatio: `${W} / ${H}`, display: 'block', cursor: 'grab', touchAction: 'none' }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, az, el };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          setAz(d.az + (e.clientX - d.x) * 0.4);
          setEl(Math.max(5, Math.min(85, d.el + (e.clientY - d.y) * 0.3)));
        }}
        onPointerUp={() => (drag.current = null)}
        role="img"
        aria-label="Deformed shape in 3D"
      />
      <div class="hint">Drag to rotate. At 1× the deflection is drawn to the same scale as the panel; the dashed outline is the undeformed boundary.</div>
    </div>
  );
}
