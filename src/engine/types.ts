// Input model, schema version 7 (v6: vertical primary girders, Stage 4; v7: quick-design settings, Stage 5).
// v2 added girders and equipment on girders/plating; v3 replaced `panel` by `boundary` and
// added the major-bulkhead (circular) template; v4 added transverse stiffeners and the choice
// of which family the plating spans to; v5 added the Method A load-path order and plateSpansTo
// 'auto'. Older files are migrated in project.ts.
// Internal units: N, mm, MPa (N/mm²), kg. Conversion happens only at the input boundary (units.ts).

export type EndCondition = 'SS' | 'FF';
export type PlateEdgeCondition = 'clamped' | 'simplySupported';
export type PressureSide = 'plate' | 'stiffener';
export type EffectiveBreadthMethod = 'full' | 'user' | 'faulkner';
/** Template (v6): minor bulkhead and deck are rectangular, a major bulkhead circular. The type
 *  also sets the member names (bulkhead: vertical / horizontal; deck: longitudinal / transverse). */
export type StructureType = 'minorBulkhead' | 'majorBulkhead' | 'deck';
/** Plane of the panel, derived from the structure type: names only, no effect on the numbers. */
export type PanelPlane = 'bulkhead' | 'deck';
export const planeOf = (t: StructureType): PanelPlane => (t === 'deck' ? 'deck' : 'bulkhead');

/** Member families (geometry.ts uses the same names). */
export type FamilyKey = 'stiffener' | 'transverse' | 'girder' | 'vgirder';

/** Quick-design proportions (EQ-Q1, user-defined heuristics, not design rules):
 *  T: t_w = tw·h_w, b_f = bf·h_w, t_f = tf·h_w; flat bar: t = t·h. */
export type RatioSet = { type: 'T'; tw: number; bf: number; tf: number } | { type: 'flat'; t: number };

/** Quick-design settings (Stage 5), stored with the design. All values are the user's. */
export interface QuickDesignInput {
  /** Available plate thicknesses, mm (thicknesses round up to the next one, EQ-Q2). */
  stock_mm: number[];
  /** Depths and widths round up to a multiple of this, mm. */
  increment_mm: number;
  /** Minimum fabrication dimensions, applied after rounding (EQ-Q2). */
  min: { t_mm: number; hw_mm: number; bf_mm: number };
  /** Ratio set per family; a family without one cannot use quick design. */
  ratios: Partial<Record<FamilyKey, RatioSet>>;
  /** Last section generated per family (for the report); ignored if the section was edited since. */
  applied: Partial<Record<FamilyKey, { hw_mm: number; raw: Record<string, number>; section: SectionInput }>>;
}

export type SectionInput =
  | { type: 'T'; hw_mm: number; tw_mm: number; bf_mm: number; tf_mm: number }
  | { type: 'flat'; h_mm: number; t_mm: number };

/** Plan boundary. Coordinates: rectangle from its bottom-left corner; circle from its centre. */
export type BoundaryInput =
  | {
      shape: 'rectangle';
      /** Width across the stiffeners (stiffeners at x = s, 2s, … < width). */
      width_mm: number;
      /** Stiffener span between supporting boundaries (centre-to-centre, P-11). */
      span_mm: number;
    }
  | {
      shape: 'circle';
      radius_mm: number;
      /** true: stiffeners at x = 0, ±s, ±2s …; false: at x = ±s/2, ±3s/2 … (|x| < R). */
      stiffenerOnCentreline: boolean;
    };

/** Positions along a member are measured from its end A (bottom end of a stiffener, left end of a girder). */
export type MemberLoadInput =
  | { kind: 'point'; stiffener: number; P_N: number; x_mm: number; factor: number; label?: string }
  | { kind: 'patch'; stiffener: number; w_N_per_mm: number; x1_mm: number; x2_mm: number; factor: number; label?: string };

/** Level-2 girders running across the stiffeners (parallel to x). */
export interface GirderInput {
  /** Plan y of each girder: from the bottom boundary (rectangle) or from the centre (circle, may be negative). */
  positions_mm: number[];
  endCondition: EndCondition;
  section: SectionInput;
  effectiveBreadth: { method: EffectiveBreadthMethod; user_mm?: number };
  /** Stiffeners continuous over the girders, or hinged at them (two separate spans). */
  stiffenerConnection: 'continuous' | 'hinged';
}

/** Transverse stiffeners: parallel to the girders, crossing the (vertical) stiffeners. Each bay
 *  between girders, or between a girder and the boundary, is divided into equal parts no longer
 *  than `spacing_mm`. */
export interface TransverseInput {
  spacing_mm: number;
  endCondition: EndCondition;
  section: SectionInput;
  effectiveBreadth: { method: EffectiveBreadthMethod; user_mm?: number };
  /** Continuous over the stiffeners, or intercostal (fitted between them: hinged at each stiffener). */
  connection: 'continuous' | 'intercostal';
}

/** Vertical primary girders (Stage 4): parallel to the stiffeners, at user plan x positions,
 *  crossing the horizontal girders and transverses at the same level. On a bulkhead these are the
 *  vertical webs; on a deck the longitudinal girders. Crossings with the horizontal girders are
 *  continuous (both members connected). A stiffener at the same x is replaced by the girder (EQ-W20). */
export interface VGirderInput {
  /** Plan x of each vertical girder: from the left boundary (rectangle) or the centre (circle). */
  positions_mm: number[];
  endCondition: EndCondition;
  section: SectionInput;
  effectiveBreadth: { method: EffectiveBreadthMethod; user_mm?: number };
}

export type GirderLoadInput =
  | { kind: 'point'; girder: number; P_N: number; x_mm: number; factor: number; label?: string }
  | { kind: 'patch'; girder: number; w_N_per_mm: number; x1_mm: number; x2_mm: number; factor: number; label?: string };

/** Equipment footprint on the plating (route (a)), in plan coordinates of the boundary: spread as
 *  pressure over the footprint and routed to the stiffeners by their tributary strips (EQ-26).
 *  Local plating is not checked. */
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
  /** Template: minor bulkhead = rectangular boundary; major bulkhead = circular boundary. */
  structureType: StructureType;
  title: string;
  boundary: BoundaryInput;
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
  /** null = no transverse stiffeners. */
  transverses: TransverseInput | null;
  /** null = no vertical primary girders (Stage 4). */
  vgirders: VGirderInput | null;
  /** Family the plating spans to (P-05; normally the closer-spaced one). 'transverses' needs
   *  transverses; 'auto' picks the closer-spaced family (P-23, resolvePlateSpansTo in geometry.ts). */
  plateSpansTo: 'stiffeners' | 'transverses' | 'auto';
  /** Method A (series) hierarchy (P-24): 'stiffness' ranks the families by single-span stiffness
   *  k = c·EI/L³, the softer supported by the stiffer; 'declared' keeps the fixed order by member
   *  type (transverses → stiffeners → girders). Method B (the verdict) does not depend on it. */
  loadPathOrder: 'stiffness' | 'declared';
  plateLoads: PlateLoadInput[];
  /** Stage 5 quick-design settings; null = not set up (older projects). */
  quickDesign: QuickDesignInput | null;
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
