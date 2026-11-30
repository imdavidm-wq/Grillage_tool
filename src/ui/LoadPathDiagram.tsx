// Load-path flow diagram (feedback round 1): the ledger drawn as bands whose width is in proportion
// to the load (kN), from the applied load, through the member families, to the boundary. Transfers
// are drawn in the direction the load actually flows (engine ledger, Method B).
import type { CalcResult, LedgerEntry } from '../engine/run';
import type { Family } from '../engine/geometry';
import { fmt } from '../engine/record';
import { ledgerMeaning } from '../report/ledgerText';

const FAM_COL: Record<Family, string> = { stiffener: '#33415c', transverse: '#6b7a8f', girder: '#1c2430' };

export function LoadPathDiagram({ r }: { r: CalcResult }) {
  const lay = r.layout;
  if (!lay || !r.ledger.length) return null;
  const names = lay.names;
  const applied = r.ledger.find((l) => l.kind === 'applied')?.value_N ?? 0;
  if (!(applied > 0)) return null;
  const present = (['transverse', 'stiffener', 'girder'] as Family[]).filter((f) => lay.members.some((m) => m.family === f));
  // Columns: softest (Method A order) to stiffest, so load flows left to right.
  const order = r.comparison ? [...r.comparison.levels, ...present.filter((f) => !r.comparison!.levels.includes(f))] : present;
  type NodeId = 'applied' | 'boundary' | Family;
  const cols: NodeId[] = ['applied', ...order, 'boundary'];
  const links: { from: NodeId; to: NodeId; v: number; l: LedgerEntry }[] = [];
  for (const l of r.ledger) {
    const v = Math.abs(l.value_N);
    if (!(v > 1e-9 * applied)) continue;
    if (l.kind === 'direct' && l.to) links.push({ from: 'applied', to: l.to, v, l });
    else if (l.kind === 'edge') links.push({ from: 'applied', to: 'boundary', v, l });
    else if (l.kind === 'transfer' && l.from && l.to) links.push({ from: l.from, to: l.to, v, l });
    else if (l.kind === 'boundary' && l.from) links.push({ from: l.from, to: 'boundary', v, l });
  }
  const inOf = (n: NodeId) => links.filter((k) => k.to === n).reduce((a, k) => a + k.v, 0);
  const outOf = (n: NodeId) => links.filter((k) => k.from === n).reduce((a, k) => a + k.v, 0);
  const value = (n: NodeId) => (n === 'applied' ? applied : Math.max(inOf(n), outOf(n)));
  const W = 760;
  const H = 330;
  const top = 46;
  const usable = H - top - 30;
  const sc = usable / Math.max(...cols.map(value));
  const nodeW = 14;
  const colX = (i: number) => 20 + (i * (W - 40 - nodeW - 150)) / (cols.length - 1);
  const pos = new Map<NodeId, { x: number; y: number; h: number }>();
  cols.forEach((n, i) => {
    const h = Math.max(2, value(n) * sc);
    pos.set(n, { x: colX(i), y: top + (usable - h) / 2, h });
  });
  const outOff = new Map<NodeId, number>();
  const inOff = new Map<NodeId, number>();
  const label = (n: NodeId) => (n === 'applied' ? 'Applied load' : n === 'boundary' ? 'Boundary (supports)' : `${names[n].one}s`);
  const colour = (k: (typeof links)[number]) => (k.l.kind === 'edge' ? '#9a6700' : k.from === 'applied' ? FAM_COL[k.to as Family] : FAM_COL[k.from as Family]);
  return (
    <div class="lpd">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Load path flow diagram">
        <text x={10} y={18} font-size="13" font-weight="600">Where the load goes ({r.comparison ? 'Method B, coupled' : 'one level'}) — band width ∝ load</text>
        {links.map((k, i) => {
          const a = pos.get(k.from)!;
          const b = pos.get(k.to)!;
          const t = k.v * sc;
          const o1 = outOff.get(k.from) ?? 0;
          const o2 = inOff.get(k.to) ?? 0;
          outOff.set(k.from, o1 + t);
          inOff.set(k.to, o2 + t);
          const x0 = a.x + nodeW;
          const x1 = b.x;
          const y0 = a.y + o1 + t / 2;
          const y1 = b.y + o2 + t / 2;
          const back = x1 < x0;
          const mx = back ? Math.max(x0, x1) + 60 : (x0 + x1) / 2;
          const d = `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
          return (
            <g key={i} class="band">
              <path d={d} fill="none" stroke={colour(k)} stroke-opacity="0.35" stroke-width={Math.max(1, t)} />
              <title>{`${k.l.label}: ${fmt(k.l.value_N / 1000, 4)} kN (${fmt((100 * k.v) / applied, 3)}% of applied)\n${ledgerMeaning(k.l, names)}`}</title>
            </g>
          );
        })}
        {cols.map((n, ci) => {
          const p = pos.get(n)!;
          const anchor = ci === 0 ? 'start' : 'middle';
          const tx = ci === 0 ? p.x : p.x + nodeW / 2;
          const fill = n === 'applied' ? '#9a6700' : n === 'boundary' ? '#555' : FAM_COL[n];
          return (
            <g key={n}>
              <rect x={p.x} y={p.y} width={nodeW} height={p.h} fill={fill} rx="2" />
              <text x={tx} y={p.y - 16} text-anchor={anchor} font-size="11.5" font-weight="600">{label(n)}</text>
              <text x={tx} y={p.y - 4} text-anchor={anchor} font-size="11" fill="#5b6470">{fmt(value(n) / 1000, 4)} kN</text>
            </g>
          );
        })}
      </svg>
      <table class="ledger">
        <thead>
          <tr>
            <th>Ledger line</th>
            <th>kN</th>
            <th>%</th>
            <th>What it means</th>
          </tr>
        </thead>
        <tbody>
          {r.ledger.map((l, i) => (
            <tr key={i}>
              <td>{l.label}</td>
              <td class="num">{fmt(l.value_N / 1000, 4)}</td>
              <td class="num">{fmt((100 * l.value_N) / applied, 3)}</td>
              <td class="muted">{ledgerMeaning(l, names)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="hint">
        Read it left to right: the applied load enters the members the plating spans to, passes across the crossings to the stiffer members, and ends at
        the boundary. Hover a band for its ledger line. The boundary column always equals the applied load (equilibrium audit AUD-01).
      </p>
    </div>
  );
}
