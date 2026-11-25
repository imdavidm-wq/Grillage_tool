// Stepped input form (01 §12). Values are edited in place on a cloned input object;
// the calculation runs only when the user presses Run (01 §11).
import type { ProjectInputs, MemberLoadInput, SectionInput } from '../engine/types';
import type { InputError } from '../engine/validate';
import { countStiffeners } from '../engine/validate';

type Update = (fn: (d: ProjectInputs) => void) => void;

function Num(props: { label: string; value: number | null | undefined; unit?: string; onChange: (v: number) => void; field?: string; errors: InputError[]; step?: string }) {
  const bad = props.field ? props.errors.some((e) => e.field === props.field || e.field.startsWith(props.field + '.')) : false;
  return (
    <label class="field">
      <span>
        {props.label} {props.unit && <span class="unit">[{props.unit}]</span>}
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

function Sel<T extends string>(props: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <label class="field">
      <span>{props.label}</span>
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

export function InputsPanel({ inp, update, errors }: { inp: ProjectInputs; update: Update; errors: InputError[] }) {
  const sec = inp.stiffeners.section;
  const n = countStiffeners(inp.panel.width_mm, inp.stiffeners.spacing_mm);
  const setSection = (s: SectionInput) => update((d) => void (d.stiffeners.section = s));
  return (
    <div class="card inputs">
      <details open>
        <summary>1 Structure type</summary>
        <div class="body">
          <label class="field">
            <span>Type</span>
            <select disabled>
              <option>Minor bulkhead (stiffeners, optional girders)</option>
            </select>
          </label>
          <label class="field">
            <span>Title</span>
            <input value={inp.title} onInput={(e) => update((d) => void (d.title = (e.target as HTMLInputElement).value))} />
          </label>
          <div class="hint">Deck and major bulkhead templates arrive in later stages. Use invented, generic data only (the published tool is public).</div>
        </div>
      </details>
      <details open>
        <summary>2 Geometry</summary>
        <div class="body">
          <Num label="Panel width (across stiffeners)" unit="mm" field="panel.width_mm" errors={errors} value={inp.panel.width_mm} onChange={(v) => update((d) => void (d.panel.width_mm = v))} />
          <Num label="Stiffener span" unit="mm" field="panel.span_mm" errors={errors} value={inp.panel.span_mm} onChange={(v) => update((d) => void (d.panel.span_mm = v))} />
          <Num label="Plate thickness" unit="mm" field="plate.t_mm" errors={errors} value={inp.plate.t_mm} onChange={(v) => update((d) => void (d.plate.t_mm = v))} />
          <Sel label="Plate panel edges" value={inp.plate.edgeCondition} options={[['clamped', 'Clamped at stiffeners'], ['simplySupported', 'Simply supported']]} onChange={(v) => update((d) => void (d.plate.edgeCondition = v))} />
        </div>
      </details>
      <details>
        <summary>3 Material</summary>
        <div class="body">
          <Num label="Young's modulus E" unit="MPa" field="material.E_MPa" errors={errors} value={inp.material.E_MPa} onChange={(v) => update((d) => void (d.material.E_MPa = v))} />
          <Num label="Poisson's ratio ν" field="material.nu" errors={errors} value={inp.material.nu} onChange={(v) => update((d) => void (d.material.nu = v))} />
          <Num label="Density ρ" unit="kg/m³" field="material.rho_kg_m3" errors={errors} value={inp.material.rho_kg_m3} onChange={(v) => update((d) => void (d.material.rho_kg_m3 = v))} />
          <Num label="Yield strength σy" unit="MPa" field="material.sigmaY_MPa" errors={errors} value={inp.material.sigmaY_MPa} onChange={(v) => update((d) => void (d.material.sigmaY_MPa = v))} />
          <div class="hint">No material defaults are built in (D-9); values shown are from the invented example.</div>
        </div>
      </details>
      <details open>
        <summary>4 Loads</summary>
        <div class="body">
          <Num label="Pressure p" unit={inp.pressure.unit} field="pressure.value" errors={errors} value={inp.pressure.value} onChange={(v) => update((d) => void (d.pressure.value = v))} />
          <Sel label="Pressure unit" value={inp.pressure.unit} options={[['kPa', 'kPa'], ['MPa', 'MPa (N/mm²)']]} onChange={(v) => update((d) => void (d.pressure.unit = v))} />
          <Sel label="Pressure acts on" value={inp.pressure.side} options={[['plate', 'Plated side'], ['stiffener', 'Stiffener side']]} onChange={(v) => update((d) => void (d.pressure.side = v))} />
          <div class="hint">Equipment loads act directly on a named stiffener, in the same direction as the pressure.</div>
          {inp.memberLoads.map((ld, i) => (
            <LoadRow key={i} i={i} ld={ld} n={n} errors={errors} update={update} />
          ))}
          <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
            <button class="small-btn" onClick={() => update((d) => void d.memberLoads.push({ kind: 'point', stiffener: 1, P_N: 1000, x_mm: d.panel.span_mm / 2, factor: 1 }))}>+ point on stiffener</button>
            <button class="small-btn" onClick={() => update((d) => void d.memberLoads.push({ kind: 'patch', stiffener: 1, w_N_per_mm: 10, x1_mm: 0, x2_mm: d.panel.span_mm / 2, factor: 1 }))}>+ patch on stiffener</button>
            <button class="small-btn" onClick={() => update((d) => void d.plateLoads.push({ P_N: 5000, x1_mm: d.panel.width_mm * 0.4, x2_mm: d.panel.width_mm * 0.6, y1_mm: d.panel.span_mm * 0.3, y2_mm: d.panel.span_mm * 0.5, factor: 1 }))}>+ footprint on plating</button>
            {inp.girders && (
              <button class="small-btn" onClick={() => update((d) => void d.girderLoads.push({ kind: 'point', girder: 1, P_N: 5000, x_mm: d.panel.width_mm / 2, factor: 1 }))}>+ point on girder</button>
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
                <Num label="x₁ (across stiffeners)" unit="mm" field={`${f}.x1_mm`} errors={errors} value={pl.x1_mm} onChange={(v) => set((l) => void (l.x1_mm = v))} />
                <Num label="x₂" unit="mm" field={`${f}.x2_mm`} errors={errors} value={pl.x2_mm} onChange={(v) => set((l) => void (l.x2_mm = v))} />
                <Num label="y₁ (along span)" unit="mm" field={`${f}.y1_mm`} errors={errors} value={pl.y1_mm} onChange={(v) => set((l) => void (l.y1_mm = v))} />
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
      </details>
      <details open>
        <summary>5 Stiffeners</summary>
        <div class="body">
          <Num label="Spacing s" unit="mm" field="stiffeners.spacing_mm" errors={errors} value={inp.stiffeners.spacing_mm} onChange={(v) => update((d) => void (d.stiffeners.spacing_mm = v))} />
          <div class="hint">{n} stiffener{n === 1 ? '' : 's'} at x = s, 2s, …</div>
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
      </details>
      <GirdersPanel inp={inp} update={update} errors={errors} />
      <details open>
        <summary>6 Acceptance criteria (user-defined)</summary>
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
      </details>
    </div>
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

function GirdersPanel({ inp, update, errors }: { inp: ProjectInputs; update: Update; errors: InputError[] }) {
  const g = inp.girders;
  const gs = g?.section;
  const setSec = (s: SectionInput) => update((d) => void (d.girders!.section = s));
  return (
    <details open={!!g}>
      <summary>5b Girders (level 2, optional)</summary>
      <div class="body">
        <label class="field">
          <span>Stiffeners supported by girders</span>
          <input
            type="checkbox"
            style={{ justifySelf: 'start', width: 'auto' }}
            checked={!!g}
            onChange={(e) =>
              update((d) => {
                if ((e.target as HTMLInputElement).checked)
                  d.girders = {
                    positions_mm: [d.panel.span_mm / 2],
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
            <label class="field">
              <span>
                Positions along stiffener span <span class="unit">[mm, comma-separated]</span>
              </span>
              <input
                class={errors.some((x) => x.field.startsWith('girders.positions_mm')) ? 'bad' : ''}
                value={g.positions_mm.join(', ')}
                onChange={(e) =>
                  update((d) => {
                    const t = (e.target as HTMLInputElement).value;
                    d.girders!.positions_mm = t.split(',').map((x) => (x.trim() === '' ? NaN : Number(x)));
                  })
                }
              />
            </label>
            <div class="hint">Each girder spans the panel width ({inp.panel.width_mm} mm) between the side boundaries.</div>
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
    </details>
  );
}
