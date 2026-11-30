// 2D engineering drawings as inline SVG, generated only from the calculation record (01 §13).
import type { CalcResult, MemberResult } from '../engine/run';
import { fmt } from '../engine/record';
import { planPoint, type Family, type MemberLine } from '../engine/geometry';

/** Sequential ramp for U ≤ 1 (grey → blue), red above 1. Numeric labels always accompany colour. */
export function uColour(U: number): string {
  if (!Number.isFinite(U)) return '#888';
  if (U > 1) return '#b42318';
  const t = Math.max(0, Math.min(1, U));
  const a = [176, 186, 197];
  const b = [31, 78, 158];
  const c = a.map((v, i) => Math.round(v + (b[i]! - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function memberU(r: CalcResult, m: MemberResult): number {
  return Math.max(...r.checks.filter((c) => c.target === m.name).map((c) => c.U));
}

/** Line width in proportion to relative stiffness: w = 1.5 + 8.5·(I/I_max)^(1/3) px, the same scale
 *  for all families (I with the member's own effective breadth). Visual only. */
export function lineWidths(r: CalcResult): (m: MemberLine) => number {
  const Iof = (m: MemberLine) => r.members.find((mm) => mm.name === m.name || (m.family === 'stiffener' && mm.family === 'stiffener' && mm.stiffeners.includes(m.k)))?.section.I ?? NaN;
  const Imax = Math.max(1e-30, ...(r.layout?.members ?? []).map(Iof).filter(Number.isFinite));
  return (m) => {
    const I = Iof(m);
    return Number.isFinite(I) ? 1.5 + 8.5 * Math.cbrt(I / Imax) : 2;
  };
}

/** Legend for the plan: one row per family with its name, direction, count and relative line weight. */
export function PlanLegend({ r }: { r: CalcResult }) {
  const lay = r.layout;
  if (!lay) return null;
  const width = lineWidths(r);
  const fams = (['stiffener', 'transverse', 'girder', 'vgirder'] as const).filter((f) => lay.members.some((m) => m.family === f));
  const col = { stiffener: '#334', transverse: '#5b6470', girder: '#1c2430', vgirder: '#1c2430' };
  return (
    <div class="legend">
      {fams.map((f) => {
        const ms = lay.members.filter((m) => m.family === f);
        const rep = ms.reduce((a, b) => (width(b) > width(a) ? b : a));
        const I = r.members.find((mm) => mm.name === rep.name || (f === 'stiffener' && mm.family === 'stiffener' && mm.stiffeners.includes(rep.k)))?.section.I;
        const w = names(lay)[f];
        return (
          <span key={f} class="legrow">
            <svg width="36" height="14" aria-hidden="true">
              <line x1="2" y1="7" x2="34" y2="7" stroke={col[f]} stroke-width={width(rep)} />
            </svg>
            <b>{ms.length > 1 ? `${w.short}1…${w.short}${ms.length}` : `${w.short}1`}</b> {w.one.toLowerCase()}s, run {w.runs}
            {I !== undefined && <span class="muted"> · I ≈ {fmt(I, 3)} mm⁴</span>}
          </span>
        );
      })}
      <span class="muted">Line width ∝ (I / I_max)^⅓, relative between all members, for a quick visual of which members are stiffest. Hover a member for its I.</span>
    </div>
  );
}
const names = (lay: NonNullable<CalcResult['layout']>) => lay.names;

/** Plan view drawn from the layout: boundary (rectangle or circle), members by family with line
 *  weight by level, chords labelled on a circle, equipment, outboard strips to the boundary. */
export function PlanView({ r, colourByU }: { r: CalcResult; colourByU: boolean }) {
  const inp = r.inputs;
  const lay = r.layout!;
  const circle = lay.shape === 'circle';
  const R = lay.R ?? 0;
  const Bw = lay.xMax - lay.xMin;
  const Lh = lay.yMax - lay.yMin;
  const W = 760;
  const H = circle ? 600 : 540;
  const pad = circle ? 56 : 70;
  const sc = Math.min((W - 2 * pad) / Bw, (H - 2 * pad - 20) / Lh);
  const ox = (W - Bw * sc) / 2;
  const oy = (H + 20 + Lh * sc) / 2;
  const X = (x: number) => ox + (x - lay.xMin) * sc;
  const Y = (y: number) => oy - (y - lay.yMin) * sc;
  const valid = r.status === 'PASS' || r.status === 'FAIL';
  const resultOf = (m: MemberLine) => r.members.find((mm) => mm.name === m.name || (m.family === 'stiffener' && mm.family === 'stiffener' && mm.stiffeners.includes(m.k)));
  const plateGov = r.plates.length ? Math.max(...r.plates.map((p) => p.result.sigmaMax)) : 0;
  const style: Record<string, { col: string; op: number }> = {
    transverse: { col: '#5b6470', op: 0.9 },
    stiffener: { col: '#334', op: 1 },
    girder: { col: '#1c2430', op: 0.85 },
    vgirder: { col: '#1c2430', op: 0.85 },
  };
  const names = lay.names;
  const width = lineWidths(r);
  const many = lay.stiffeners.length > 14;
  const manyT = lay.transverses.length > 14;
  const vDir = lay.pressureDir === 'v';
  // Outboard strips that go straight to the boundary (shaded).
  const edgeShapes = [lay.edge.lo, lay.edge.hi].map(([a, b], i) => {
    const inner = i === 0 ? b : a;
    if (!circle)
      return vDir ? (
        <rect key={`e${i}`} x={X(a)} y={Y(lay.yMax)} width={(b - a) * sc} height={Lh * sc} fill="#9a670014" />
      ) : (
        <rect key={`e${i}`} x={X(lay.xMin)} y={Y(b)} width={Bw * sc} height={(b - a) * sc} fill="#9a670014" />
      );
    const h = Math.sqrt(Math.max(0, R * R - inner * inner));
    const d = vDir
      ? `M${X(inner)},${Y(h)} A${R * sc},${R * sc} 0 0 ${i === 0 ? 0 : 1} ${X(inner)},${Y(-h)} Z`
      : `M${X(-h)},${Y(inner)} A${R * sc},${R * sc} 0 0 ${i === 0 ? 0 : 1} ${X(h)},${Y(inner)} Z`;
    return <path key={`e${i}`} d={d} fill="#9a670018" stroke="#9a6700" stroke-dasharray="3 3" stroke-width="1" />;
  });
  const draw = (fam: Family) =>
    lay.members
      .filter((m) => m.family === fam)
      .map((m, i, arr) => {
        const res = resultOf(m);
        const U = valid && res ? memberU(r, res) : NaN;
        const st = style[fam]!;
        const col = colourByU && valid ? uColour(U) : st.col;
        const a = planPoint(m, 0);
        const b = planPoint(m, m.span);
        const crowded = fam === 'stiffener' ? many : fam === 'transverse' ? manyT : false;
        const showLabel = !crowded || i % 2 === 0 || i === arr.length - 1;
        const tag = `${names[fam].short}${m.k}`;
        const sub = `${circle ? `c ${fmt(m.span)}` : ''}${valid && colourByU ? `${circle ? ' · ' : ''}U ${fmt(U, 2)}` : ''}`;
        return (
          <g key={`${fam}${m.k}`}>
            <line x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} stroke={col} stroke-width={width(m)} stroke-opacity={st.op}>
              <title>{`${m.name}: ${res ? `I = ${fmt(res.section.I, 3)} mm⁴` : ''}${valid && res ? `, max U = ${fmt(U, 3)}` : ''}`}</title>
            </line>
            {fam === 'transverse' && showLabel && (
              <text x={X(b.x) + 10} y={Y(b.y) + 4} font-size="10" fill="#5b6470">{tag}</text>
            )}
            {(fam === 'girder' || fam === 'vgirder') && (
              <>
                {m.dir === 'v' ? (
                  <text x={X(b.x)} y={Y(b.y) - 26} text-anchor="middle" font-size="12" font-weight="600">{tag}</text>
                ) : (
                  <text x={X(b.x) + 10} y={Y(b.y) + 4} font-size="12" font-weight="600">{tag}</text>
                )}
                {sub && <text x={X(a.x) + (circle ? 6 : Bw * sc * 0.06)} y={Y(a.y) - 9} font-size="11" fill="#1c2430">{sub}</text>}
              </>
            )}
            {fam === 'stiffener' && showLabel && <text x={X(b.x)} y={Y(b.y) - 12} text-anchor="middle" font-size="11">{tag}</text>}
            {fam === 'stiffener' && showLabel && sub && (
              <text x={X(a.x) - 4} y={Y(a.y) - 8} font-size="10" fill="#5b6470" transform={`rotate(-90 ${X(a.x) - 4} ${Y(a.y) - 8})`}>
                {sub}
              </text>
            )}
          </g>
        );
      });
  const trU = valid && lay.transverses.length ? Math.max(...r.members.filter((m) => m.family === 'transverse').map((m) => memberU(r, m))) : NaN;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={circle ? 'Plan view of the circular bulkhead' : 'Plan view of the stiffened panel'}>
      <defs>
        <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#555" stroke-width="1.5" />
        </pattern>
        <marker id="ax" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#5b6470" />
        </marker>
        <marker id="arr" viewBox="0 0 10 10" refX="5" refY="9" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,0 L5,10 z" fill="#9a6700" />
        </marker>
      </defs>
      {circle ? (
        <>
          <circle cx={X(0)} cy={Y(0)} r={R * sc + 5} fill="none" stroke="#555" stroke-width="8" stroke-dasharray="2 3" />
          <circle cx={X(0)} cy={Y(0)} r={R * sc} fill="#f4f6f8" stroke="#333" stroke-width="2" />
        </>
      ) : (
        <>
          <rect x={X(lay.xMin)} y={Y(lay.yMax)} width={Bw * sc} height={Lh * sc} fill="#f4f6f8" stroke="#333" stroke-width="2" />
          <rect x={X(lay.xMin) - 6} y={Y(lay.yMin)} width={Bw * sc + 12} height={8} fill="url(#hatch)" />
          <rect x={X(lay.xMin) - 6} y={Y(lay.yMax) - 8} width={Bw * sc + 12} height={8} fill="url(#hatch)" />
          <rect x={X(lay.xMin) - 8} y={Y(lay.yMax)} width={8} height={Lh * sc} fill="url(#hatch)" />
          <rect x={X(lay.xMax)} y={Y(lay.yMax)} width={8} height={Lh * sc} fill="url(#hatch)" />
        </>
      )}
      {edgeShapes}
      {draw('transverse')}
      {draw('stiffener')}
      {draw('girder')}
      {draw('vgirder')}
      {inp.memberLoads.map((ld, i) => {
        const m = lay.stiffeners[ld.stiffener - 1];
        if (!m) return null;
        if (ld.kind === 'point') {
          const q = planPoint(m, ld.x_mm);
          return (
            <g key={`ld${i}`}>
              <line x1={X(q.x) - 28} y1={Y(q.y) - 28} x2={X(q.x) - 3} y2={Y(q.y) - 3} stroke="#9a6700" stroke-width="2" marker-end="url(#arr)" />
              <text x={X(q.x) - 30} y={Y(q.y) - 32} font-size="11" fill="#9a6700" text-anchor="end">{fmt((ld.P_N * ld.factor) / 1000, 3)} kN</text>
            </g>
          );
        }
        const q2 = planPoint(m, ld.x2_mm);
        return <rect key={`ld${i}`} x={X(q2.x) - 8} y={Y(q2.y)} width={16} height={(ld.x2_mm - ld.x1_mm) * sc} fill="#9a670040" stroke="#9a6700" />;
      })}
      {(inp.plateLoads ?? []).map((pl, i) => (
        <g key={`pl${i}`}>
          <rect x={X(pl.x1_mm)} y={Y(pl.y2_mm)} width={(pl.x2_mm - pl.x1_mm) * sc} height={(pl.y2_mm - pl.y1_mm) * sc} fill="#9a670030" stroke="#9a6700" stroke-dasharray="5 3" />
          <text x={X(pl.x1_mm) + 4} y={Y(pl.y2_mm) + 13} font-size="11" fill="#9a6700">{pl.label?.trim() || 'footprint'} {fmt((pl.P_N * pl.factor) / 1000, 3)} kN</text>
        </g>
      ))}
      {(inp.girderLoads ?? []).map((ld, i) => {
        const m = lay.girders[ld.girder - 1];
        if (!m || ld.kind !== 'point') return null;
        const q = planPoint(m, ld.x_mm);
        return (
          <g key={`gl${i}`}>
            <line x1={X(q.x) - 28} y1={Y(q.y) - 28} x2={X(q.x) - 3} y2={Y(q.y) - 3} stroke="#9a6700" stroke-width="2" marker-end="url(#arr)" />
            <text x={X(q.x) - 30} y={Y(q.y) - 32} font-size="11" fill="#9a6700" text-anchor="end">{fmt((ld.P_N * ld.factor) / 1000, 3)} kN</text>
          </g>
        );
      })}
      {circle && (
        <>
          <line x1={X(-R) - 12} x2={X(R) + 12} y1={Y(0)} y2={Y(0)} stroke="#999" stroke-dasharray="10 3 2 3" stroke-width="0.8" />
          <line x1={X(0)} x2={X(0)} y1={Y(R) - 12} y2={Y(-R) + 12} stroke="#999" stroke-dasharray="10 3 2 3" stroke-width="0.8" />
        </>
      )}
      <g transform={`translate(${circle ? 18 : 14},${H - 44})`} font-size="10" fill="#5b6470">
        <line x1="0" y1="0" x2="30" y2="0" stroke="#5b6470" stroke-width="1.5" marker-end="url(#ax)" />
        <line x1="0" y1="0" x2="0" y2="-30" stroke="#5b6470" stroke-width="1.5" marker-end="url(#ax)" />
        <text x="34" y="4">x {inp.structureType === 'deck' ? '(athwartships)' : '(horizontal)'}</text>
        <text x="4" y="-34">y {inp.structureType === 'deck' ? '(fore–aft)' : '(up)'}</text>
      </g>
      <text x={W / 2} y={H - 10} text-anchor="middle" font-size="12">
        {circle ? `R = ${fmt(R)} mm · ` : `${fmt(Bw)} × ${fmt(Lh)} mm · `}
        {lay.stiffeners.length} {names.stiffener.many} at {fmt(inp.stiffeners.spacing_mm)} mm
        {lay.transverses.length ? ` · ${lay.transverses.length} ${names.transverse.many}${valid && colourByU ? `, max U ${fmt(trU, 2)}` : ''}` : ''}
        {lay.girders.length ? ` · ${lay.girders.length} ${lay.girders.length > 1 ? names.girder.many : names.girder.one.toLowerCase()}` : ''}
        {lay.vgirders.length ? ` · ${lay.vgirders.length} ${lay.vgirders.length > 1 ? names.vgirder.many : names.vgirder.one.toLowerCase()}` : ''}
        {circle ? ' · c = chord (mm)' : ''}
      </text>
      <text x={8} y={20} font-size="12" fill="#5b6470">
        p = {fmt(r.p_MPa * 1000, 3)} kPa on the {inp.pressure.side === 'plate' ? 'plated' : 'stiffener'} side · plating spans to the {vDir ? names.stiffener.many : names.transverse.many} · shaded: direct to the boundary · plate max {fmt(plateGov, 3)} MPa
      </text>
    </svg>
  );
}

export function SectionView({ m }: { m: MemberResult }) {
  const s = m.section;
  const W = 520;
  const H = 360;
  const pad = 40;
  const sec = s.components;
  const bMax = Math.max(m.tributary_mm, ...sec.map((c) => c.b));
  const sc = Math.min((W - 2 * pad - 120) / bMax, (H - 2 * pad) / s.H_mm);
  const cx = pad + (bMax * sc) / 2;
  const Y = (y: number) => pad + y * sc; // plate at the top, stiffener hanging below
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Composite section">
      {/* tributary breadth outline */}
      <rect x={cx - (m.tributary_mm * sc) / 2} y={Y(0)} width={m.tributary_mm * sc} height={s.tp_mm * sc} fill="none" stroke="#999" stroke-dasharray="4 3" />
      {sec.map((c, i) => (
        <rect key={i} x={cx - (c.b * sc) / 2} y={Y(c.y - c.t / 2)} width={c.b * sc} height={Math.max(c.t * sc, 1)} fill={i === 0 ? '#9fb4d8' : '#5f6b7a'} stroke="#222" stroke-width="0.8" />
      ))}
      <line x1={pad - 10} x2={cx + (bMax * sc) / 2 + 10} y1={Y(s.ybar)} y2={Y(s.ybar)} stroke="#b42318" stroke-dasharray="6 4" />
      <text x={cx + (bMax * sc) / 2 + 14} y={Y(s.ybar) + 4} font-size="12" fill="#b42318">NA, ȳ = {fmt(s.ybar)} mm</text>
      <text x={cx + (bMax * sc) / 2 + 14} y={Y(0) + 10} font-size="12">plate fibre</text>
      <text x={cx + (bMax * sc) / 2 + 14} y={Y(s.H_mm)} font-size="12">tip fibre</text>
      <text x={cx} y={H - 8} text-anchor="middle" font-size="12">
        b_e = {fmt(s.be_mm)} mm of b = {fmt(m.tributary_mm)} mm (shaded) · I = {fmt(s.I)} mm⁴
      </text>
    </svg>
  );
}

export function MemberView({ m }: { m: MemberResult }) {
  const { sol } = m;
  const L = sol.L;
  const xs: number[] = [];
  for (let i = 0; i <= 200; i++) xs.push((L * i) / 200);
  for (const b of sol.breakpoints) xs.push(b, Math.max(0, b - 1e-6 * L), Math.min(L, b + 1e-6 * L));
  xs.sort((a, b) => a - b);
  const plots: { title: string; f: (x: number) => number; unit: string; scale: number; ext: { v: number; x: number }[] }[] = [
    { title: 'Shear force V', f: (x) => sol.V(x), unit: 'kN', scale: 1e-3, ext: [{ v: sol.Vabs.value, x: sol.Vabs.x }] },
    { title: 'Bending moment M (sagging +)', f: (x) => sol.M(x), unit: 'kN·m', scale: 1e-6, ext: [sol.Mmax, sol.Mmin].map((e) => ({ v: e.value, x: e.x })) },
    { title: 'Deflection v (toward stiffener side +)', f: (x) => sol.v(x), unit: 'mm', scale: 1, ext: [{ v: sol.vmax.value, x: sol.vmax.x }] },
  ];
  const W = 760;
  const h = 130;
  const pad = 60;
  const X = (x: number) => pad + (x / L) * (W - 2 * pad);
  return (
    <svg viewBox={`0 0 ${W} ${h * 3 + 70}`} role="img" aria-label="Member diagrams">
      <text x={pad} y={16} font-size="13" font-weight="600">
        {m.name}: span {fmt(L)} mm, R_A = {fmt(sol.RA / 1000, 3)} kN, R_B = {fmt(sol.RB / 1000, 3)} kN
        {sol.end !== 'SS' && Math.max(Math.abs(sol.MA), Math.abs(sol.MB)) > 1e-9 * Math.max(Math.abs(sol.Mmax.value), Math.abs(sol.Mmin.value), 1) ? `, M_A = ${fmt(sol.MA / 1e6, 3)} kN·m, M_B = ${fmt(sol.MB / 1e6, 3)} kN·m` : ''}
        {sol.end === 'grid' ? ' (coupled model, Method B)' : ''}
      </text>
      {plots.map((p, k) => {
        const top = 44 + k * h;
        const vals = xs.map(p.f);
        const vmax = Math.max(1e-30, ...vals.map(Math.abs));
        const Yv = (v: number) => top + h / 2 - (v / vmax) * (h / 2 - 16) * (p.title.startsWith('Deflection') ? -1 : 1);
        const d = xs.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Yv(vals[i]!).toFixed(1)}`).join(' ');
        return (
          <g key={k}>
            <text x={8} y={top - 6} font-size="12" fill="#5b6470">{p.title}</text>
            <line x1={X(0)} x2={X(L)} y1={top + h / 2} y2={top + h / 2} stroke="#999" />
            <path d={`${d} L${X(L)},${top + h / 2} L${X(0)},${top + h / 2} Z`} fill="#1f4e9e22" stroke="#1f4e9e" stroke-width="1.5" />
            {p.ext.filter((e) => Math.abs(e.v) > 1e-9 * vmax).map((e, i) => (
              <text key={i} x={X(e.x)} y={Math.min(top + h - 2, Math.max(top + 12, Yv(e.v) + (e.v * (p.title.startsWith('Deflection') ? -1 : 1) >= 0 ? -4 : 13)))} font-size="11" text-anchor="middle">
                {fmt(e.v * p.scale, 3)} {p.unit} @ x = {fmt(e.x)}
              </text>
            ))}
          </g>
        );
      })}
      {/* supports / connections along the member (triangles on the deflection axis) */}
      {sol.supportS.map((sx, i) => {
        const y0 = 44 + 2 * h + h / 2;
        return <path key={`s${i}`} d={`M${X(sx)},${y0} l-6,10 l12,0 z`} fill="#1c2430" />;
      })}
    </svg>
  );
}
