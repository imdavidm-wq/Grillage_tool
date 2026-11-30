// Sample Grillage 1 (SG-1), Parsanejad (1972): published academic specimen, not vessel data.
// Source: S. Parsanejad, "Ultimate strength analysis of plate grillage under combined loads using
// a grid model", PhD dissertation, Lehigh University, 1972 (microfilm 1973); local copy in
// references/validation/ (not committed). Text: §3.2, printed pp. 37-39 (PDF pp. 50-52); Table 1,
// printed p. 63 (PDF p. 76; scanned, the extracted text is unreadable); geometry Fig. 19.
//   plate t = 0.315 in (8 mm), b/t = 76.2 (b = 24 in = 609.6 mm), a/b = 2.0 (a = 48 in = 1219.2 mm),
//   four T longitudinals at 24 in, four T transverses at 48 in, σy = 37.0 ksi (255.1 MPa),
//   all four edges simply supported.
// Overall 120 in × 240 in (3048 × 6096 mm) follows from five bays each way.
// Section dimensions as entered in the tool run "Validation Siamak 1972" (references/validation/,
// from Fig. 19 / Table 1): TO CONFIRM against the scanned Table 1 when it can be read.
// Lateral pressure 48 kPa and the acceptance factors are the values of that tool run; they are
// not from the thesis (the thesis loads to collapse with axial compression).
import type { ProjectInputs } from '../../../src/engine/types';

export const IN = 25.4;

export function sg1(): ProjectInputs {
  return {
    structureType: 'minorBulkhead',
    // A ship bottom grillage (thesis Fig. 1): deck-type names (longitudinals, transverses).
    panelPlane: 'deck',
    title: 'SG-1 (Parsanejad 1972), lateral pressure only',
    boundary: { shape: 'rectangle', width_mm: 120 * IN, span_mm: 240 * IN },
    plate: { t_mm: 8, edgeCondition: 'clamped' },
    material: { E_MPa: 200_000, nu: 0.3, rho_kg_m3: 7850, sigmaY_MPa: 255.1 },
    pressure: { value: 48, unit: 'kPa', side: 'plate' },
    stiffeners: {
      spacing_mm: 24 * IN,
      endCondition: 'SS',
      section: { type: 'T', hw_mm: 149.35, tw_mm: 7.11, bf_mm: 76.2, tf_mm: 14.22 },
      effectiveBreadth: { method: 'faulkner' },
    },
    memberLoads: [],
    girders: null,
    girderLoads: [],
    transverses: {
      spacing_mm: 48 * IN,
      endCondition: 'SS',
      section: { type: 'T', hw_mm: 248.92, tw_mm: 9.14, bf_mm: 127, tf_mm: 18.29 },
      effectiveBreadth: { method: 'faulkner' },
      connection: 'continuous',
    },
    vgirders: null,
    plateSpansTo: 'auto',
    loadPathOrder: 'stiffness',
    plateLoads: [],
    criteria: { fBending: 0.8, fShear: 0.8, fPlate: 0.8, memberDeflectionRatio: 250, plateDeflectionRatio: null },
  };
}
