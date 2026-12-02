// Stepped input form (01 §12). Values are edited in place on a cloned input object;
// the calculation runs only when the user presses Run (01 §11).
import { planeOf, type ProjectInputs, type MemberLoadInput, type SectionInput, type StructureType } from '../engine/types';
import { SLIVER_FRACTION, type InputError } from '../engine/validate';
import { useEffect, useState } from 'preact/hooks';
import { parsePositions } from './positions';
import { buildLayout, stiffenerPositions, transverseBays, familyWords, type Layout } from '../engine/geometry';
import { Info } from './learn/Learn';

/** Layout for hints and default load positions only; the calculation builds its own. */
function tryLayout(inp: ProjectInputs): Layout | null {
  try {
    return buildLayout(inp);
  } catch {
    return null;
  }
}

type Update = (fn: (d: ProjectInputs) => void) => void;

function Num(props: { label: string; value: number | null | undefined; unit?: string; onChange: (v: number) => void; field?: string; errors: InputError[]; step?: string }) {
  const bad = props.field ? props.errors.some((e) => e.field === props.field || e.field.startsWith(props.field + '.')) : false;
  return (
    <label class="field">
      <span>
        {props.label} {props.unit && <span class="unit">[{props.unit}]</span>} {props.field && <Info id={`field.${props.field}`} />}
      </span>
      <input
        type="number"
        step={props.step ?? 'any'}
        class={bad ? 'bad' : ''}
        value={props.value === null || props.value === undefined || Number.isNaN(props.value) ? '' : String(props.value)}
        onInput={(e) => {
          const t = (e.target as HTMLInputElement).value;
          props.onChange(t.trim() === '' ? NaN : Number(t));
        }}
      />
    </label>
  );
}

/** Comma-separated position list. The text is kept as typed; the model is updated whenever the text
 *  parses (empty entries ignored), so a half-typed list never blanks the plan. */
function PositionsField(props: { label: string; field: string; values: number[]; errors: InputError[]; onChange: (v: number[]) => void }) {
  const joined = props.values.join(', ');
  const [text, setText] = useState(joined);
  const [focused, setFocused] = useState(false);
  // Follow outside changes (structure type reset, file load) when the field is not being edited.
  useEffect(() => {
    if (!focused) setText(joined);
  }, [joined, focused]);
  const parsed = parsePositions(text);
  const bad = !parsed.ok || props.errors.some((x) => x.field.startsWith(props.field));
  return (
    <label class="field">
      <span>
        {props.label} <span class="unit">[mm, comma-separated]</span> <Info id={`field.${props.field}`} />
      </span>
      <input
        class={bad ? 'bad' : ''}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onInput={(e) => {
          const t = (e.target as HTMLInputElement).value;
          setText(t);
          const p = parsePositions(t);
          if (p.ok && p.values.length && p.values.join(', ') !== joined) props.onChange(p.values);
        }}
      />
      {!parsed.ok && <span class="hint" style={{ color: 'var(--fail)' }}>“{parsed.bad}” is not a number; the plan keeps the last valid list.</span>}
    </label>
  );
}

function Sel<T extends string>(props: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; learn?: string }) {
  return (
    <label class="field">
      <span>
        {props.label} {props.learn && <Info id={props.learn} />}
      </span>
      <select value={props.value} onChange={(e) => props.onChange((e.target as HTMLSelectElement).value as T)}>
        {props.options.map(([v, t]) => (
          <option value={v} key={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

export type Section = 'structure' | 'stiffeners' | 'transverses' | 'girders' | 'vgirders' | 'material' | 'loadpath' | 'loads' | 'criteria';

/** The input fields of one section; the rail (InputRail.tsx) places the sections in dialogs. */
export function InputSection({ inp, update, errors, section }: { inp: ProjectInputs; update: Update; errors: InputError[]; section: Section }) {
  const sec = inp.stiffeners.section;
  const lay = tryLayout(inp);
  const n = lay ? lay.stiffeners.length : stiffenerPositions(inp).length;
  const bd = inp.boundary;
  const circle = bd.shape === 'circle';
  const setSection = (s: SectionInput) => update((d) => void (d.stiffeners.section = s));
  const setType = (t: StructureType) =>
    update((d) => {
      if (t === d.structureType) return;
      d.structureType = t;
      // Minor bulkhead and deck share the rectangle: only member names change. Switching to or from
      // the circle resets the boundary and everything positioned on it.
      const toCircle = t === 'majorBulkhead';
      if (toCircle === (d.boundary.shape === 'circle')) return;
      d.boundary = toCircle ? { shape: 'circle', radius_mm: 3500, stiffenerOnCentreline: true } : { shape: 'rectangle', width_mm: 3000, span_mm: 2000 };
      d.memberLoads = [];
      d.girderLoads = [];
      d.plateLoads = [];
      if (d.girders) d.girders.positions_mm = toCircle ? [-1200, 1200] : [1000];
      if (d.vgirders) d.vgirders.positions_mm = toCircle ? [-1800, 1800] : [1500];
    });
  /** Span of stiffener k (or girder g) for default load positions; NaN if the layout is not available. */
  const stiffSpan = (d: ProjectInputs, k: number) => tryLayout(d)?.stiffeners[k - 1]?.span ?? NaN;
  const girdSpan = (d: ProjectInputs, g: number) => tryLayout(d)?.girders[g - 1]?.span ?? NaN;
  const midStiffener = lay ? Math.ceil(lay.stiffeners.length / 2) : 1;
  const names = familyWords(planeOf(inp.structureType));
  const t = inp.transverses;
  const closer = t ? (t.spacing_mm < inp.stiffeners.spacing_mm ? 'transverses' : 'stiffeners') : 'stiffeners';
  const spansTo = lay ? (lay.pressureDir === 'h' ? 'transverses' : 'stiffeners') : closer;
  return (
    <>
      {section === 'structure' && (
        <div class="body">
          <Sel<StructureType>
            label="Type"
            value={inp.structureType}
            options={[['minorBulkhead', 'Minor bulkhead (rectangular)'], ['deck', 'Deck (rectangular)'], ['majorBulkhead', 'Major bulkhead (circular)']]}
            onChange={setType}
          />
          <label class="field">
            <span>Title</span>
            <input value={inp.title} onInput={(e) => update((d) => void (d.title = (e.target as HTMLInputElement).value))} />
          </label>
          <div class="hint">
            Minor bulkhead and deck are both rectangular; the type sets the member names (bulkhead: vertical stiffeners and horizontal girders; deck: longitudinals and transverse girders). Changing to or from the major bulkhead resets the boundary, girder positions and equipment loads (their coordinates depend on the boundary). Use
            invented, generic data only (the published tool is public).
          </div>
        </div>
      )}
      {section === 'structure' && (
        <div class="body">
          {bd.shape === 'rectangle' ? (
            <>
              <Num label={`Panel width (across the ${names.stiffener.many})`} unit="mm" field="boundary.width_mm" errors={errors} value={bd.width_mm} onChange={(v) => update((d) => void ((d.boundary as { width_mm: number }).width_mm = v))} />
              <Num label={`${names.stiffener.one} span`} unit="mm" field="boundary.span_mm" errors={errors} value={bd.span_mm} onChange={(v) => update((d) => void ((d.boundary as { span_mm: number }).span_mm = v))} />
            </>
          ) : (
            <>
              <Num label="Boundary radius R" unit="mm" field="boundary.radius_mm" errors={errors} value={bd.radius_mm} onChange={(v) => update((d) => void ((d.boundary as { radius_mm: number }).radius_mm = v))} />
              <Sel
                label="Stiffener layout"
                value={bd.stiffenerOnCentreline ? 'on' : 'off'}
                options={[['on', 'Stiffener on the centre line'], ['off', 'Centre line between stiffeners']]}
                onChange={(v) => update((d) => void ((d.boundary as { stiffenerOnCentreline: boolean }).stiffenerOnCentreline = v === 'on'))}
              />
              <div class="hint">Plan coordinates are measured from the circle centre. Stiffeners run vertically and end at the hull; each spans its own chord c = 2√(R² − x²).</div>
            </>
          )}
          <Num label="Plate thickness" unit="mm" field="plate.t_mm" errors={errors} value={inp.plate.t_mm} onChange={(v) => update((d) => void (d.plate.t_mm = v))} />
          <Sel label="Plate panel edges" value={inp.plate.edgeCondition} options={[['clamped', 'Clamped at stiffeners'], ['simplySupported', 'Simply supported']]} onChange={(v) => update((d) => void (d.plate.edgeCondition = v))} />
        </div>
      )}
      {section === 'material' && (
        <div class="body">
          <Num label="Young's modulus E" unit="MPa" field="material.E_MPa" errors={errors} value={inp.material.E_MPa} onChange={(v) => update((d) => void (d.material.E_MPa = v))} />
          <Num label="Poisson's ratio ν" field="material.nu" errors={errors} value={inp.material.nu} onChange={(v) => update((d) => void (d.material.nu = v))} />
          <Num label="Density ρ" unit="kg/m³" field="material.rho_kg_m3" errors={errors} value={inp.material.rho_kg_m3} onChange={(v) => update((d) => void (d.material.rho_kg_m3 = v))} />
          <Num label="Yield strength σy" unit="MPa" field="material.sigmaY_MPa" errors={errors} value={inp.material.sigmaY_MPa} onChange={(v) => update((d) => void (d.material.sigmaY_MPa = v))} />
          <div class="hint">No material defaults are built in (D-9); values shown are from the invented example.</div>
        </div>
      )}
      {section === 'loads' && (
        <div class="body">
          <Num label="Pressure p" unit={inp.pressure.unit} field="pressure.value" errors={errors} value={inp.pressure.value} onChange={(v) => update((d) => void (d.pressure.value = v))} />
          <Sel label="Pressure unit" value={inp.pressure.unit} options={[['kPa', 'kPa'], ['MPa', 'MPa (N/mm²)']]} onChange={(v) => update((d) => void (d.pressure.unit = v))} />
          <Sel label="Pressure acts on" value={inp.pressure.side} options={[['plate', 'Plated side'], ['stiffener', 'Stiffener side']]} onChange={(v) => update((d) => void (d.pressure.side = v))} />
          <div class="hint">Equipment loads act directly on a named member (numbered as on the plan), in the same direction as the pressure.</div>
          {inp.memberLoads.map((ld, i) => (
            <LoadRow key={i} i={i} ld={ld} n={n} errors={errors} update={update} />
          ))}
          <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
            <button class="small-btn" onClick={() => update((d) => void d.memberLoads.push({ kind: 'point', stiffener: midStiffener, P_N: 1000, x_mm: stiffSpan(d, midStiffener) / 2, factor: 1 }))}>+ point on stiffener</button>
            <button class="small-btn" onClick={() => update((d) => void d.memberLoads.push({ kind: 'patch', stiffener: midStiffener, w_N_per_mm: 10, x1_mm: 0, x2_mm: stiffSpan(d, midStiffener) / 2, factor: 1 }))}>+ patch on stiffener</button>
            <button
              class="small-btn"
              onClick={() =>
                update((d) => {
                  const b = d.boundary;
                  d.plateLoads.push(
                    b.shape === 'rectangle'
                      ? { P_N: 5000, x1_mm: b.width_mm * 0.4, x2_mm: b.width_mm * 0.6, y1_mm: b.span_mm * 0.3, y2_mm: b.span_mm * 0.5, factor: 1 }
                      : { P_N: 5000, x1_mm: b.radius_mm * 0.1, x2_mm: b.radius_mm * 0.3, y1_mm: -b.radius_mm * 0.1, y2_mm: b.radius_mm * 0.1, factor: 1 },
                  );
                })
              }
            >
              + footprint on plating
            </button>
            {inp.girders && (
              <button class="small-btn" onClick={() => update((d) => void d.girderLoads.push({ kind: 'point', girder: 1, P_N: 5000, x_mm: girdSpan(d, 1) / 2, factor: 1 }))}>+ point on girder</button>
            )}
          </div>
          {inp.plateLoads.map((pl, i) => {
            const f = `plateLoads[${i + 1}]`;
            const set = (fn: (l: (typeof inp.plateLoads)[number]) => void) => update((d) => fn(d.plateLoads[i]!));
            return (
              <div class="loadrow" key={`pl${i}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.8rem' }}>
                  <b>Footprint on plating {i + 1}</b>
                  <button class="small-btn" onClick={() => update((d) => void d.plateLoads.splice(i, 1))}>remove</button>
                </div>
                <label class="field">
                  <span>Label</span>
                  <input value={pl.label ?? ''} onInput={(e) => set((l) => void (l.label = (e.target as HTMLInputElement).value))} />
                </label>
                <Num label="Total load P" unit="N" field={`${f}.P_N`} errors={errors} value={pl.P_N} onChange={(v) => set((l) => void (l.P_N = v))} />
                <Num label={circle ? 'x₁ (from centre, across stiffeners)' : 'x₁ (across stiffeners)'} unit="mm" field={`${f}.x1_mm`} errors={errors} value={pl.x1_mm} onChange={(v) => set((l) => void (l.x1_mm = v))} />
                <Num label="x₂" unit="mm" field={`${f}.x2_mm`} errors={errors} value={pl.x2_mm} onChange={(v) => set((l) => void (l.x2_mm = v))} />
                <Num label={circle ? 'y₁ (from centre, along stiffeners)' : 'y₁ (along span)'} unit="mm" field={`${f}.y1_mm`} errors={errors} value={pl.y1_mm} onChange={(v) => set((l) => void (l.y1_mm = v))} />
                <Num label="y₂" unit="mm" field={`${f}.y2_mm`} errors={errors} value={pl.y2_mm} onChange={(v) => set((l) => void (l.y2_mm = v))} />
                <Num label="Amplification factor (user)" field={`${f}.factor`} errors={errors} value={pl.factor} onChange={(v) => set((l) => void (l.factor = v))} />
              </div>
            );
          })}
          {inp.girderLoads.map((gl, i) => {
            const f = `girderLoads[${i + 1}]`;
            const set = (fn: (l: (typeof inp.girderLoads)[number]) => void) => update((d) => fn(d.girderLoads[i]!));
            return (
              <div class="loadrow" key={`gl${i}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.8rem' }}>
                  <b>Point load on girder {i + 1}</b>
                  <button class="small-btn" onClick={() => update((d) => void d.girderLoads.splice(i, 1))}>remove</button>
                </div>
                <Num label="On girder no." field={`${f}.girder`} errors={errors} value={gl.girder} step="1" onChange={(v) => set((l) => void (l.girder = v))} />
                {gl.kind === 'point' && (
                  <>
                    <Num label="Load P" unit="N" field={`${f}.P_N`} errors={errors} value={gl.P_N} onChange={(v) => set((l) => void ((l as { P_N: number }).P_N = v))} />
                    <Num label="Position x along girder" unit="mm" field={`${f}.x_mm`} errors={errors} value={gl.x_mm} onChange={(v) => set((l) => void ((l as { x_mm: number }).x_mm = v))} />
                  </>
                )}
                <Num label="Amplification factor (user)" field={`${f}.factor`} errors={errors} value={gl.factor} onChange={(v) => set((l) => void (l.factor = v))} />
              </div>
            );
          })}
        </div>
      )}
      {section === 'stiffeners' && (
        <div class="body">
          <Num label="Spacing s" unit="mm" field="stiffeners.spacing_mm" errors={errors} value={inp.stiffeners.spacing_mm} onChange={(v) => update((d) => void (d.stiffeners.spacing_mm = v))} />
          <div class="hint">
            {n} stiffener{n === 1 ? '' : 's'}
            {circle
              ? lay
                ? `, numbered left to right; chords ${Math.round(Math.min(...lay.stiffeners.map((s) => s.span)))} to ${Math.round(Math.max(...lay.stiffeners.map((s) => s.span)))} mm`
                : ''
              : ' at x = s, 2s, …'}
          </div>
          <Sel label="End condition" value={inp.stiffeners.endCondition} options={[['SS', 'Simply supported'], ['FF', 'Fixed–fixed']]} onChange={(v) => update((d) => void (d.stiffeners.endCondition = v))} />
          <Sel
            label="Section type"
            value={sec.type}
            options={[['T', 'T (web + flange)'], ['flat', 'Flat bar']]}
            onChange={(v) => setSection(v === 'T' ? { type: 'T', hw_mm: 150, tw_mm: 8, bf_mm: 60, tf_mm: 10 } : { type: 'flat', h_mm: 150, t_mm: 10 })}
          />
          {sec.type === 'T' ? (
            <>
              <Num label="Web depth h_w" unit="mm" field="section.hw_mm" errors={errors} value={sec.hw_mm} onChange={(v) => setSection({ ...sec, hw_mm: v })} />
              <Num label="Web thickness t_w" unit="mm" field="section.tw_mm" errors={errors} value={sec.tw_mm} onChange={(v) => setSection({ ...sec, tw_mm: v })} />
              <Num label="Flange width b_f" unit="mm" field="section.bf_mm" errors={errors} value={sec.bf_mm} onChange={(v) => setSection({ ...sec, bf_mm: v })} />
              <Num label="Flange thickness t_f" unit="mm" field="section.tf_mm" errors={errors} value={sec.tf_mm} onChange={(v) => setSection({ ...sec, tf_mm: v })} />
            </>
          ) : (
            <>
              <Num label="Bar depth h" unit="mm" field="section.h_mm" errors={errors} value={sec.h_mm} onChange={(v) => setSection({ ...sec, h_mm: v })} />
              <Num label="Bar thickness t" unit="mm" field="section.t_mm" errors={errors} value={sec.t_mm} onChange={(v) => setSection({ ...sec, t_mm: v })} />
            </>
          )}
          <Sel
            label="Effective breadth"
            value={inp.stiffeners.effectiveBreadth.method}
            options={[['faulkner', 'Faulkner Eq. (1), capped'], ['full', 'Full tributary breadth'], ['user', 'User value']]}
            onChange={(v) => update((d) => void (d.stiffeners.effectiveBreadth = v === 'user' ? { method: v, user_mm: d.stiffeners.spacing_mm / 2 } : { method: v }))}
          />
          {inp.stiffeners.effectiveBreadth.method === 'user' && (
            <Num label="User b_e" unit="mm" field="effectiveBreadth.user_mm" errors={errors} value={inp.stiffeners.effectiveBreadth.user_mm} onChange={(v) => update((d) => void (d.stiffeners.effectiveBreadth.user_mm = v))} />
          )}
        </div>
      )}
      {section === 'girders' && <GirdersPanel inp={inp} update={update} errors={errors} lay={lay} />}
      {section === 'transverses' && <TransversesPanel inp={inp} update={update} errors={errors} lay={lay} />}
      {section === 'vgirders' && <VGirdersPanel inp={inp} update={update} errors={errors} lay={lay} />}
      {section === 'loadpath' && (
          <div class="body">
            {!(inp.girders || inp.transverses || inp.vgirders) && <div class="hint">With one family of stiffeners only, the load path is fixed: plating → stiffeners → boundary. The settings below apply once transverse stiffeners or girders are added.</div>}
            {inp.transverses ? (
              <>
                <Sel
                  label="Plating spans to"
              learn="plateSpansTo"
                  value={inp.plateSpansTo}
                  options={[['auto', 'Automatic: closer-spaced family (P-23)'], ['transverses', 'Transverse stiffeners'], ['stiffeners', 'Stiffeners']]}
                  onChange={(v) => update((d) => void (d.plateSpansTo = v))}
                />
                <div class="hint">
                  {inp.plateSpansTo === 'auto' ? `Now: the ${spansTo}. ` : ''}
                  {spansTo === 'transverses'
                    ? 'Load path: plating → transverses → stiffeners → girders → boundary (three levels in series for Method A).'
                    : 'Transverses carry no pressure directly; they carry the stiffeners where they are stiffer.'}
                  {inp.plateSpansTo !== 'auto' && inp.plateSpansTo !== closer ? ` Note: the ${closer} are the closer-spaced family, which the plating normally spans to (P-05).` : ''}
                </div>
              </>
            ) : (
              <div class="hint">The plating spans to the {names.stiffener.many} (there are no transverse stiffeners).</div>
            )}
            <Sel
              label="Method A order"
              learn="loadPathOrder"
              value={inp.loadPathOrder}
              options={[['stiffness', 'By stiffness (P-24)'], ['declared', 'By member type (fixed)']]}
              onChange={(v) => update((d) => void (d.loadPathOrder = v))}
            />
            <div class="hint">
              {inp.loadPathOrder === 'stiffness'
                ? 'Where families cross, the softer one (lower k = c·EI/L³) is carried by the stiffer one. Method B, which sets the verdict, couples all members and needs no order.'
                : 'Fixed order: transverses → stiffeners → girders, whatever their sizes. Kept for older projects; a warning (EQ-W18) appears if it disagrees with the stiffness ranking.'}
            </div>
          </div>
      )}
      {section === 'criteria' && (
        <div class="body">
          <Num label="Member σ_allow / σy" field="criteria.fBending" errors={errors} value={inp.criteria.fBending} onChange={(v) => update((d) => void (d.criteria.fBending = v))} />
          <Num label="Shear τ_allow / (σy/√3)" field="criteria.fShear" errors={errors} value={inp.criteria.fShear} onChange={(v) => update((d) => void (d.criteria.fShear = v))} />
          <Num label="Plate σ_allow / σy" field="criteria.fPlate" errors={errors} value={inp.criteria.fPlate} onChange={(v) => update((d) => void (d.criteria.fPlate = v))} />
          <Num label="Member deflection limit L /" field="criteria.memberDeflectionRatio" errors={errors} value={inp.criteria.memberDeflectionRatio} onChange={(v) => update((d) => void (d.criteria.memberDeflectionRatio = v))} />
          <Num
            label="Plate deflection limit b / (blank = not checked)"
            field="criteria.plateDeflectionRatio"
            errors={errors}
            value={inp.criteria.plateDeflectionRatio}
            onChange={(v) => update((d) => void (d.criteria.plateDeflectionRatio = Number.isNaN(v) ? null : v))}
          />
          <div class="hint">These are placeholders you supply. No design standard is implied.</div>
        </div>
      )}
    </>
  );
}

function LoadRow({ i, ld, n, errors, update }: { i: number; ld: MemberLoadInput; n: number; errors: InputError[]; update: Update }) {
  const f = `memberLoads[${i + 1}]`;
  const set = (fn: (l: MemberLoadInput) => void) => update((d) => fn(d.memberLoads[i]!));
  return (
    <div class="loadrow">
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.8rem' }}>
        <b>
          {ld.kind === 'point' ? 'Point load' : 'Patch load'} {i + 1}
        </b>
        <button class="small-btn" onClick={() => update((d) => void d.memberLoads.splice(i, 1))}>remove</button>
      </div>
      <label class="field">
        <span>Label</span>
        <input value={ld.label ?? ''} onInput={(e) => set((l) => void (l.label = (e.target as HTMLInputElement).value))} />
      </label>
      <Num label={`On stiffener no. (1–${n})`} field={`${f}.stiffener`} errors={errors} value={ld.stiffener} step="1" onChange={(v) => set((l) => void (l.stiffener = v))} />
      {ld.kind === 'point' ? (
        <>
          <Num label="Load P" unit="N" field={`${f}.P_N`} errors={errors} value={ld.P_N} onChange={(v) => set((l) => void ((l as { P_N: number }).P_N = v))} />
          <Num label="Position x from end A" unit="mm" field={`${f}.x_mm`} errors={errors} value={ld.x_mm} onChange={(v) => set((l) => void ((l as { x_mm: number }).x_mm = v))} />
        </>
      ) : (
        <>
          <Num label="Line load w" unit="N/mm" field={`${f}.w_N_per_mm`} errors={errors} value={ld.w_N_per_mm} onChange={(v) => set((l) => void ((l as { w_N_per_mm: number }).w_N_per_mm = v))} />
          <Num label="From x₁" unit="mm" field={`${f}.x1_mm`} errors={errors} value={ld.x1_mm} onChange={(v) => set((l) => void ((l as { x1_mm: number }).x1_mm = v))} />
          <Num label="To x₂" unit="mm" field={`${f}.x2_mm`} errors={errors} value={ld.x2_mm} onChange={(v) => set((l) => void ((l as { x2_mm: number }).x2_mm = v))} />
        </>
      )}
      <Num label="Amplification factor (user)" field={`${f}.factor`} errors={errors} value={ld.factor} onChange={(v) => set((l) => void (l.factor = v))} />
    </div>
  );
}

function GirdersPanel({ inp, update, errors, lay }: { inp: ProjectInputs; update: Update; errors: InputError[]; lay: Layout | null }) {
  const bd = inp.boundary;
  const g = inp.girders;
  const gs = g?.section;
  const setSec = (s: SectionInput) => update((d) => void (d.girders!.section = s));
  return (
      <div class="body">
        <label class="field">
          <span>{familyWords(planeOf(inp.structureType)).stiffener.one}s supported by {familyWords(planeOf(inp.structureType)).girder.many}</span>
          <input
            type="checkbox"
            style={{ justifySelf: 'start', width: 'auto' }}
            checked={!!g}
            onChange={(e) =>
              update((d) => {
                if ((e.target as HTMLInputElement).checked)
                  d.girders = {
                    positions_mm: d.boundary.shape === 'rectangle' ? [d.boundary.span_mm / 2] : [0],
                    endCondition: 'SS',
                    section: { type: 'T', hw_mm: 350, tw_mm: 10, bf_mm: 150, tf_mm: 15 },
                    effectiveBreadth: { method: 'faulkner' },
                    stiffenerConnection: 'continuous',
                  };
                else {
                  d.girders = null;
                  d.girderLoads = [];
                }
              })
            }
          />
        </label>
        {g && gs && (
          <>
            <PositionsField
              label={bd.shape === 'rectangle' ? 'Positions along stiffener span' : 'Offsets y from the centre (− below)'}
              field="girders.positions_mm"
              errors={errors}
              values={g.positions_mm}
              onChange={(vals) => update((d) => void (d.girders!.positions_mm = vals))}
            />
            <div class="hint">
              {bd.shape === 'rectangle'
                ? `Allowed: 0 < y < ${bd.span_mm} mm, all different.`
                : `Allowed: −${bd.radius_mm} < y < ${bd.radius_mm} mm (inside the circle), all different.`}{' '}
              Separate values with commas, e.g. −1200, 1200; a trailing comma is ignored while you type.
            </div>
            <div class="hint">
              {bd.shape === 'rectangle'
                ? `Each girder spans the panel width (${bd.width_mm} mm) between the side boundaries.`
                : `Each girder spans its chord between hull supports${lay && lay.girders.length ? ` (${lay.girders.map((gl) => Math.round(gl.span)).join(', ')} mm, by increasing y)` : ''}; it supports the stiffeners whose chords reach it. Girders are numbered by increasing y.`}
            </div>
            <Sel label="Girder end condition" value={g.endCondition} options={[['SS', 'Simply supported'], ['FF', 'Fixed–fixed']]} onChange={(v) => update((d) => void (d.girders!.endCondition = v))} />
            <Sel label="Stiffeners at girders" value={g.stiffenerConnection} options={[['continuous', 'Continuous over girders'], ['hinged', 'Hinged (separate spans)']]} onChange={(v) => update((d) => void (d.girders!.stiffenerConnection = v))} />
            <Sel
              label="Girder section"
              value={gs.type}
              options={[['T', 'T (web + flange)'], ['flat', 'Flat bar']]}
              onChange={(v) => setSec(v === 'T' ? { type: 'T', hw_mm: 350, tw_mm: 10, bf_mm: 150, tf_mm: 15 } : { type: 'flat', h_mm: 250, t_mm: 15 })}
            />
            {gs.type === 'T' ? (
              <>
                <Num label="Web depth h_w" unit="mm" field="girders.section.hw_mm" errors={errors} value={gs.hw_mm} onChange={(v) => setSec({ ...gs, hw_mm: v })} />
                <Num label="Web thickness t_w" unit="mm" field="girders.section.tw_mm" errors={errors} value={gs.tw_mm} onChange={(v) => setSec({ ...gs, tw_mm: v })} />
                <Num label="Flange width b_f" unit="mm" field="girders.section.bf_mm" errors={errors} value={gs.bf_mm} onChange={(v) => setSec({ ...gs, bf_mm: v })} />
                <Num label="Flange thickness t_f" unit="mm" field="girders.section.tf_mm" errors={errors} value={gs.tf_mm} onChange={(v) => setSec({ ...gs, tf_mm: v })} />
              </>
            ) : (
              <>
                <Num label="Bar depth h" unit="mm" field="girders.section.h_mm" errors={errors} value={gs.h_mm} onChange={(v) => setSec({ ...gs, h_mm: v })} />
                <Num label="Bar thickness t" unit="mm" field="girders.section.t_mm" errors={errors} value={gs.t_mm} onChange={(v) => setSec({ ...gs, t_mm: v })} />
              </>
            )}
            <Sel
              label="Girder effective breadth"
              value={g.effectiveBreadth.method}
              options={[['faulkner', 'Faulkner Eq. (1), capped'], ['full', 'Full tributary breadth'], ['user', 'User value']]}
              onChange={(v) => update((d) => void (d.girders!.effectiveBreadth = v === 'user' ? { method: v, user_mm: 500 } : { method: v }))}
            />
            {g.effectiveBreadth.method === 'user' && (
              <Num label="User b_e (girder)" unit="mm" field="girders.effectiveBreadth.user_mm" errors={errors} value={g.effectiveBreadth.user_mm} onChange={(v) => update((d) => void (d.girders!.effectiveBreadth.user_mm = v))} />
            )}
          </>
        )}
      </div>
  );
}

/** Section dimensions for one member family (T or flat bar). */
function SectionFields({ sec, prefix, errors, set }: { sec: SectionInput; prefix: string; errors: InputError[]; set: (s: SectionInput) => void }) {
  return (
    <>
      <Sel
        label="Section"
        value={sec.type}
        options={[['T', 'T (web + flange)'], ['flat', 'Flat bar']]}
        onChange={(v) => set(v === 'T' ? { type: 'T', hw_mm: 120, tw_mm: 8, bf_mm: 60, tf_mm: 10 } : { type: 'flat', h_mm: 120, t_mm: 10 })}
      />
      {sec.type === 'T' ? (
        <>
          <Num label="Web depth h_w" unit="mm" field={`${prefix}.hw_mm`} errors={errors} value={sec.hw_mm} onChange={(v) => set({ ...sec, hw_mm: v })} />
          <Num label="Web thickness t_w" unit="mm" field={`${prefix}.tw_mm`} errors={errors} value={sec.tw_mm} onChange={(v) => set({ ...sec, tw_mm: v })} />
          <Num label="Flange width b_f" unit="mm" field={`${prefix}.bf_mm`} errors={errors} value={sec.bf_mm} onChange={(v) => set({ ...sec, bf_mm: v })} />
          <Num label="Flange thickness t_f" unit="mm" field={`${prefix}.tf_mm`} errors={errors} value={sec.tf_mm} onChange={(v) => set({ ...sec, tf_mm: v })} />
        </>
      ) : (
        <>
          <Num label="Bar depth h" unit="mm" field={`${prefix}.h_mm`} errors={errors} value={sec.h_mm} onChange={(v) => set({ ...sec, h_mm: v })} />
          <Num label="Bar thickness t" unit="mm" field={`${prefix}.t_mm`} errors={errors} value={sec.t_mm} onChange={(v) => set({ ...sec, t_mm: v })} />
        </>
      )}
    </>
  );
}

function TransversesPanel({ inp, update, errors, lay }: { inp: ProjectInputs; update: Update; errors: InputError[]; lay: Layout | null }) {
  const t = inp.transverses;
  return (
      <div class="body">
        <label class="field">
          <span>Transverse stiffeners (crossing the {familyWords(planeOf(inp.structureType)).stiffener.many})</span>
          <input
            type="checkbox"
            style={{ justifySelf: 'start', width: 'auto' }}
            checked={!!t}
            onChange={(e) =>
              update((d) => {
                if ((e.target as HTMLInputElement).checked) {
                  const sp = d.boundary.shape === 'circle' ? 600 : Math.max(100, Math.round(d.boundary.span_mm / 4 / 50) * 50);
                  d.transverses = { spacing_mm: sp, endCondition: 'SS', section: { type: 'T', hw_mm: 120, tw_mm: 8, bf_mm: 60, tf_mm: 10 }, effectiveBreadth: { method: 'faulkner' }, connection: 'continuous' };
                  if (d.plateSpansTo !== 'auto') d.plateSpansTo = sp < d.stiffeners.spacing_mm ? 'transverses' : 'stiffeners';
                } else {
                  d.transverses = null;
                  if (d.plateSpansTo === 'transverses') d.plateSpansTo = 'auto';
                }
              })
            }
          />
        </label>
        {t && (
          <>
            <Num label="Maximum spacing" unit="mm" field="transverses.spacing_mm" errors={errors} value={t.spacing_mm} onChange={(v) => update((d) => void (d.transverses!.spacing_mm = v))} />
            <div class="hint">
              Parallel to the girders. Each bay between girders (or a girder and the boundary) gets ⌈bay ÷ maximum spacing⌉ − 1 transverses at equal pitch, so a bay no longer than the maximum spacing gets none <Info id="EQ-W21" />
              {lay ? `: ${lay.transverses.length} transverse${lay.transverses.length === 1 ? '' : 's'} in total` : ''}.
              {transverseBays(inp).length > 1 && (
                <ul class="list" style={{ margin: '.2rem 0 0' }}>
                  {transverseBays(inp).map((bay, i) => (
                    <li key={i} style={bay.ys.length ? undefined : { color: 'var(--fail)' }}>
                      bay {Math.round(bay.a)} to {Math.round(bay.b)} mm ({Math.round(bay.b - bay.a)} mm): {bay.ys.length} {bay.ys.length ? `at ${Math.round((bay.b - bay.a) / (bay.ys.length + 1))} mm pitch` : '— spacing too large for this bay'}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Sel label="End condition" value={t.endCondition} options={[['SS', 'Simply supported'], ['FF', 'Fixed–fixed']]} onChange={(v) => update((d) => void (d.transverses!.endCondition = v))} />
            <Sel
              label="At the stiffeners"
              value={t.connection}
              options={[['continuous', 'Continuous through'], ['intercostal', 'Intercostal (hinged)']]}
              onChange={(v) => update((d) => void (d.transverses!.connection = v))}
            />
            <SectionFields sec={t.section} prefix="transverses.section" errors={errors} set={(s) => update((d) => void (d.transverses!.section = s))} />
            <Sel
              label="Effective breadth"
              value={t.effectiveBreadth.method}
              options={[['faulkner', 'Faulkner Eq. (1), capped'], ['full', 'Full tributary breadth'], ['user', 'User value']]}
              onChange={(v) => update((d) => void (d.transverses!.effectiveBreadth = v === 'user' ? { method: v, user_mm: d.transverses!.spacing_mm / 2 } : { method: v }))}
            />
            {t.effectiveBreadth.method === 'user' && (
              <Num label="User b_e" unit="mm" field="transverses.effectiveBreadth.user_mm" errors={errors} value={t.effectiveBreadth.user_mm} onChange={(v) => update((d) => void (d.transverses!.effectiveBreadth.user_mm = v))} />
            )}
          </>
        )}
      </div>
  );
}

function VGirdersPanel({ inp, update, errors, lay }: { inp: ProjectInputs; update: Update; errors: InputError[]; lay: Layout | null }) {
  const v = inp.vgirders;
  const bd = inp.boundary;
  const names = familyWords(planeOf(inp.structureType));
  return (
    <div class="body">
      <label class="field">
        <span>
          {names.vgirder.one}s crossing the {names.girder.many} <Info id="vgirders" />
        </span>
        <input
          type="checkbox"
          style={{ justifySelf: 'start', width: 'auto' }}
          checked={!!v}
          onChange={(e) =>
            update((d) => {
              if ((e.target as HTMLInputElement).checked) {
                const s = d.stiffeners.spacing_mm;
                const mid = d.boundary.shape === 'rectangle' ? Math.round(d.boundary.width_mm / 2 / s) * s : 0;
                d.vgirders = {
                  positions_mm: [mid],
                  endCondition: 'SS',
                  section: d.girders ? structuredClone(d.girders.section) : { type: 'T', hw_mm: 350, tw_mm: 10, bf_mm: 150, tf_mm: 15 },
                  effectiveBreadth: { method: 'faulkner' },
                };
              } else d.vgirders = null;
            })
          }
        />
      </label>
      {v && (
        <>
          <PositionsField
            label={bd.shape === 'rectangle' ? 'Positions x from the left boundary' : 'Offsets x from the centre (− left)'}
            field="vgirders.positions_mm"
            errors={errors}
            values={v.positions_mm}
            onChange={(vals) => update((d) => void (d.vgirders!.positions_mm = vals))}
          />
          <div class="hint">
            Allowed: {bd.shape === 'rectangle' ? `0 < x < ${bd.width_mm} mm` : `−${bd.radius_mm} < x < ${bd.radius_mm} mm`}, all different, and either on a {names.stiffener.one.toLowerCase()} line or at least {Math.round(SLIVER_FRACTION * inp.stiffeners.spacing_mm)} mm (10 % of the spacing) clear of it.
          </div>
          <div class="hint">
            Parallel to the {names.stiffener.many}, spanning {bd.shape === 'rectangle' ? `${bd.span_mm} mm between the boundaries` : 'their chords between hull supports'}. Put one on a {names.stiffener.one.toLowerCase()} line to replace that member (EQ-W20)
            {lay && lay.replacedStiffeners_mm.length ? ` — now replacing x = ${lay.replacedStiffeners_mm.map((x) => Math.round(x)).join(', ')} mm` : ''}. They cross the {names.girder.many} at the same level: Method A solves the two sets together as one grid (P-26).
          </div>
          <Sel label="End condition" value={v.endCondition} options={[['SS', 'Simply supported'], ['FF', 'Fixed–fixed']]} onChange={(x) => update((d) => void (d.vgirders!.endCondition = x))} />
          <SectionFields sec={v.section} prefix="vgirders.section" errors={errors} set={(sec) => update((d) => void (d.vgirders!.section = sec))} />
          <Sel
            label="Effective breadth"
            value={v.effectiveBreadth.method}
            options={[['faulkner', 'Faulkner Eq. (1), capped'], ['full', 'Full tributary breadth'], ['user', 'User value']]}
            onChange={(x) => update((d) => void (d.vgirders!.effectiveBreadth = x === 'user' ? { method: x, user_mm: 500 } : { method: x }))}
          />
          {v.effectiveBreadth.method === 'user' && (
            <Num label="User b_e" unit="mm" field="vgirders.effectiveBreadth.user_mm" errors={errors} value={v.effectiveBreadth.user_mm} onChange={(x) => update((d) => void (d.vgirders!.effectiveBreadth.user_mm = x))} />
          )}
        </>
      )}
    </div>
  );
}
