// Explore tab (Stage 5): quick design from ratios, "find h_w", one-at-a-time sensitivity and a
// saved baseline to compare with. Every number shown comes from an ordinary runCalculation
// (rule 8); this tab only proposes inputs.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CalcResult } from '../engine/run';
import { runCalculation } from '../engine/run';
import type { FamilyKey, ProjectInputs, QuickDesignInput, RatioSet } from '../engine/types';
import { planeOf } from '../engine/types';
import { familyWords, FAMILIES } from '../engine/geometry';
import { fmt } from '../engine/record';
import { exampleQuickDesign } from '../engine/example';
import { evaluateCandidate, scanDepth, sensitivity, sectionOf, validateQuickDesign, withSection, type ScanResult, type ScanRow } from '../engine/quick';
import type { Baseline } from '../engine/project';
import { Info } from './learn/Learn';

type Update = (fn: (d: ProjectInputs) => void) => void;

const secText = (s: { type: string; hw_mm?: number; tw_mm?: number; bf_mm?: number; tf_mm?: number; h_mm?: number; t_mm?: number }) =>
  s.type === 'T' ? `T ${s.hw_mm} × ${s.tw_mm} + ${s.bf_mm} × ${s.tf_mm}` : `FB ${s.h_mm} × ${s.t_mm}`;

export function ExploreView({ inp, update, r, baseline, setBaseline }: { inp: ProjectInputs; update: Update; r: CalcResult; baseline: Baseline | null; setBaseline: (b: Baseline | null) => void }) {
  return (
    <div class="explore">
      <QuickDesign inp={inp} update={update} />
      <Sensitivity inp={inp} r={r} />
      <BaselinePanel inp={inp} r={r} baseline={baseline} setBaseline={setBaseline} />
    </div>
  );
}

// ---- Quick design ------------------------------------------------------------------------------
function QuickDesign({ inp, update }: { inp: ProjectInputs; update: Update }) {
  const names = familyWords(planeOf(inp.structureType));
  const fams = FAMILIES.filter((f) => sectionOf(inp, f));
  const [fam, setFam] = useState<FamilyKey>('stiffener');
  const family = fams.includes(fam) ? fam : 'stiffener';
  const qd = inp.quickDesign;
  if (!qd)
    return (
      <section class="xcard" data-learn="explore.quick">
        <h3>Quick design from ratios <Info id="explore.quick" /></h3>
        <p class="hint">This project has no quick-design settings yet (projects from before Stage 5). Start from the example set and replace every value with your own.</p>
        <button class="small-btn primary" onClick={() => update((d) => void (d.quickDesign = exampleQuickDesign()))}>Start from the example set</button>
      </section>
    );
  const errs = validateQuickDesign(qd);
  const ratio = qd.ratios[family];
  const cur = sectionOf(inp, family)!;
  const curH = cur.type === 'T' ? cur.hw_mm : cur.h_mm;
  const setQ = (fn: (q: QuickDesignInput) => void) => update((d) => fn(d.quickDesign!));
  return (
    <section class="xcard" data-learn="explore.quick">
      <h3>Quick design from ratios <Info id="explore.quick" /></h3>
      <p class="hint">
        Proportions, stock list, increment and minimums are <b>your</b> inputs (EQ-Q1/Q2). The starting values are an invented example, not design rules. Saved with the project.
      </p>
      <div class="xrow">
        <label>
          Family{' '}
          <select value={family} onChange={(e) => setFam((e.target as HTMLSelectElement).value as FamilyKey)}>
            {fams.map((f) => (
              <option key={f} value={f}>{names[f].one}s</option>
            ))}
          </select>
        </label>
        <span class="muted">now {secText(cur)}</span>
      </div>
      <RatioEditor r={ratio} onChange={(nr) => setQ((q) => void (q.ratios[family] = nr))} />
      <div class="xgrid">
        <label>
          Stock thicknesses [mm]
          <input value={qd.stock_mm.join(', ')} onChange={(e) => setQ((q) => void (q.stock_mm = (e.target as HTMLInputElement).value.split(',').map((x) => Number(x.trim())).filter((x) => x > 0)))} />
        </label>
        <label>
          Increment [mm]
          <input type="number" value={qd.increment_mm} onInput={(e) => setQ((q) => void (q.increment_mm = Number((e.target as HTMLInputElement).value)))} />
        </label>
        <label>
          Min thickness [mm]
          <input type="number" value={qd.min.t_mm} onInput={(e) => setQ((q) => void (q.min.t_mm = Number((e.target as HTMLInputElement).value)))} />
        </label>
        <label>
          Min depth [mm]
          <input type="number" value={qd.min.hw_mm} onInput={(e) => setQ((q) => void (q.min.hw_mm = Number((e.target as HTMLInputElement).value)))} />
        </label>
        <label>
          Min flange width [mm]
          <input type="number" value={qd.min.bf_mm} onInput={(e) => setQ((q) => void (q.min.bf_mm = Number((e.target as HTMLInputElement).value)))} />
        </label>
      </div>
      {errs.length > 0 && <div class="errbox">{errs.join(' ')}</div>}
      {ratio && errs.length === 0 && <TrySize inp={inp} update={update} family={family} ratio={ratio} qd={qd} startH={curH} />}
      {ratio && errs.length === 0 && <FindDepth key={family} inp={inp} update={update} family={family} ratio={ratio} qd={qd} />}
      {!ratio && <p class="hint">No ratio set for this family yet: choose T or flat bar above.</p>}
    </section>
  );
}

function RatioEditor({ r, onChange }: { r: RatioSet | undefined; onChange: (r: RatioSet) => void }) {
  const num = (label: string, v: number, set: (x: number) => void) => (
    <label>
      {label}
      <input type="number" step="0.005" value={v} onInput={(e) => set(Number((e.target as HTMLInputElement).value))} />
    </label>
  );
  return (
    <div class="xgrid">
      <label>
        Section
        <select value={r?.type ?? ''} onChange={(e) => onChange((e.target as HTMLSelectElement).value === 'flat' ? { type: 'flat', t: 0.08 } : { type: 'T', tw: 0.06, bf: 0.45, tf: 0.08 })}>
          {!r && <option value="">—</option>}
          <option value="T">T (web + flange)</option>
          <option value="flat">Flat bar</option>
        </select>
      </label>
      {r?.type === 'T' && (
        <>
          {num('t_w / h_w', r.tw, (x) => onChange({ ...r, tw: x }))}
          {num('b_f / h_w', r.bf, (x) => onChange({ ...r, bf: x }))}
          {num('t_f / h_w', r.tf, (x) => onChange({ ...r, tf: x }))}
        </>
      )}
      {r?.type === 'flat' && num('t / h', r.t, (x) => onChange({ ...r, t: x }))}
    </div>
  );
}

function applySection(update: Update, family: FamilyKey, row: ScanRow) {
  update((d) => {
    const s = row.gen.section;
    if (family === 'stiffener') d.stiffeners.section = s;
    else if (family === 'girder') d.girders!.section = s;
    else if (family === 'transverse') d.transverses!.section = s;
    else d.vgirders!.section = s;
    d.quickDesign!.applied[family] = { hw_mm: row.h, raw: row.gen.raw, section: s };
  });
}

function TrySize({ inp, update, family, ratio, qd, startH }: { inp: ProjectInputs; update: Update; family: FamilyKey; ratio: RatioSet; qd: QuickDesignInput; startH: number }) {
  const [h, setH] = useState(startH);
  const row = useMemo(() => (h > 0 ? evaluateCandidate(inp, family, h, ratio, qd) : null), [inp, family, ratio, qd, h]);
  return (
    <div class="xsub">
      <div class="xrow">
        <label>
          Try depth h [mm] <input type="number" value={h} onInput={(e) => setH(Number((e.target as HTMLInputElement).value))} style={{ width: '6rem' }} />
        </label>
        {row && (
          <>
            <b>{secText(row.gen.section)}</b>
            <span class={row.feasible ? 'okpill' : 'badpill'}>{row.status}{row.gen.outOfStock ? ' · out of stock' : ''} · U {fmt(row.U, 3)}</span>
            <span class="muted">{fmt(row.massPerArea, 3)} kg/m²</span>
            <button class="small-btn primary" onClick={() => applySection(update, family, row)}>Apply to design</button>
          </>
        )}
      </div>
      {row && row.gen.log.length > 0 && <div class="hint">Rounding: {row.gen.log.join('; ')}.</div>}
      {row && <div class="hint">Governing: {row.governing}.</div>}
    </div>
  );
}

function FindDepth({ inp, update, family, ratio, qd }: { inp: ProjectInputs; update: Update; family: FamilyKey; ratio: RatioSet; qd: QuickDesignInput }) {
  const [from, setFrom] = useState(qd.min.hw_mm || qd.increment_mm);
  const [to, setTo] = useState(1000);
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [res, setRes] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const cancel = useRef(false);
  useEffect(() => () => void (cancel.current = true), []);
  const start = () => {
    cancel.current = false;
    setRows([]);
    setRes(null);
    setBusy(true);
    const gen = scanDepth((h) => evaluateCandidate(inp, family, h, ratio, qd), from, to, qd.increment_mm, 5);
    const acc: ScanRow[] = [];
    const step = () => {
      if (cancel.current) return setBusy(false);
      const t0 = performance.now();
      while (performance.now() - t0 < 30) {
        const it = gen.next();
        if (it.done) {
          setRows([...acc]);
          setRes(it.value);
          setBusy(false);
          return;
        }
        acc.push(it.value);
      }
      setRows([...acc]);
      setTimeout(step, 0);
    };
    step();
  };
  const show = res ? res.rows.filter((x) => x.h >= (res.first ? res.first.h - 2 * qd.increment_mm : 0)) : rows.slice(-8);
  return (
    <div class="xsub" data-learn="explore.find">
      <div class="xrow">
        <b>Find h_w</b> <Info id="explore.find" />
        <label>
          from <input type="number" value={from} onInput={(e) => setFrom(Number((e.target as HTMLInputElement).value))} style={{ width: '5rem' }} />
        </label>
        <label>
          to <input type="number" value={to} onInput={(e) => setTo(Number((e.target as HTMLInputElement).value))} style={{ width: '5rem' }} /> mm
        </label>
        {busy ? (
          <button class="small-btn" onClick={() => (cancel.current = true)}>Stop ({rows.length} tried)</button>
        ) : (
          <button class="small-btn primary" onClick={start}>Search</button>
        )}
      </div>
      <div class="hint">
        Steps the depth up in {qd.increment_mm} mm increments with these ratios, everything else fixed, until the whole design passes; then 5 more steps to check that bigger
        stays feasible. Each step is an ordinary calculation.
      </div>
      {res && !res.first && <div class="errbox">No depth in this range makes the design pass with these ratios. The governing check at the deepest depth tried: {res.rows.at(-1)?.governing}.</div>}
      {res?.first && (
        <div class="okbox">
          First passing depth: <b>{secText(res.first.gen.section)}</b>, U = {fmt(res.first.U, 3)} ({res.first.governing}), {fmt(res.first.massPerArea, 3)} kg/m².{' '}
          {res.nonMonotone.length ? <b>Not monotone: deeper sections fail again at h = {res.nonMonotone.map((x) => x.h).join(', ')} mm.</b> : 'Monotone over the next 5 steps.'}{' '}
          {res.first === res.rows[0] && (
            <b>It already passes at the start of the range, so the result is set by your start depth or minimums, not by strength: lower them to see how small it could go (and check web and flange slenderness, which is not assessed here). </b>
          )}
          <button class="small-btn primary" onClick={() => applySection(update, family, res.first!)}>Apply</button>
        </div>
      )}
      {show.length > 0 && (
        <table class="ledger">
          <thead>
            <tr>
              <th>h</th>
              <th>Section</th>
              <th>Status</th>
              <th>U</th>
              <th>kg/m²</th>
              <th>Governing</th>
            </tr>
          </thead>
          <tbody>
            {show.map((x) => (
              <tr key={x.h} class={res?.first === x ? 'first' : ''}>
                <td class="num">{x.h}</td>
                <td>{secText(x.gen.section)}</td>
                <td>{x.gen.outOfStock ? 'out of stock' : x.status}</td>
                <td class="num">{fmt(x.U, 3)}</td>
                <td class="num">{fmt(x.massPerArea, 3)}</td>
                <td class="muted">{x.governing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---- Sensitivity ------------------------------------------------------------------------------
function Sensitivity({ inp, r }: { inp: ProjectInputs; r: CalcResult }) {
  const valid = r.status === 'PASS' || r.status === 'FAIL';
  const s = useMemo(() => (valid ? sensitivity(inp) : null), [inp, valid]);
  if (!s) return null;
  const rows = [...s.rows].sort((a, b) => spread(b, s.base) - spread(a, s.base));
  const vals = rows.flatMap((x) => [x.minus, x.plus]).filter(Number.isFinite);
  const lo = Math.min(s.base, ...vals);
  const hi = Math.max(s.base, ...vals);
  const W = 720;
  const labelW = 210;
  const rowH = 26;
  const H = rows.length * rowH + 40;
  const X = (u: number) => labelW + ((u - lo) / Math.max(hi - lo, 1e-9)) * (W - labelW - 70);
  return (
    <section class="xcard" data-learn="explore.sens">
      <h3>Sensitivity: ±10 % one at a time <Info id="explore.sens" /></h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sensitivity of the governing utilisation">
        <line x1={X(s.base)} x2={X(s.base)} y1={18} y2={H - 14} stroke="#16191d" stroke-width="1.5" />
        <text x={X(s.base)} y={12} text-anchor="middle" font-size="11">base U {fmt(s.base, 3)}</text>
        {s.base <= 1 && 1 <= hi && (
          <>
            <line x1={X(1)} x2={X(1)} y1={18} y2={H - 14} stroke="#b42318" stroke-dasharray="4 3" />
            <text x={X(1)} y={H - 2} text-anchor="middle" font-size="10" fill="#b42318">U = 1</text>
          </>
        )}
        {rows.map((x, i) => {
          const y = 24 + i * rowH;
          const bar = (u: number, col: string, tag: string) =>
            Number.isFinite(u) ? (
              <g>
                <rect x={Math.min(X(u), X(s.base))} y={y + (tag === '−' ? 2 : 11)} width={Math.max(2, Math.abs(X(u) - X(s.base)))} height={8} rx="2" fill={col}>
                  <title>{`${x.label} ${tag}10 %: U = ${fmt(u, 4)}`}</title>
                </rect>
                <text x={Math.max(X(u), X(s.base)) + 4} y={y + (tag === '−' ? 9 : 18)} font-size="10" fill="#5b6470">{fmt(u, 3)}</text>
              </g>
            ) : (
              <text x={X(s.base) + 4} y={y + (tag === '−' ? 9 : 18)} font-size="10" fill="#9a6700">{tag}10 % not a valid design</text>
            );
          return (
            <g key={x.key}>
              <text x={labelW - 8} y={y + 14} text-anchor="end" font-size="11.5">{x.label}</text>
              {bar(x.minus, '#9fb4d8', '−')}
              {bar(x.plus, '#1f4e9e', '+')}
            </g>
          );
        })}
      </svg>
      <div class="legend">
        <span class="legrow"><span class="sw" style={{ background: '#9fb4d8' }} /> −10 %</span>
        <span class="legrow"><span class="sw" style={{ background: '#1f4e9e' }} /> +10 %</span>
        <span class="muted">Governing utilisation after changing one input by ±10 % with everything else fixed, most influential first. Each bar is a full calculation.</span>
      </div>
    </section>
  );
}
const spread = (x: { minus: number; plus: number }, base: number) => Math.max(Math.abs((Number.isFinite(x.minus) ? x.minus : base) - base), Math.abs((Number.isFinite(x.plus) ? x.plus : base) - base));

// ---- Baseline ---------------------------------------------------------------------------------
export function baselineSummary(r: CalcResult) {
  const valid = r.status === 'PASS' || r.status === 'FAIL';
  return {
    verdict: r.verdict,
    U: valid ? r.governing?.U ?? NaN : NaN,
    gov: r.governing ? `${r.governing.title} on ${r.governing.target}` : '—',
    mass: r.mass.total_kg,
    perArea: r.mass.perArea_kg_m2,
    defl: valid ? Math.max(0, ...r.members.map((m) => Math.abs(m.sol.vmax.value))) : NaN,
  };
}

function BaselinePanel({ inp, r, baseline, setBaseline }: { inp: ProjectInputs; r: CalcResult; baseline: Baseline | null; setBaseline: (b: Baseline | null) => void }) {
  const br = useMemo(() => (baseline ? runCalculation(baseline.inputs) : null), [baseline]);
  const cur = baselineSummary(r);
  const base = br ? baselineSummary(br) : null;
  const pct = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? `${a >= b ? '+' : '−'}${fmt(Math.abs((100 * (a - b)) / b), 3)} %` : '—');
  return (
    <section class="xcard" data-learn="explore.baseline">
      <h3>Compare with a baseline <Info id="explore.baseline" /></h3>
      <div class="xrow">
        <button class="small-btn primary" onClick={() => setBaseline({ label: inp.title || 'Baseline', savedAt: new Date().toISOString(), inputs: structuredClone(inp) })}>
          {baseline ? 'Replace baseline with the current design' : 'Set the current design as baseline'}
        </button>
        {baseline && <button class="small-btn" onClick={() => setBaseline(null)}>Clear baseline</button>}
        {baseline && <span class="muted">Baseline “{baseline.label}”, saved {baseline.savedAt.slice(0, 16).replace('T', ' ')}; it is stored in the project file.</span>}
      </div>
      {base && (
        <table class="ledger">
          <thead>
            <tr>
              <th />
              <th>Baseline</th>
              <th>Current</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Verdict</td><td>{base.verdict}</td><td>{cur.verdict}</td><td /></tr>
            <tr><td>Governing U</td><td class="num">{fmt(base.U, 3)}</td><td class="num">{fmt(cur.U, 3)}</td><td class="num">{pct(cur.U, base.U)}</td></tr>
            <tr><td>Governing check</td><td class="muted">{base.gov}</td><td class="muted">{cur.gov}</td><td /></tr>
            <tr><td>Mass</td><td class="num">{fmt(base.mass, 4)} kg</td><td class="num">{fmt(cur.mass, 4)} kg</td><td class="num">{pct(cur.mass, base.mass)}</td></tr>
            <tr><td>Mass per area</td><td class="num">{fmt(base.perArea, 3)} kg/m²</td><td class="num">{fmt(cur.perArea, 3)} kg/m²</td><td class="num">{pct(cur.perArea, base.perArea)}</td></tr>
            <tr><td>Largest member deflection</td><td class="num">{fmt(base.defl, 3)} mm</td><td class="num">{fmt(cur.defl, 3)} mm</td><td class="num">{pct(cur.defl, base.defl)}</td></tr>
          </tbody>
        </table>
      )}
    </section>
  );
}
