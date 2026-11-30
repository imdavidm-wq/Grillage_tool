// Effective-breadth check (feedback round 1): the selected member's attached plating drawn to scale
// with its parallel neighbours, so you can see the effective breadth b_e against the plating that is
// really available (half-way to each neighbour, b) and whether it reaches a neighbour.
import type { CalcResult, MemberResult } from '../engine/run';
import type { MemberLine } from '../engine/geometry';
import { sectionDepth } from '../engine/section';
import { fmt } from '../engine/record';

export function lineOf(r: CalcResult, m: MemberResult): MemberLine | undefined {
  const lay = r.layout;
  if (!lay) return undefined;
  return lay.members.find((l) => l.name === m.name) ?? (m.family === 'stiffener' ? lay.stiffeners[(m.stiffeners[0] ?? 1) - 1] : undefined);
}

export function EffectiveBreadthCheck({ r, m }: { r: CalcResult; m: MemberResult }) {
  const lay = r.layout;
  const ml = lineOf(r, m);
  if (!lay || !ml) return null;
  const par = lay.members.filter((x) => x.dir === ml.dir).sort((a, b) => a.pos - b.pos);
  const i = par.findIndex((x) => x.id === ml.id);
  const [lo, hi] = ml.dir === 'v' ? [lay.xMin, lay.xMax] : [lay.yMin, lay.yMax];
  const prev = i > 0 ? par[i - 1]!.pos : lo;
  const next = i < par.length - 1 ? par[i + 1]!.pos : hi;
  const tribLo = (prev + ml.pos) / 2;
  const tribHi = (ml.pos + next) / 2;
  const be = m.section.be_mm;
  const beLo = ml.pos - be / 2;
  const beHi = ml.pos + be / 2;
  const over = be > m.tributary_mm * (1 + 1e-9);
  const reached = par.filter((x) => x.id !== ml.id && x.pos > beLo && x.pos < beHi);
  const resultOf = (x: MemberLine) => r.members.find((mm) => mm.name === x.name || (x.family === 'stiffener' && mm.family === 'stiffener' && mm.stiffeners.includes(x.k)));
  const half = Math.max(be / 2 * 1.25, 2.2 * Math.max(ml.pos - prev, next - ml.pos), 1);
  const wLo = Math.max(lo, ml.pos - half);
  const wHi = Math.min(hi, ml.pos + half);
  const inp = r.inputs;
  const depthOf = (x: MemberLine) => {
    const sec = x.family === 'stiffener' ? inp.stiffeners.section : x.family === 'girder' ? inp.girders?.section : x.family === 'vgirder' ? inp.vgirders?.section : inp.transverses?.section;
    return sec ? sectionDepth(sec, inp.plate.t_mm) : 0;
  };
  const maxDepth = Math.max(...par.filter((x) => x.pos >= wLo && x.pos <= wHi).map(depthOf), depthOf(ml));
  const W = 760;
  const padX = 30;
  const sc = (W - 2 * padX) / (wHi - wLo);
  const plateY = 70;
  const depthPx = Math.min(150, maxDepth * sc);
  const vs = depthPx / Math.max(maxDepth, 1e-9);
  const H = plateY + depthPx + 70;
  const X = (t: number) => padX + (t - wLo) * sc;
  const tPx = Math.max(3, inp.plate.t_mm * vs);
  const axis = ml.dir === 'v' ? 'x' : 'y';
  const names = lay.names;
  const status = over || reached.length ? 'bad' : 'ok';
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Effective breadth against neighbouring members">
        <text x={10} y={18} font-size="13" font-weight="600">
          {m.name}: effective breadth b_e = {fmt(be)} mm against the plating available, b = {fmt(m.tributary_mm)} mm
        </text>
        {/* plating */}
        <rect x={X(wLo)} y={plateY} width={(wHi - wLo) * sc} height={tPx} fill="#e3e7ec" stroke="#888" stroke-width="0.6" />
        {/* tributary (available) band */}
        <rect x={X(tribLo)} y={plateY - 22} width={(tribHi - tribLo) * sc} height={10} fill="none" stroke="#5b6470" stroke-dasharray="4 3" />
        <text x={X(tribHi) + 4} y={plateY - 13} font-size="11" fill="#5b6470">b (half-way to neighbours)</text>
        {/* neighbours' b_e, lighter */}
        {par
          .filter((x) => x.id !== ml.id && x.pos >= wLo && x.pos <= wHi)
          .map((x) => {
            const res = resultOf(x);
            if (!res) return null;
            const b2 = res.section.be_mm / 2;
            return <rect key={`nb${x.id}`} x={X(Math.max(wLo, x.pos - b2))} y={plateY} width={(Math.min(wHi, x.pos + b2) - Math.max(wLo, x.pos - b2)) * sc} height={tPx} fill="#9fb4d855" />;
          })}
        {/* this member's b_e */}
        <rect x={X(Math.max(wLo, beLo))} y={plateY - 2} width={(Math.min(wHi, beHi) - Math.max(wLo, beLo)) * sc} height={tPx + 4} fill={status === 'bad' ? '#b4231855' : '#1f4e9e66'} stroke={status === 'bad' ? '#b42318' : '#1f4e9e'} />
        <text x={X(ml.pos)} y={plateY - 30} text-anchor="middle" font-size="11" fill={status === 'bad' ? '#b42318' : '#1f4e9e'}>
          b_e = {fmt(be)} mm
        </text>
        {/* member webs */}
        {par
          .filter((x) => x.pos >= wLo && x.pos <= wHi)
          .map((x) => {
            const d = depthOf(x) * vs;
            const self = x.id === ml.id;
            return (
              <g key={x.id}>
                <rect x={X(x.pos) - (self ? 2 : 1.5)} y={plateY + tPx} width={self ? 4 : 3} height={Math.max(0, d - tPx)} fill={self ? '#1c2430' : '#5f6b7a'} />
                <rect x={X(x.pos) - (self ? 9 : 6)} y={plateY + d - 3} width={self ? 18 : 12} height={3} fill={self ? '#1c2430' : '#5f6b7a'} />
                <text x={X(x.pos)} y={plateY + d + 16} text-anchor="middle" font-size="10.5" font-weight={self ? 700 : 400} fill={self ? '#16191d' : '#5b6470'}>
                  {names[x.family].short}
                  {x.k}
                </text>
              </g>
            );
          })}
        {wLo === lo && <line x1={X(lo)} x2={X(lo)} y1={plateY - 10} y2={plateY + 30} stroke="#333" stroke-width="3" />}
        {wHi === hi && <line x1={X(hi)} x2={X(hi)} y1={plateY - 10} y2={plateY + 30} stroke="#333" stroke-width="3" />}
        <text x={W / 2} y={H - 10} text-anchor="middle" font-size="11" fill="#5b6470">
          Plating across the member ({axis} direction), to scale; parallel neighbours shown with their own b_e (light). Depths to the same scale.
        </text>
      </svg>
      <div class={status === 'bad' ? 'errbox' : 'okbox'}>
        {over && (
          <p>
            <b>b_e exceeds the plating available to this member</b> ({fmt(be)} &gt; {fmt(m.tributary_mm)} mm): it runs into the neighbours’ plating, which is then
            counted twice. Check the user b_e or the method.
          </p>
        )}
        {reached.length > 0 && (
          <p>
            <b>b_e reaches {reached.map((x) => x.name).join(', ')}</b>: the effective flange of this member overlaps another member’s web line.
          </p>
        )}
        {status === 'ok' && (
          <p>
            b_e lies within this member’s own plating ({fmt((100 * be) / m.tributary_mm, 3)}% of b) and does not reach a neighbouring {names[ml.family].one.toLowerCase()} —
            no plating is counted twice. Method: {m.eb.method === 'faulkner' ? `Faulkner Eq. (1), C_L = ${fmt(m.eb.CL_mm ?? NaN)} mm${m.eb.capped ? ', capped at b' : ''}` : m.eb.method === 'clarksonFallback' ? 'b/2 (Clarkson) because point loads dominate' : m.eb.method === 'full' ? 'full breadth' : 'user value'}.
          </p>
        )}
      </div>
    </div>
  );
}
