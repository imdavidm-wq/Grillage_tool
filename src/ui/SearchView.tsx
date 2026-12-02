// Design search tab (Stage 6): the user sets the grids; every candidate is an ordinary calculation;
// the best design is applied as a normal design and re-run (rule 8). Search results are not saved.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CalcResult } from '../engine/run';
import type { FamilyKey, ProjectInputs } from '../engine/types';
import { planeOf } from '../engine/types';
import { familyWords, FAMILIES } from '../engine/geometry';
import { fmt } from '../engine/record';
import { roundUpTo, sectionOf } from '../engine/quick';
import { searchDesigns, searchSize, type Candidate, type SearchResult, type SearchSpec } from '../engine/search';
import { Info } from './learn/Learn';

type Update = (fn: (d: ProjectInputs) => void) => void;
const MAX_EVALUATIONS = 20_000;

const parseList = (t: string) => t.split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x) && x > 0);
const secText = (s: ProjectInputs['stiffeners']['section']) => (s.type === 'T' ? `T ${s.hw_mm} × ${s.tw_mm} + ${s.bf_mm} × ${s.tf_mm}` : `FB ${s.h_mm} × ${s.t_mm}`);

export function SearchView({ inp, update, r }: { inp: ProjectInputs; update: Update; r: CalcResult }) {
  const names = familyWords(planeOf(inp.structureType));
  const qd = inp.quickDesign;
  const fams = FAMILIES.filter((f) => sectionOf(inp, f));
  const inc = qd?.increment_mm ?? 5;
  const depthOf = (f: FamilyKey) => {
    const s = sectionOf(inp, f)!;
    return s.type === 'T' ? s.hw_mm : s.h_mm;
  };
  const [tText, setTText] = useState(() => (qd ? qd.stock_mm.filter((x) => Math.abs(x - inp.plate.t_mm) <= 4).join(', ') : String(inp.plate.t_mm)));
  const [sText, setSText] = useState(() => [0.8, 0.9, 1, 1.1, 1.25].map((k) => Math.round((inp.stiffeners.spacing_mm * k) / 10) * 10).join(', '));
  const [vary, setVary] = useState<Partial<Record<FamilyKey, { on: boolean; from: number; to: number; step: number }>>>(() =>
    Object.fromEntries(
      fams.map((f) => [f, { on: f === 'stiffener' || f === 'girder', from: Math.max(qd?.min.hw_mm ?? inc, roundUpTo(depthOf(f) * 0.5, inc)), to: roundUpTo(depthOf(f) * 1.5, inc), step: f === 'stiffener' || f === 'transverse' ? inc : inc * 5 }]),
    ),
  );
  const [penalty, setPenalty] = useState(0);
  const [activeU, setActiveU] = useState(0.95);
  const [res, setRes] = useState<SearchResult | null>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  /** Same grid without the early stop (the check in docs/review/optimiser_proof.md). */
  const [full, setFull] = useState<SearchResult | null>(null);
  const cancel = useRef(false);
  useEffect(() => () => void (cancel.current = true), []);

  const spec: SearchSpec = useMemo(() => {
    const depths: SearchSpec['depths'] = {};
    for (const f of fams) {
      const v = vary[f];
      if (!v?.on || !(v.step > 0) || !(v.to >= v.from)) continue;
      const list: number[] = [];
      for (let h = v.from; h <= v.to + 1e-9 && list.length < 400; h += v.step) list.push(Math.round(h * 1000) / 1000);
      depths[f] = list;
    }
    return { plateT: parseList(tText), spacing: parseList(sText), depths, penaltyPerMember_kg: penalty, activeU };
  }, [tText, sText, vary, penalty, activeU, fams.join()]);
  const size = searchSize(inp, spec);
  const missingRatios = Object.keys(spec.depths).filter((f) => !qd?.ratios[f as FamilyKey]);

  if (!qd)
    return (
      <section class="xcard">
        <h3>Design search</h3>
        <p class="hint">The search sizes sections from your quick-design ratios. Set them up in the Explore tab first (“Start from the example set”).</p>
      </section>
    );

  const run = (prune = true) => {
    cancel.current = false;
    if (prune) setRes(null);
    setFull(null);
    setCount(0);
    setBusy(true);
    const gen = searchDesigns(inp, spec, prune);
    let n = 0;
    const step = () => {
      if (cancel.current) return setBusy(false);
      const t0 = performance.now();
      while (performance.now() - t0 < 40) {
        const it = gen.next();
        if (it.done) {
          (prune ? setRes : setFull)(it.value);
          setCount(it.value.evaluated);
          setBusy(false);
          return;
        }
        n++;
      }
      setCount(n);
      setTimeout(step, 0);
    };
    step();
  };

  return (
    <div class="explore">
      <section class="xcard" data-learn="search.setup">
        <h3>
          Design search: lightest passing design in your grid <Info id="search.setup" />
        </h3>
        <p class="hint">
          This is not an iterative optimiser, so it cannot settle in a local minimum: every combination of plate thickness, spacing and the other depths is checked with
          the ordinary calculation. The only shortcut: for each combination, the {names.stiffener.many}’ depth is tried upwards and the scan stops at the first passing
          depth, because a deeper section from your ratios is never lighter — even if a deeper one would fail again and pass again further up, it cannot be lighter. The
          result is the lightest passing design <b>in your grid</b>; designs between or outside the grid values are not claimed. Proof and tests:
          docs/review/optimiser_proof.md; use “Verify by full enumeration” to check it here. <Info id="search.proof" />
        </p>
        <div class="xgrid">
          <label>
            Plate thicknesses [mm]
            <input value={tText} onInput={(e) => setTText((e.target as HTMLInputElement).value)} />
          </label>
          <label>
            {names.stiffener.one} spacings [mm]
            <input value={sText} onInput={(e) => setSText((e.target as HTMLInputElement).value)} />
          </label>
          <label>
            <span>Penalty per member [kg] <Info id="search.penalty" /></span>
            <input type="number" value={penalty} onInput={(e) => setPenalty(Number((e.target as HTMLInputElement).value))} />
          </label>
          <label>
            <span>Report checks with U ≥ <Info id="search.activeU" /></span>
            <input type="number" step="0.01" value={activeU} onInput={(e) => setActiveU(Number((e.target as HTMLInputElement).value))} />
          </label>
        </div>
        <table class="ledger">
          <thead>
            <tr>
              <th>Vary web depth</th>
              <th>now</th>
              <th>from</th>
              <th>to</th>
              <th>step [mm]</th>
              <th>values</th>
            </tr>
          </thead>
          <tbody>
            {fams.map((f) => {
              const v = vary[f]!;
              const set = (patch: Partial<typeof v>) => setVary({ ...vary, [f]: { ...v, ...patch } });
              return (
                <tr key={f}>
                  <td>
                    <label>
                      <input type="checkbox" checked={v.on} onChange={(e) => set({ on: (e.target as HTMLInputElement).checked })} /> {names[f].one}s
                    </label>
                  </td>
                  <td class="muted">{secText(sectionOf(inp, f)!)}</td>
                  {(['from', 'to', 'step'] as const).map((k) => (
                    <td key={k}>
                      <input type="number" value={v[k]} disabled={!v.on} style={{ width: '5rem' }} onInput={(e) => set({ [k]: Number((e.target as HTMLInputElement).value) })} />
                    </td>
                  ))}
                  <td class="num">{v.on ? spec.depths[f]?.length ?? 0 : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div class="xrow">
          <span>
            {size.outer} combinations of the other variables; at most {size.worst} calculations{size.inner ? `, fewer with the ${names[size.inner].many}’ early stop` : ''}.
          </span>
          {missingRatios.length > 0 && <span class="badpill">no ratios for {missingRatios.join(', ')} (Explore tab)</span>}
          {size.worst > MAX_EVALUATIONS && <span class="badpill">grid too large (limit {MAX_EVALUATIONS}): coarsen it</span>}
          {busy ? (
            <button class="small-btn" onClick={() => (cancel.current = true)}>Stop ({count} done)</button>
          ) : (
            <>
              <button class="small-btn primary" disabled={size.worst > MAX_EVALUATIONS || missingRatios.length > 0 || r.status === 'INPUT ERROR'} onClick={() => run(true)}>
                Search
              </button>
              {res && (
                <button class="small-btn" title="Re-run the same grid with no early stop and compare the optimum" onClick={() => run(false)}>
                  Verify by full enumeration
                </button>
              )}
            </>
          )}
        </div>
      </section>
      {res && full && <FullCheck res={res} full={full} />}
      {res && <Results res={res} names={names} update={update} />}
    </div>
  );
}

/** Result of the full-enumeration check: the early stop must give the same optimum. */
function FullCheck({ res, full }: { res: SearchResult; full: SearchResult }) {
  const same =
    (res.best === null && full.best === null) ||
    (res.best !== null && full.best !== null && res.best.objective === full.best.objective && JSON.stringify(res.best.inputs) === JSON.stringify(full.best.inputs));
  return (
    <section class="xcard">
      <div class={same ? 'okbox' : 'errbox'}>
        {same ? '✔ Same optimum' : '✘ Different optimum — please report this'}: early stop {res.evaluated} calculations, full enumeration {full.evaluated} calculations
        {full.best ? ` (objective ${fmt(full.best.objective, 5)} kg/m²)` : ' (no feasible design in either)'}.
      </div>
    </section>
  );
}

function describe(c: Candidate, names: ReturnType<typeof familyWords>) {
  const parts = [`plate ${c.inputs.plate.t_mm} mm`, `spacing ${c.inputs.stiffeners.spacing_mm} mm`];
  for (const f of FAMILIES) {
    const s = sectionOf(c.inputs, f);
    if (s) parts.push(`${names[f].many} ${secText(s)}`);
  }
  return parts.join(' · ');
}

function Results({ res, names, update }: { res: SearchResult; names: ReturnType<typeof familyWords>; update: Update }) {
  const b = res.best;
  const s = res.start;
  return (
    <>
      <section class="xcard" data-learn="search.result">
        <h3>
          Result <Info id="search.result" />
        </h3>
        <p class="hint">
          {res.evaluated} calculations ({res.outer} combinations), {res.feasible} passing. {b ? 'Complete within the stated grid: no lighter passing design exists in it.' : ''}
        </p>
        {!b ? (
          <div class="errbox">No feasible design in this grid. Widen the ranges (deeper sections, thicker plate, closer spacing) or check the acceptance criteria.</div>
        ) : (
          <>
            <table class="ledger">
              <thead>
                <tr>
                  <th />
                  <th>Starting design</th>
                  <th>Best in grid</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Design</td><td class="muted">{describe(s, names)}</td><td>{describe(b, names)}</td></tr>
                <tr><td>Verdict</td><td>{s.status}</td><td>{b.status}</td></tr>
                <tr><td>Governing</td><td class="muted">{s.governing} (U {fmt(s.U, 3)})</td><td>{b.governing} (U {fmt(b.U, 3)})</td></tr>
                <tr><td>Mass</td><td class="num">{fmt(s.mass_kg, 4)} kg · {fmt(s.perArea_kg_m2, 3)} kg/m²</td><td class="num"><b>{fmt(b.mass_kg, 4)} kg · {fmt(b.perArea_kg_m2, 3)} kg/m²</b> ({fmt((100 * (b.mass_kg - s.mass_kg)) / s.mass_kg, 3)} %)</td></tr>
                <tr><td>Members</td><td class="num">{s.members}</td><td class="num">{b.members}</td></tr>
                <tr><td>Active checks (U ≥ limit)</td><td /><td class="muted">{b.active.length ? b.active.join('; ') : 'none'}</td></tr>
              </tbody>
            </table>
            <div class="xrow">
              <button class="small-btn primary" onClick={() => update((d) => Object.assign(d, structuredClone(b.inputs)))}>Apply the best design</button>
              <span class="muted">It is then recalculated as an ordinary design, with its own report; the search never reports utilisations of its own.</span>
            </div>
          </>
        )}
      </section>
      <Scatter res={res} />
    </>
  );
}

/** Mass per area against governing utilisation for every passing candidate (the Pareto view). */
function Scatter({ res }: { res: SearchResult }) {
  const pts = res.candidates.filter((c) => c.feasible);
  if (pts.length < 2) return null;
  const W = 720;
  const H = 300;
  const L = 60;
  const B = 40;
  const xs = pts.map((c) => c.U);
  const ys = pts.map((c) => c.perArea_kg_m2);
  const x0 = Math.min(...xs, res.start.U || 1) * 0.98;
  const x1 = Math.max(1, ...xs) * 1.01;
  const y0 = Math.min(...ys) * 0.97;
  const y1 = Math.max(...ys, res.start.perArea_kg_m2) * 1.03;
  const X = (u: number) => L + ((u - x0) / (x1 - x0)) * (W - L - 20);
  const Y = (m: number) => H - B - ((m - y0) / (y1 - y0)) * (H - B - 20);
  // Pareto front: lightest design for at most a given utilisation.
  const front = [...pts].sort((a, b) => a.U - b.U).reduce<Candidate[]>((acc, c) => (acc.length && c.perArea_kg_m2 >= acc[acc.length - 1]!.perArea_kg_m2 ? acc : [...acc, c]), []);
  return (
    <section class="xcard" data-learn="search.scatter">
      <h3>
        Passing designs: mass against utilisation <Info id="search.scatter" />
      </h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Mass per area against governing utilisation of the passing designs">
        <line x1={L} x2={W - 20} y1={H - B} y2={H - B} stroke="#5b6470" />
        <line x1={L} x2={L} y1={20} y2={H - B} stroke="#5b6470" />
        <text x={(L + W) / 2} y={H - 8} text-anchor="middle" font-size="11" fill="#5b6470">governing utilisation U</text>
        <text x={14} y={H / 2} text-anchor="middle" font-size="11" fill="#5b6470" transform={`rotate(-90 14 ${H / 2})`}>kg/m²</text>
        {[x0, (x0 + x1) / 2, x1].map((u) => (
          <text key={u} x={X(u)} y={H - B + 14} text-anchor="middle" font-size="10" fill="#5b6470">{fmt(u, 2)}</text>
        ))}
        {[y0, (y0 + y1) / 2, y1].map((m) => (
          <text key={m} x={L - 6} y={Y(m) + 3} text-anchor="end" font-size="10" fill="#5b6470">{fmt(m, 3)}</text>
        ))}
        {pts.map((c, i) => (
          <circle key={i} cx={X(c.U)} cy={Y(c.perArea_kg_m2)} r={4} fill="#9fb4d8" stroke="#fff" stroke-width="1">
            <title>{`${fmt(c.perArea_kg_m2, 4)} kg/m², U ${fmt(c.U, 3)}, plate ${c.t}, spacing ${c.s}, ${Object.entries(c.hw).map(([f, h]) => `${f} h_w ${h}`).join(', ')}`}</title>
          </circle>
        ))}
        <polyline points={front.map((c) => `${X(c.U)},${Y(c.perArea_kg_m2)}`).join(' ')} fill="none" stroke="#1f4e9e" stroke-width="1.5" />
        {res.best && <circle cx={X(res.best.U)} cy={Y(res.best.perArea_kg_m2)} r={7} fill="none" stroke="#1a7f37" stroke-width="2.5" />}
        {Number.isFinite(res.start.U) && (
          <g>
            <rect x={X(res.start.U) - 5} y={Y(res.start.perArea_kg_m2) - 5} width={10} height={10} fill="none" stroke="#16191d" stroke-width="2" />
          </g>
        )}
      </svg>
      <div class="legend">
        <span class="legrow"><span class="sw" style={{ background: '#9fb4d8' }} /> passing design (hover for its variables)</span>
        <span class="legrow"><span class="sw" style={{ background: '#1f4e9e', height: '2px' }} /> lightest design for a given utilisation</span>
        <span class="legrow"><span class="sw" style={{ border: '2px solid #1a7f37', background: 'none', borderRadius: '50%' }} /> best · <span class="sw" style={{ border: '2px solid #16191d', background: 'none' }} /> starting design</span>
      </div>
    </section>
  );
}
