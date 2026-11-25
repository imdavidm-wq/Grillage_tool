// Input model, schema version 2 (Stage 2: stiffeners optionally supported by level-2 girders,
// equipment on stiffeners, girders or plating). Version 1 files are migrated in project.ts.
// Internal units: N, mm, MPa (N/mm²), kg. Conversion happens only at the input boundary (units.ts).

export type EndCondition = 'SS' | 'FF';
export type PlateEdgeCondition = 'clamped' | 'simplySupported';
export type PressureSide = 'plate' | 'stiffener';
export type EffectiveBreadthMethod = 'full' | 'user' | 'faulkner';

export type SectionInput =
  | { type: 'T'; hw_mm: number; tw_mm: number; bf_mm: number; tf_mm: number }
  | { type: 'flat'; h_mm: number; t_mm: number };

export type MemberLoadInput =
  | { kind: 'point'; stiffener: number; P_N: number; x_mm: number; factor: number; label?: string }
  | { kind: 'patch'; stiffener: number; w_N_per_mm: number; x1_mm: number; x2_mm: number; factor: number; label?: string };

/** Level-2 girders spanning the panel width between the side boundaries (schema v2). */
export interface GirderInput {
  /** Positions along the stiffener span, measured from stiffener end A (mm). */
  positions_mm: number[];
  endCondition: EndCondition;
  section: SectionInput;
  effectiveBreadth: { method: EffectiveBreadthMethod; user_mm?: number };
  /** Stiffeners continuous over the girders, or hinged at them (two separate spans). */
  stiffenerConnection: 'continuous' | 'hinged';
}

export type GirderLoadInput =
  | { kind: 'point'; girder: number; P_N: number; x_mm: number; factor: number; label?: string }
  | { kind: 'patch'; girder: number; w_N_per_mm: number; x1_mm: number; x2_mm: number; factor: number; label?: string };

/** Equipment footprint on the plating (route (a)): spread as pressure over the footprint and
 *  routed to the stiffeners by their tributary strips (EQ-26). Local plating is not checked. */
export interface PlateLoadInput {
  P_N: number;
  x1_mm: number;
  x2_mm: number;
  y1_mm: number;
  y2_mm: number;
  factor: number;
  label?: string;
}

export interface ProjectInputs {
  structureType: 'minorBulkhead';
  title: string;
  panel: {
    /** Width across the stiffeners (stiffeners at x = s, 2s, … < width). */
    width_mm: number;
    /** Stiffener span between supporting boundaries (centre-to-centre, P-11). */
    span_mm: number;
  };
  plate: { t_mm: number; edgeCondition: PlateEdgeCondition };
  material: { E_MPa: number; nu: number; rho_kg_m3: number; sigmaY_MPa: number };
  pressure: { value: number; unit: 'MPa' | 'kPa'; side: PressureSide };
  stiffeners: {
    spacing_mm: number;
    endCondition: EndCondition;
    section: SectionInput;
    effectiveBreadth: { method: EffectiveBreadthMethod; user_mm?: number };
  };
  /** Equipment loads applied directly to a named stiffener (route (d), proposal 04 §6 M4). */
  memberLoads: MemberLoadInput[];
  /** null = no girders (one-level panel). */
  girders: GirderInput | null;
  girderLoads: GirderLoadInput[];
  plateLoads: PlateLoadInput[];
  criteria: {
    /** σ_allow = fBending · σy (member, both fibres). User-defined, no default. */
    fBending: number;
    /** τ_allow = fShear · σy/√3. */
    fShear: number;
    /** Plate panel σ_allow = fPlate · σy. */
    fPlate: number;
    /** Member deflection limit L / n. */
    memberDeflectionRatio: number;
    /** Optional plate deflection limit b / n (null = not checked). */
    plateDeflectionRatio: number | null;
  };
}
