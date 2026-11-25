// 2D engineering drawings as inline SVG, generated only from the calculation record (01 §13).
import type { CalcResult, MemberResult } from '../engine/run';
import { fmt } from '../engine/record';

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

export function PlanView({ r, colourByU }: { r: CalcResult; colourByU: boolean }) {
  const inp = r.inputs;
  const B = inp.panel.width_mm;
  const L = inp.panel.span_mm;
  const W = 760;
  const H = 520;
  const pad = 70;
  const sc = Math.min((W - 2 * pad) / B, (H - 2 * pad) / L);
  const X = (x: number) => pad + x * sc;
  const Y = (y: number) => H - pad - y * sc; // span measured upward from the bottom support
  const valid = r.status === 'PASS' || r.status === 'FAIL';
  const memberOf = (k: number) => r.members.find((m) => m.stiffeners.includes(k))!;
  const plateGov = r.plates.length ? Math.max(...r.plates.map((p) => p.result.sigmaMax)) : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Plan view of the stiffened panel">
      <defs>
        <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#555" stroke-width="1.5" />
        </pattern>
        <marker id="arr" viewBox="0 0 10 10" refX="5" refY="9" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,0 L5,10 z" fill="#9a6700" />
        </marker>
      </defs>
      {/* plating */}
      <rect x={X(0)} y={Y(L)} width={B * sc} height={L * sc} fill="#f4f6f8" stroke="#333" stroke-width="2" />
      {/* boundary supports (top and bottom: stiffener ends; sides: edge framing) */}
      <rect x={X(0) - 6} y={Y(0)} width={B * sc + 12} height={8} fill="url(#hatch)" />
      <rect x={X(0) - 6} y={Y(L) - 8} width={B * sc + 12} height={8} fill="url(#hatch)" />
      <rect x={X(0) - 8} y={Y(L)} width={8} height={L * sc} fill="url(#hatch)" />
      <rect x={X(B)} y={Y(L)} width={8} height={L * sc} fill="url(#hatch)" />
      {/* plate panel used for the governing plate check */}
      {r.plates.length > 0 && r.positions_mm.length > 1 && (
        <rect x={X(r.positions_mm[0]!)} y={Y(L)} width={(r.positions_mm[1]! - r.positions_mm[0]!) * sc} height={L * sc} fill="#1f4e9e12" stroke="#1f4e9e" stroke-dasharray="4 3" />
      )}
      {r.positions_mm.map((x, i) => {
        const m = memberOf(i + 1);
        const U = valid && m ? memberU(r, m) : NaN;
        const col = colourByU && valid ? uColour(U) : '#334';
        return (
          <g key={i}>
            <line x1={X(x)} y1={Y(0)} x2={X(x)} y2={Y(L)} stroke={col} stroke-width={5} />
            <text x={X(x)} y={Y(L) - 14} text-anchor="middle" font-size="12">{i + 1}</text>
            {valid && colourByU && (
              <text x={X(x) + 6} y={Y(L / 2)} font-size="11" fill={U > 1 ? '#b42318' : '#1c2430'} transform={`rotate(-90 ${X(x) + 6} ${Y(L / 2)})`} text-anchor="middle">
                U {fmt(U, 2)}
              </text>
            )}
          </g>
        );
      })}
      {/* equipment loads */}
      {inp.memberLoads.map((ld, i) => {
        const x = r.positions_mm[ld.stiffener - 1];
        if (x === undefined) return null;
        if (ld.kind === 'point')
          return (
            <g key={`ld${i}`}>
              <line x1={X(x) - 28} y1={Y(ld.x_mm) - 28} x2={X(x) - 3} y2={Y(ld.x_mm) - 3} stroke="#9a6700" stroke-width="2" marker-end="url(#arr)" />
              <text x={X(x) - 30} y={Y(ld.x_mm) - 32} font-size="11" fill="#9a6700" text-anchor="end">
                {fmt(ld.P_N * ld.factor / 1000, 3)} kN
              </text>
            </g>
          );
        return (
          <g key={`ld${i}`}>
            <rect x={X(x) - 9} y={Y(ld.x2_mm)} width={18} height={(ld.x2_mm - ld.x1_mm) * sc} fill="#9a670040" stroke="#9a6700" />
            <text x={X(x) - 12} y={Y((ld.x1_mm + ld.x2_mm) / 2)} font-size="11" fill="#9a6700" text-anchor="end">
              {fmt(ld.w_N_per_mm * ld.factor, 3)} N/mm
            </text>
          </g>
        );
      })}
      {/* girders (level 2) */}
      {r.girderPositions_mm.map((y, g) => {
        const m = r.members.find((mm) => mm.name === `Girder ${g + 1}`);
        const U = valid && m ? memberU(r, m) : NaN;
        const col = colourByU && valid ? uColour(U) : '#1c2430';
        return (
          <g key={`g${g}`}>
            <line x1={X(0)} y1={Y(y)} x2={X(B)} y2={Y(y)} stroke={col} stroke-width={10} stroke-opacity={0.85} />
            <text x={X(B) + 12} y={Y(y) + 4} font-size="12">G{g + 1}</text>
            {valid && colourByU && (
              <text x={X(B * 0.08)} y={Y(y) - 9} font-size="11" fill={U > 1 ? '#b42318' : '#1c2430'}>
                U {fmt(U, 2)}
              </text>
            )}
          </g>
        );
      })}
      {/* equipment footprints on plating */}
      {(inp.plateLoads ?? []).map((pl, i) => (
        <g key={`pl${i}`}>
          <rect x={X(pl.x1_mm)} y={Y(pl.y2_mm)} width={(pl.x2_mm - pl.x1_mm) * sc} height={(pl.y2_mm - pl.y1_mm) * sc} fill="#9a670030" stroke="#9a6700" stroke-dasharray="5 3" />
          <text x={X(pl.x1_mm) + 4} y={Y(pl.y2_mm) + 13} font-size="11" fill="#9a6700">
            {pl.label?.trim() || 'footprint'} {fmt((pl.P_N * pl.factor) / 1000, 3)} kN
          </text>
        </g>
      ))}
      {/* equipment on girders */}
      {(inp.girderLoads ?? []).map((ld, i) => {
        const y = r.girderPositions_mm[ld.girder - 1];
        if (y === undefined || ld.kind !== 'point') return null;
        return (
          <g key={`gl${i}`}>
            <line x1={X(ld.x_mm) - 28} y1={Y(y) - 28} x2={X(ld.x_mm) - 3} y2={Y(y) - 3} stroke="#9a6700" stroke-width="2" marker-end="url(#arr)" />
            <text x={X(ld.x_mm) - 30} y={Y(y) - 32} font-size="11" fill="#9a6700" text-anchor="end">
              {fmt((ld.P_N * ld.factor) / 1000, 3)} kN
            </text>
          </g>
        );
      })}
      {/* dimensions */}
      <text x={X(B / 2)} y={H - pad + 34} text-anchor="middle" font-size="12">
        panel width {fmt(B)} mm · spacing {fmt(inp.stiffeners.spacing_mm)} mm
      </text>
      <text x={X(0) - 26} y={Y(L / 2)} text-anchor="middle" font-size="12" transform={`rotate(-90 ${X(0) - 26} ${Y(L / 2)})`}>
        stiffener span {fmt(L)} mm ({inp.stiffeners.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends)
      </text>
      <text x={X(0)} y={24} font-size="12" fill="#5b6470">
        p = {fmt(r.p_MPa * 1000, 3)} kPa on the {inp.pressure.side === 'plate' ? 'plated' : 'stiffener'} side · dashed panel: plate check ({fmt(plateGov, 3)} MPa max)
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
