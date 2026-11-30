// Project file save/load (Addendum B item 2; proposal 04 §2).
// Human-readable JSON with a format tag and schema version; validated on load;
// nothing is loaded partially. Older schema versions are migrated by explicit functions.

import type { ProjectInputs } from './types';
import { validateInputs } from './validate';
import { ENGINE_VERSION } from './run';

export const PROJECT_FORMAT = 'grillage-tool-project';
export const SCHEMA_VERSION = 7;

export interface ProjectFile {
  format: typeof PROJECT_FORMAT;
  schemaVersion: number;
  savedWith: string;
  savedAt: string;
  inputs: ProjectInputs;
  notes?: string;
  /** Stage 5: a saved design to compare against (its own inputs, validated like the design). */
  baseline?: Baseline | null;
}

export interface Baseline {
  label: string;
  savedAt: string;
  inputs: ProjectInputs;
}

export function serialiseProject(inputs: ProjectInputs, notes = '', now = new Date(), baseline: Baseline | null = null): string {
  const file: ProjectFile = {
    format: PROJECT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    savedWith: ENGINE_VERSION,
    savedAt: now.toISOString(),
    inputs,
    notes,
    baseline,
  };
  return JSON.stringify(file, null, 2) + '\n';
}

export type LoadResult =
  | { ok: true; inputs: ProjectInputs; notes: string; migratedFrom: number | null; baseline: Baseline | null }
  | { ok: false; errors: string[] };

/** Migrations: key = version migrated FROM. Each is explicit and tested (V-R3). */
const MIGRATIONS: Record<number, (inputs: unknown) => unknown> = {
  // v1 → v2: girders, girder loads and plate (footprint) loads introduced in Stage 2.
  // A v1 project is a one-level panel, so: no girders and no new loads.
  1: (inputs) => {
    if (typeof inputs !== 'object' || inputs === null) return inputs;
    return { ...(inputs as Record<string, unknown>), girders: null, girderLoads: [], plateLoads: [] };
  },
  // v2 → v3: `panel` replaced by `boundary` (rectangle or circle) in Stage 3. A v2 project is a
  // rectangular minor bulkhead, so the panel becomes a rectangular boundary; nothing else changes.
  2: (inputs) => {
    if (typeof inputs !== 'object' || inputs === null) return inputs;
    const { panel, ...rest } = inputs as Record<string, unknown>;
    if (typeof panel !== 'object' || panel === null) return inputs;
    const p = panel as Record<string, unknown>;
    return { ...rest, boundary: { shape: 'rectangle', width_mm: p.width_mm, span_mm: p.span_mm } };
  },
  // v3 → v4: transverse stiffeners introduced. A v3 project has none, and its plating spans to the stiffeners.
  3: (inputs) => {
    if (typeof inputs !== 'object' || inputs === null) return inputs;
    return { ...(inputs as Record<string, unknown>), transverses: null, plateSpansTo: 'stiffeners' };
  },
  // v4 → v5: Method A load-path order introduced (P-24). A v4 project used the fixed order by
  // member type, so it keeps it ('declared') and its plateSpansTo: results are unchanged. Panel
  // plane (names only) introduced: older projects were bulkheads by name.
  4: (inputs) => {
    if (typeof inputs !== 'object' || inputs === null) return inputs;
    return { ...(inputs as Record<string, unknown>), loadPathOrder: 'declared', panelPlane: 'bulkhead' };
  },
  // v5 → v6 (Stage 4): vertical primary girders introduced (a v5 project has none), and the deck
  // became a structure type: a v5 minor bulkhead named as a deck (panelPlane 'deck') is a deck;
  // panelPlane is removed (names now follow the structure type).
  5: (inputs) => {
    if (typeof inputs !== 'object' || inputs === null) return inputs;
    const { panelPlane, ...rest } = inputs as Record<string, unknown>;
    const structureType = panelPlane === 'deck' && rest.structureType === 'minorBulkhead' ? 'deck' : rest.structureType;
    return { ...rest, structureType, vgirders: null };
  },
  // v6 → v7 (Stage 5): quick-design settings introduced; a v6 project has none (null).
  6: (inputs) => {
    if (typeof inputs !== 'object' || inputs === null) return inputs;
    return { ...(inputs as Record<string, unknown>), quickDesign: null };
  },
};

export function parseProject(text: string): LoadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [`Not valid JSON: ${(e as Error).message}`] };
  }
  if (typeof raw !== 'object' || raw === null) return { ok: false, errors: ['File is not a JSON object.'] };
  const f = raw as Record<string, unknown>;
  if (f.format !== PROJECT_FORMAT)
    return { ok: false, errors: [`Not a Grillage Tool project file (format tag "${String(f.format)}").`] };
  const ver = f.schemaVersion;
  if (typeof ver !== 'number' || !Number.isInteger(ver) || ver < 1)
    return { ok: false, errors: ['Missing or invalid schemaVersion.'] };
  if (ver > SCHEMA_VERSION)
    return {
      ok: false,
      errors: [`File uses schema version ${ver}, newer than this application understands (${SCHEMA_VERSION}). Use a newer version of the tool.`],
    };
  const main = migrateInputs(f.inputs, ver);
  if (!main.ok) return { ok: false, errors: main.errors };
  // The baseline (Stage 5) is a second design in the same file: same migration and validation, and
  // the file is refused if it is invalid (nothing is loaded partially).
  let baseline: Baseline | null = null;
  const bl = f.baseline;
  if (bl !== undefined && bl !== null) {
    if (typeof bl !== 'object') return { ok: false, errors: ['baseline: must be an object or null.'] };
    const b = bl as Record<string, unknown>;
    const r = migrateInputs(b.inputs, ver);
    if (!r.ok) return { ok: false, errors: r.errors.map((e) => `baseline: ${e}`) };
    baseline = { label: typeof b.label === 'string' ? b.label : 'Baseline', savedAt: typeof b.savedAt === 'string' ? b.savedAt : '', inputs: r.inputs };
  }
  return { ok: true, inputs: main.inputs, notes: typeof f.notes === 'string' ? f.notes : '', migratedFrom: ver < SCHEMA_VERSION ? ver : null, baseline };
}

function migrateInputs(raw: unknown, ver: number): { ok: true; inputs: ProjectInputs } | { ok: false; errors: string[] } {
  let inputs: unknown = raw;
  for (let v = ver; v < SCHEMA_VERSION; v++) {
    const m = MIGRATIONS[v];
    if (!m) return { ok: false, errors: [`No migration available from schema version ${v}.`] };
    inputs = m(inputs);
  }
  const shapeErrors = checkShape(inputs);
  if (shapeErrors.length) return { ok: false, errors: shapeErrors };
  const inp = inputs as ProjectInputs;
  const valErrors = validateInputs(inp);
  if (valErrors.length) return { ok: false, errors: valErrors.map((e) => `${e.field}: ${e.message}`) };
  return { ok: true, inputs: inp };
}

/** Structural check before value validation, so that missing objects give clear messages. */
function checkShape(x: unknown): string[] {
  const errs: string[] = [];
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObj(x)) return ['inputs: missing or not an object.'];
  if (x.structureType !== 'minorBulkhead' && x.structureType !== 'majorBulkhead' && x.structureType !== 'deck')
    errs.push('inputs.structureType: must be "minorBulkhead", "deck" or "majorBulkhead" in this version.');
  if (isObj(x.boundary) && x.boundary.shape !== 'rectangle' && x.boundary.shape !== 'circle')
    errs.push('inputs.boundary.shape: must be "rectangle" or "circle".');
  for (const k of ['boundary', 'plate', 'material', 'pressure', 'stiffeners', 'criteria'])
    if (!isObj(x[k])) errs.push(`inputs.${k}: missing or not an object.`);
  if (!Array.isArray(x.memberLoads)) errs.push('inputs.memberLoads: missing or not a list.');
  if (!Array.isArray(x.girderLoads)) errs.push('inputs.girderLoads: missing or not a list.');
  if (!Array.isArray(x.plateLoads)) errs.push('inputs.plateLoads: missing or not a list.');
  if (x.girders !== null) {
    if (!isObj(x.girders)) errs.push('inputs.girders: must be null or an object.');
    else {
      if (!Array.isArray(x.girders.positions_mm)) errs.push('inputs.girders.positions_mm: missing or not a list.');
      if (!isObj(x.girders.section)) errs.push('inputs.girders.section: missing or not an object.');
      if (!isObj(x.girders.effectiveBreadth)) errs.push('inputs.girders.effectiveBreadth: missing or not an object.');
    }
  }
  if (x.quickDesign !== null) {
    if (!isObj(x.quickDesign)) errs.push('inputs.quickDesign: must be null or an object.');
    else {
      if (!Array.isArray(x.quickDesign.stock_mm)) errs.push('inputs.quickDesign.stock_mm: missing or not a list.');
      for (const k of ['min', 'ratios', 'applied']) if (!isObj(x.quickDesign[k])) errs.push(`inputs.quickDesign.${k}: missing or not an object.`);
    }
  }
  if (x.vgirders !== null) {
    if (!isObj(x.vgirders)) errs.push('inputs.vgirders: must be null or an object.');
    else {
      if (!Array.isArray(x.vgirders.positions_mm)) errs.push('inputs.vgirders.positions_mm: missing or not a list.');
      if (!isObj(x.vgirders.section)) errs.push('inputs.vgirders.section: missing or not an object.');
      if (!isObj(x.vgirders.effectiveBreadth)) errs.push('inputs.vgirders.effectiveBreadth: missing or not an object.');
    }
  }
  if (x.transverses !== null) {
    if (!isObj(x.transverses)) errs.push('inputs.transverses: must be null or an object.');
    else {
      if (!isObj(x.transverses.section)) errs.push('inputs.transverses.section: missing or not an object.');
      if (!isObj(x.transverses.effectiveBreadth)) errs.push('inputs.transverses.effectiveBreadth: missing or not an object.');
    }
  }
  if (isObj(x.stiffeners)) {
    if (!isObj(x.stiffeners.section)) errs.push('inputs.stiffeners.section: missing or not an object.');
    if (!isObj(x.stiffeners.effectiveBreadth)) errs.push('inputs.stiffeners.effectiveBreadth: missing or not an object.');
  }
  if (typeof x.title !== 'string') errs.push('inputs.title: must be text.');
  return errs;
}
