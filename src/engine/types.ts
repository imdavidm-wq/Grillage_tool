// Input model, schema version 1 (Stage 1 scope: one-level stiffened panel, proposal 04 §5).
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
