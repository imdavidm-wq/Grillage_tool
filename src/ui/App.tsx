import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ProjectInputs } from '../engine/types';
import { runCalculation, type CalcResult, ENGINE_VERSION } from '../engine/run';
import { validateInputs } from '../engine/validate';
import { exampleInputs, exampleWithGirder, exampleMajorBulkhead, exampleMajorBulkheadThreeLevel, exampleDeckGrillage, exampleMajorBulkheadWebs, exampleParsanejadSG1, exampleMethodCheck } from '../engine/example';
import { serialiseProject, parseProject, type Baseline } from '../engine/project';
import { fmt } from '../engine/record';
import { reportBody, REPORT_CSS, methodAOrder } from '../report/report';
import { InputRail } from './InputRail';
import { exportWord } from './exportWord';
import { ExploreView, baselineSummary } from './ExploreView';
import { SearchView } from './SearchView';
import { LearnProvider, Info, Explain, Tour } from './learn/Learn';
import { DeflectionView } from './DeflectionView';
import { LoadPathDiagram } from './LoadPathDiagram';
import { EffectiveBreadthCheck } from './SectionCheck';
import { PlanView, PlanLegend, SectionView, MemberView, uColour } from './drawings';

type Tab = 'plan' | 'deflection' | 'loadpath' | 'section' | 'member' | 'explore' | 'search' | 'report';

const EXAMPLES: [string, () => ProjectInputs][] = [
  ['Minor bulkhead', exampleInputs],
  ['Minor bulkhead with girder', exampleWithGirder],
  ['Major bulkhead, two levels', exampleMajorBulkhead],
  ['Major bulkhead, three levels', exampleMajorBulkheadThreeLevel],
  ['Major bulkhead with vertical webs', exampleMajorBulkheadWebs],
  ['Deck grillage', exampleDeckGrillage],
  ['SG-1 test grillage (Parsanejad 1972)', exampleParsanejadSG1],
  ['Method check: simple panel (A = B = C)', exampleMethodCheck],
];

/** Pause after the last edit before recalculating, so half-typed numbers do not flash errors. */
const AUTO_RUN_DELAY_MS = 250;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const safeName = (s: string) => (s || 'project').replace(/[^\w.-]+/g, '_').slice(0, 60);

export function App() {
  const [inp, setInp] = useState<ProjectInputs>(exampleInputs);
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<CalcResult>(() => runCalculation(exampleInputs()));
  const [stale, setStale] = useState(false);
  const [tab, setTab] = useState<Tab>('plan');
  const [memberIx, setMemberIx] = useState(0);
  const [colourByU, setColourByU] = useState(true);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [auto, setAuto] = useState(true);
  const [learn, setLearn] = useState(false);
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const baseRes = useMemo(() => (baseline ? runCalculation(baseline.inputs) : null), [baseline]);
  const [tour, setTour] = useState(false);
  // Last result with valid inputs: drawn (greyed) under an input error so the plan never vanishes.
  const [lastValid, setLastValid] = useState<CalcResult | null>(null);
  useEffect(() => {
    if (result.status !== 'INPUT ERROR') setLastValid(result);
  }, [result]);

  const liveErrors = useMemo(() => validateInputs(inp), [inp]);
  const update = (fn: (d: ProjectInputs) => void) => {
    const d = structuredClone(inp);
    fn(d);
    setInp(d);
    setStale(true);
  };
  const run = () => {
    setResult(runCalculation(inp));
    setStale(false);
  };
  // Automatic recalculation: each run takes milliseconds, so recalculate shortly after editing stops.
  useEffect(() => {
    if (!auto || !stale) return;
    const id = setTimeout(run, AUTO_RUN_DELAY_MS);
    return () => clearTimeout(id);
  }, [inp, auto, stale]);
  const loadExample = (make: () => ProjectInputs) => {
    setInp(make());
    setNotes('');
    setStale(true);
    setMemberIx(0);
  };
  const openFile = (file: File) => {
    file.text().then((t) => {
      const r = parseProject(t);
      if (!r.ok) {
        setLoadErrors(r.errors);
        return;
      }
      setLoadErrors([]);
      setInp(r.inputs);
      setNotes(r.notes);
      setBaseline(r.baseline);
      setResult(runCalculation(r.inputs));
      setStale(false);
    });
  };

  const r = result;
  const valid = r.status === 'PASS' || r.status === 'FAIL';
  const bannerClass =
    r.status === 'INPUT ERROR' ? 'input' : r.status === 'CALCULATION INVALID' ? 'invalid' : r.status === 'FAIL' ? 'fail' : r.outsideValidatedRange ? 'warn' : 'pass';
  const member = r.members[Math.min(memberIx, r.members.length - 1)];
  const checkTypes = [...new Set(r.checks.map((c) => c.title))];

  return (
    <LearnProvider on={learn}>
      <div class="topbar">
        <h1>Grillage Tool</h1>
        <span class="tag">PRELIMINARY DESIGN TOOL – not for substantiation · v{ENGINE_VERSION}</span>
        <select aria-label="Load an example" value="" onChange={(e) => { const i = Number((e.target as HTMLSelectElement).value); const ex = EXAMPLES[i]; if (ex) loadExample(ex[1]); (e.target as HTMLSelectElement).value = ''; }}>
          <option value="">Examples…</option>
          {EXAMPLES.map(([name], i) => <option key={i} value={i}>{name}</option>)}
        </select>
        <label class="btn">
          Open…
          <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) openFile(f); (e.target as HTMLInputElement).value = ''; }} />
        </label>
        <button onClick={() => download(`${safeName(inp.title)}.grillage.json`, serialiseProject(inp, notes, new Date(), baseline), 'application/json')}>Save</button>
        <button
          onClick={() => void exportWord(r, `${safeName(inp.title)}_report.docx`)}
          disabled={stale || !(r.status === 'PASS' || r.status === 'FAIL' || r.status === 'CALCULATION INVALID')}
          title={stale ? 'Run the calculation first' : 'Calculation report as a Word document, with figures'}
          data-learn="export.word"
        >
          Export Word
        </button>
        <button onClick={() => { setTab('report'); setTimeout(() => window.print(), 50); }} disabled={stale}>Print / PDF</button>
        <label class="autorun" title="Show (i) explanations next to inputs, results and warnings">
          <input type="checkbox" checked={learn} onChange={(e) => setLearn((e.target as HTMLInputElement).checked)} /> Learn
        </label>
        <button onClick={() => { setLearn(true); setTour(true); }} title="Guided tour of the tool">Tour</button>
        <label class="autorun" title="Recalculate automatically shortly after each change">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto((e.target as HTMLInputElement).checked)} /> Auto
        </label>
        <button class="primary" onClick={run} disabled={auto && !stale}>{auto ? (stale ? 'Updating…' : 'Up to date') : 'Run ▶'}</button>
      </div>
      {loadErrors.length > 0 && (
        <div class="errbox" style={{ margin: '.8rem .8rem 0' }}>
          <b>Project file not loaded</b> (nothing was changed):
          <ul class="list">{loadErrors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          <button class="small-btn" onClick={() => setLoadErrors([])}>dismiss</button>
        </div>
      )}
      <div class="layout">
        <InputRail inp={inp} update={update} errors={liveErrors} />
        <div class="card main">
          <div class="tabs">
            {(['plan', 'deflection', 'loadpath', 'section', 'member', 'explore', 'search', 'report'] as Tab[]).map((t) => (
              <button key={t} class={tab === t ? 'on' : ''} onClick={() => setTab(t)} data-learn={`tab.${t}`}>
                {{ plan: 'Plan', deflection: 'Deflection', loadpath: 'Load path', section: 'Cross-section & b_e', member: 'Member diagrams', explore: 'Explore', search: 'Design search', report: 'Calculation report' }[t]}
                <Info id={`tab.${t}`} />
              </button>
            ))}
            {(tab === 'section' || tab === 'member') && r.members.length > 1 && (
              <select style={{ marginLeft: 'auto' }} value={memberIx} onChange={(e) => setMemberIx(Number((e.target as HTMLSelectElement).value))}>
                {r.members.map((m, i) => <option key={i} value={i}>{m.name}</option>)}
              </select>
            )}
            {tab === 'plan' && (
              <label style={{ marginLeft: 'auto', fontSize: '.8rem', alignSelf: 'center' }}>
                <input type="checkbox" checked={colourByU} onChange={(e) => setColourByU((e.target as HTMLInputElement).checked)} /> colour by utilisation
              </label>
            )}
          </div>
          <div class="view">
            {stale && !auto && <div class="hint noprint" style={{ marginBottom: '.5rem' }}>Inputs changed since the last run: results shown are for the previous inputs. Press Run.</div>}
            {r.status === 'INPUT ERROR' ? (
              <div class="errbox">
                <b>INPUT ERROR</b>: no results are produced until these are fixed.
                <ul class="list">{r.inputErrors.map((e, i) => <li key={i}><code>{e.field}</code>: {e.message}</li>)}</ul>
                {lastValid && tab === 'plan' && (
                  <div class="previous">
                    <div class="muted" style={{ fontSize: '.8rem', margin: '.6rem 0 .3rem' }}>Plan for the previous valid inputs (not current; for orientation only):</div>
                    <PlanView r={lastValid} colourByU={false} />
                  </div>
                )}
              </div>
            ) : tab === 'plan' ? (
              <>
                <PlanView r={r} colourByU={colourByU} />
                <PlanLegend r={r} />
              </>
            ) : tab === 'deflection' ? (
              <DeflectionView r={r} />
            ) : tab === 'loadpath' ? (
              <>
                <LoadPathDiagram r={r} />
                <LoadPath r={r} />
              </>
            ) : tab === 'section' && member ? (
              <>
                <EffectiveBreadthCheck r={r} m={member} />
                <h4 style={{ margin: '1rem 0 .3rem' }}>Composite section used in the calculation</h4>
                <SectionView m={member} />
              </>
            ) : tab === 'member' && member ? (
              <MemberView m={member} />
            ) : tab === 'explore' ? (
              <ExploreView inp={inp} update={update} r={r} baseline={baseline} setBaseline={setBaseline} />
            ) : tab === 'search' ? (
              <SearchView inp={inp} update={update} r={r} />
            ) : tab === 'report' ? (
              <div class="reportview">
                <style>{REPORT_CSS}</style>
                <div class="report" dangerouslySetInnerHTML={{ __html: reportBody(r, new Date()) }} />
              </div>
            ) : null}
          </div>
        </div>
        <div class="card status">
          <div class={`banner ${bannerClass}${stale ? ' stale' : ''}`} data-learn="verdict">
            {r.verdict} <Info id="verdict" />
          </div>
          {r.governing && (
            <div class="kv">
              <span class="muted">Governing</span>
              <span><b>{r.governing.title}</b> on {r.governing.target}</span>
              <span>U = <b>{fmt(r.governing.U, 3)}</b> ({fmt(r.governing.demand, 3)} / {fmt(r.governing.capacity, 3)} {r.governing.unit})</span>
            </div>
          )}
          {valid && (
            <div style={{ display: 'grid', gap: '.3rem' }}>
              <span class="muted" style={{ fontSize: '.8rem' }}>Highest utilisation by check</span>
              {checkTypes.map((t) => {
                const U = Math.max(...r.checks.filter((c) => c.title === t).map((c) => c.U));
                return (
                  <div class="bar" key={t}>
                    <span>{t}</span>
                    <span class="track">
                      <span class="fill" style={{ width: `${Math.min(U, 1.5) / 1.5 * 100}%`, background: uColour(U) }} />
                      <span class="lim" style={{ left: `${100 / 1.5}%` }} />
                    </span>
                    <span style={{ textAlign: 'right', color: U > 1 ? 'var(--fail)' : undefined }}>{fmt(U, 2)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {r.audits.length > 0 && (
            <div class="kv" data-learn="audits">
              <span class="muted">Audits <Info id="audits" /></span>
              <span>{r.audits.every((a) => a.pass) ? `✔ ${r.audits.length}/${r.audits.length} pass` : `✘ ${r.audits.filter((a) => !a.pass).length} failed: calculation invalid`}</span>
            </div>
          )}
          {r.warnings.length > 0 && (
            <div class="kv" data-learn="warnings">
              <span class="muted">Warnings</span>
              <ul class="list">
                {r.warnings.map((w, i) => (
                  <li key={i}>
                    <b>{w.kind === 'applicability' ? '⚠' : 'ℹ'} {w.id}</b> <Info id={w.id} /> {w.target}: {w.message}
                    <Explain id={w.id} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {valid && (
            <div class="kv">
              <span class="muted">Mass <Info id="mass" /></span>
              <span>{fmt(r.mass.total_kg, 3)} kg ({fmt(r.mass.perArea_kg_m2, 3)} kg/m²)</span>
              <span class="muted">
                plate {fmt(r.mass.plate_kg, 3)} kg · {r.layout?.names.stiffener.many} {fmt(r.mass.stiffeners_kg, 3)} kg
                {r.mass.transverses_kg > 0 ? ` · transverse stiffeners ${fmt(r.mass.transverses_kg, 3)} kg` : ''}
                {r.mass.girders_kg > 0 ? ` · ${r.layout?.names.girder.many} ${fmt(r.mass.girders_kg, 3)} kg` : ''}
              </span>
              {baseRes && valid && (
                <span>
                  vs baseline: mass {fmt((100 * (r.mass.total_kg - baseRes.mass.total_kg)) / baseRes.mass.total_kg, 3)} %, U {fmt(baselineSummary(baseRes).U, 3)} → {fmt(r.governing?.U ?? NaN, 3)}
                </span>
              )}
              <span class="muted" style={{ fontSize: '.75rem' }}>Quick sizing, sensitivity and baseline comparison: Explore tab. Automatic search for the lightest passing design: Design search tab.</span>
            </div>
          )}
          {r.sensitivity?.governing && (
            <div class="kv">
              <span class="muted">Sensitivity: b_e = s/2 <Info id="sensitivity" /></span>
              <span>{r.sensitivity.governing.title} on {r.sensitivity.governing.target}: U = {fmt(r.sensitivity.governing.U, 3)}</span>
            </div>
          )}
          <label class="kv">
            <span class="muted">Project notes (saved in the project file)</span>
            <textarea rows={3} value={notes} onInput={(e) => setNotes((e.target as HTMLTextAreaElement).value)} />
          </label>
        </div>
      </div>
      <div class="footer">
        Runs entirely in this browser; nothing is sent anywhere. Project files are saved to and opened from your own computer. Calculation basis and
        verification: docs/proposal in the repository.
      </div>
      {tour && <Tour onClose={() => setTour(false)} setTab={(t) => setTab(t as Tab)} />}
    </LearnProvider>
  );
}

function LoadPath({ r }: { r: CalcResult }) {
  if (!(r.status === 'PASS' || r.status === 'FAIL' || r.status === 'CALCULATION INVALID')) return null;
  const aud = r.audits.filter((a) => a.id === 'AUD-01' || a.id === 'AUD-02');
  return (
    <div style={{ display: 'grid', gridTemplateColumns: r.comparison ? '1fr 1fr' : '1fr', gap: '1rem', marginTop: '.6rem' }}>
      <div class="kv">
        <b>Load path ledger{r.comparison ? ' (Method B, coupled)' : ''}</b>
        {r.ledger.map((l, i) => (
          <span key={i}>
            {l.label}: <b>{fmt(l.value_N / 1000, 4)} kN</b>
          </span>
        ))}
        <span>Closure: {aud.every((a) => a.pass) ? `✔ ${aud.length} equilibrium audit${aud.length > 1 ? 's' : ''} pass` : '✘ an equilibrium audit fails'}</span>
      </div>
      {r.comparison && (
        <div class="kv">
          <b>Method A order and supports <Info id="methodAB" /></b>
          <span>
            Method A order ({r.comparison.orderBasis === 'stiffness' ? 'by stiffness' : 'by member type'}): {methodAOrder(r.comparison.groups, r.layout!.names)} → boundary
          </span>
          <span class="muted">
            Stiffness k = c·EI/L³: {r.comparison.ranking.map((k) => `${r.layout!.names[k.family].many} ${fmt(k.k_N_per_mm, 3)} N/mm`).join(' < ')}
          </span>
          {r.comparison.girderLoads.map((g) => (
            <span key={g.girder}>
              {g.girder} load from stiffeners: A {fmt(g.A / 1000, 4)} kN · B {fmt(g.B / 1000, 4)} kN{g.A !== 0 ? ` (${fmt(g.B / g.A, 3)}×)` : ""}
            </span>
          ))}
          {r.comparison.eta && (
            <>
              <span class="muted">
                η = K/ΣK estimate (EQ-20, comparison only) <Info id="eta" />
              </span>
              {r.comparison.eta.families.map((f, i) => (
                <span key={f}>
                  {r.layout?.names[f].many}: η {fmt(r.comparison!.eta!.result.eta[i]!, 3)} · Method B share {fmt(r.comparison!.eta!.shareB[i]!, 3)}
                </span>
              ))}
            </>
          )}
          <span class="muted">Verdict uses Method B. Girder/stiffener deflection ratio {fmt(r.comparison.supportFlexibility, 2)}.</span>
        </div>
      )}
      {r.methods && <MethodsTable r={r} />}
    </div>
  );
}

/** Methods C, A and B side by side (feedback round 2). */
function MethodsTable({ r }: { r: CalcResult }) {
  const m = r.methods!;
  const closes = r.audits.find((a) => a.id === 'AUD-10')?.pass;
  const diff = (a: number, b: number) => (b > 0 ? `${a >= b ? '+' : '−'}${fmt(Math.abs(100 * (a / b - 1)), 2)} %` : '—');
  return (
    <div style={{ gridColumn: '1 / -1' }} data-learn="methods">
      <b>
        Maximum utilisation by method <Info id="methodAB" />
      </b>
      <div class="hint">
        <b>C</b> hand check: each member alone, simply supported between its supports, loaded by the area it supports <Info id="methodC" /> · <b>A</b> series:
        continuous members on rigid supports, level by level · <b>B</b> coupled grid: everything deflects together (the verdict). On a simple panel all three agree;
        where they differ, the difference is what continuity and support flexibility are worth.
      </div>
      <table class="ledger">
        <thead>
          <tr>
            <th>Member</th>
            <th>C hand check</th>
            <th>A series</th>
            <th>B coupled (verdict)</th>
            <th>C vs B</th>
            <th>C spans (mm)</th>
          </tr>
        </thead>
        <tbody>
          {m.rows.map((row) => (
            <tr key={row.member}>
              <td>{row.member}</td>
              <td class="num">{fmt(row.UC, 3)}</td>
              <td class="num">{fmt(row.UA, 3)}</td>
              <td class="num">
                <b>{fmt(row.UB, 3)}</b>
              </td>
              <td class="num">{diff(row.UC, row.UB)}</td>
              <td class="muted">{row.spansC.map((x) => Math.round(x)).join(' + ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div class="hint">
        Method C closure: boundary reactions {fmt(m.cToBoundary_N / 1000, 4)} kN + outboard strips {fmt(m.edge_N / 1000, 4)} kN = applied {fmt(m.applied_N / 1000, 4)} kN{' '}
        {closes ? '✔ (AUD-10)' : '✘ (AUD-10 fails)'}.
      </div>
    </div>
  );
}
