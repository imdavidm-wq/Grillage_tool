// Input rail (feedback round 1): three summary cards — geometry & material, loads, acceptance
// criteria — each opening a dialog that holds the fields. The page stays one screen high; the
// calculation keeps running behind an open dialog (auto-run), so the results update as you type.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { planeOf, type ProjectInputs, type SectionInput } from '../engine/types';
import type { InputError } from '../engine/validate';
import { familyWords, transversePositions, stiffenerPositions } from '../engine/geometry';
import { InputSection, type Section } from './InputsPanel';
import { Info } from './learn/Learn';

type Update = (fn: (d: ProjectInputs) => void) => void;
type Group = 'geometry' | 'loads' | 'criteria';

/** Field-name prefixes of each section, for error badges. */
const SECTION_FIELDS: Record<Section, string[]> = {
  structure: ['structureType', 'boundary', 'plate', 'geometry', 'structure'],
  stiffeners: ['stiffeners', 'section', 'effectiveBreadth'],
  transverses: ['transverses'],
  girders: ['girders.', 'girders'],
  vgirders: ['vgirders'],
  material: ['material'],
  loadpath: ['plateSpansTo', 'loadPathOrder'],
  loads: ['pressure', 'memberLoads', 'girderLoads', 'plateLoads'],
  criteria: ['criteria'],
};
const GROUP_SECTIONS: Record<Group, Section[]> = {
  geometry: ['structure', 'stiffeners', 'transverses', 'girders', 'vgirders', 'material', 'loadpath'],
  loads: ['loads'],
  criteria: ['criteria'],
};
const sectionErrors = (errors: InputError[], s: Section) =>
  errors.filter((e) => SECTION_FIELDS[s].some((p) => e.field === p || e.field.startsWith(p.endsWith('.') ? p : `${p}.`) || e.field.startsWith(`${p}[`))).length;

const secText = (s: SectionInput) => (s.type === 'T' ? `T ${s.hw_mm}×${s.tw_mm} + ${s.bf_mm}×${s.tf_mm}` : `FB ${s.h_mm}×${s.t_mm}`);

function Dialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} class="inputdlg" onClose={onClose} onCancel={onClose}>
      <div class="dlghead">
        <b>{title}</b>
        <span class="muted">Results update behind this window as you type.</span>
        <button class="small-btn" onClick={onClose} aria-label="Close">Done</button>
      </div>
      {children}
    </dialog>
  );
}

export function InputRail({ inp, update, errors }: { inp: ProjectInputs; update: Update; errors: InputError[] }) {
  const [open, setOpen] = useState<Group | null>(null);
  const [sub, setSub] = useState<Section>('structure');
  const names = familyWords(planeOf(inp.structureType));
  const bd = inp.boundary;
  const nS = stiffenerPositions(inp).length;
  const nT = inp.transverses ? transversePositions(inp).length : 0;
  const groupErrors = (g: Group) => GROUP_SECTIONS[g].reduce((a, s) => a + sectionErrors(errors, s), 0);
  const p = inp.pressure;
  const c = inp.criteria;
  const SUB_LABEL: Record<Section, string> = {
    structure: 'Structure & plating',
    stiffeners: `${names.stiffener.one}s`,
    transverses: 'Transverse stiffeners',
    girders: `${names.girder.one}s`,
    vgirders: `${names.vgirder.one}s`,
    material: 'Material',
    loadpath: 'Load path',
    loads: 'Loads',
    criteria: 'Criteria',
  };
  const card = (g: Group, title: string, lines: (string | false | null)[], first?: Section) => {
    const n = groupErrors(g);
    return (
      <div class={`railcard${n ? ' bad' : ''}`} data-learn={`rail.${g}`}>
        <div class="railhead">
          <b>
            {title} <Info id={`rail.${g}`} />
          </b>
          {n > 0 && <span class="errbadge" title="Input errors">{n}</span>}
          <button
            class="small-btn"
            onClick={() => {
              setOpen(g);
              setSub(first ?? GROUP_SECTIONS[g][0]!);
            }}
          >
            Edit
          </button>
        </div>
        <ul>
          {lines.filter(Boolean).map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </div>
    );
  };
  return (
    <div class="rail">
      {card('geometry', '1 Geometry & material', [
        inp.title,
        `${inp.structureType === 'majorBulkhead' ? 'Major bulkhead' : inp.structureType === 'deck' ? 'Deck panel' : 'Minor bulkhead'}: ${bd.shape === 'rectangle' ? `${bd.width_mm} × ${bd.span_mm} mm` : `circle R ${bd.radius_mm} mm`}, plate ${inp.plate.t_mm} mm`,
        `${nS} ${names.stiffener.many} @ ${inp.stiffeners.spacing_mm}: ${secText(inp.stiffeners.section)}`,
        inp.transverses && `${nT} transverse stiffeners ≤ ${inp.transverses.spacing_mm}: ${secText(inp.transverses.section)}`,
        inp.girders && `${inp.girders.positions_mm.length} ${names.girder.many}: ${secText(inp.girders.section)}`,
        inp.vgirders && `${inp.vgirders.positions_mm.length} ${names.vgirder.many}: ${secText(inp.vgirders.section)}`,
        `E ${inp.material.E_MPa / 1000} GPa, σy ${inp.material.sigmaY_MPa} MPa`,
        (inp.girders || inp.transverses || inp.vgirders) && `Method A order: ${inp.loadPathOrder === 'stiffness' ? 'by stiffness' : 'by member type'}`,
      ])}
      {card('loads', '2 Loads', [
        `p = ${p.value} ${p.unit} on the ${p.side === 'plate' ? 'plated' : 'stiffener'} side`,
        inp.memberLoads.length > 0 && `${inp.memberLoads.length} load${inp.memberLoads.length > 1 ? 's' : ''} on ${names.stiffener.many}`,
        inp.girderLoads.length > 0 && `${inp.girderLoads.length} load${inp.girderLoads.length > 1 ? 's' : ''} on ${names.girder.many}`,
        inp.plateLoads.length > 0 && `${inp.plateLoads.length} footprint${inp.plateLoads.length > 1 ? 's' : ''} on plating`,
      ])}
      {card('criteria', '3 Acceptance criteria', [
        `σ ≤ ${c.fBending}·σy (members), ${c.fPlate}·σy (plate)`,
        `τ ≤ ${c.fShear}·σy/√3; δ ≤ L/${c.memberDeflectionRatio}${c.plateDeflectionRatio !== null ? `, plate b/${c.plateDeflectionRatio}` : ''}`,
        'User-defined placeholders',
      ])}
      <Dialog open={open !== null} title={open === 'geometry' ? 'Geometry & material' : open === 'loads' ? 'Loads' : 'Acceptance criteria (user-defined)'} onClose={() => setOpen(null)}>
        {open && GROUP_SECTIONS[open].length > 1 && (
          <nav class="subtabs">
            {GROUP_SECTIONS[open].map((s) => {
              const n = sectionErrors(errors, s);
              return (
                <button key={s} class={sub === s ? 'on' : ''} onClick={() => setSub(s)}>
                  {SUB_LABEL[s]}
                  {s === 'transverses' && !inp.transverses ? ' (none)' : ''}
                  {s === 'girders' && !inp.girders ? ' (none)' : ''}
                  {s === 'vgirders' && !inp.vgirders ? ' (none)' : ''}
                  {n > 0 && <span class="errbadge">{n}</span>}
                </button>
              );
            })}
          </nav>
        )}
        <div class="dlgbody inputs">{open && <InputSection inp={inp} update={update} errors={errors} section={GROUP_SECTIONS[open].includes(sub) ? sub : GROUP_SECTIONS[open][0]!} />}</div>
      </Dialog>
    </div>
  );
}
