// Deflection tab (feedback round 1): plan contour and a 3D deformed shape with a magnification
// slider (1× = true scale). The field is a plotting interpolation (EQ-N5, engine/field.ts): exact
// on the member lines, blended in between; not an FE result.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CalcResult } from '../engine/run';
import { fmt } from '../engine/record';
import { deflectionField, type DeflectionField } from '../engine/field';
import { planPoint } from '../engine/geometry';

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

export function DeflectionView({ r }: { r: CalcResult }) {
  const [plate, setPlate] = useState(true);
  const [map, setMap] = useState<MapName>('sequential');
  const [view, setView] = useState<'plan' | '3d'>('plan');
  const field = useMemo(() => deflectionField(r, { plate }), [r, plate]);
  if (!field || !r.layout) return null;
  const wmax = Math.max(Math.abs(field.max.w), 1e-12);
  return (
    <div>
      <div class="viewbar">
        <div class="seg">
          <button class={view === 'plan' ? 'on' : ''} onClick={() => setView('plan')}>Contour (plan)</button>
          <button class={view === '3d' ? 'on' : ''} onClick={() => setView('3d')}>Deformed shape (3D)</button>
        </div>
        <label><input type="checkbox" checked={plate} onChange={(e) => setPlate((e.target as HTMLInputElement).checked)} /> include plate bending between members</label>
        <label>
          colours{' '}
          <select value={map} onChange={(e) => setMap((e.target as HTMLSelectElement).value as MapName)}>
            <option value="sequential">sequential (light → dark)</option>
            <option value="rainbow">FEA rainbow</option>
          </select>
        </label>
      </div>
      {view === 'plan' ? <Contour r={r} f={field} map={map} wmax={wmax} /> : <Deformed r={r} f={field} map={map} wmax={wmax} />}
      <ColourBar map={map} wmax={wmax} />
      <p class="hint">
        Largest deflection {fmt(field.max.w, 3)} mm at x = {fmt(field.max.x, 4)}, y = {fmt(field.max.y, 4)} mm (positive = in the direction of the pressure).
        Values on member lines are the solved member deflections ({r.comparison ? 'Method B, coupled grid' : 'closed form'}); between members they are a
        plotting interpolation (Coons blend{plate ? ' plus each bay’s Roark plate deflection' : ''}, EQ-N5) — not a finite-element result, and not used by any check.
      </p>
    </div>
  );
}

function ColourBar({ map, wmax }: { map: MapName; wmax: number }) {
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div class="cbar">
      <span class="muted">|w| (mm)</span>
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

function Contour({ r, f, map, wmax }: { r: CalcResult; f: DeflectionField; map: MapName; wmax: number }) {
  const lay = r.layout!;
  const ref = useRef<HTMLCanvasElement>(null);
  const [tip, setTip] = useState<string | null>(null);
  const { W, H, pad, sc } = contourGeometry(r);
  useEffect(() => {
    if (ref.current) paintContour(ref.current, r, f, map, wmax);
  }, [f, map, wmax]);
  return (
    <div style={{ position: 'relative' }}>
      <canvas
        ref={ref}
        style={{ width: '100%', maxWidth: `${W}px`, aspectRatio: `${W} / ${H}`, display: 'block' }}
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
      <div class="hint" style={{ minHeight: '1.2em' }}>{tip ?? 'Hover over the panel to read the deflection.'}</div>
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
