// Invented, round-number examples (generic and unclassified; Addendum B item 3).
// Not defaults: material and criteria values are illustrative only.
import type { ProjectInputs, QuickDesignInput } from './types';

/** Invented quick-design settings (Stage 5): EXAMPLE ONLY, not design rules or a real stock list.
 *  Every value is meant to be replaced by the user's own (EQ-Q1/Q2 are user-defined). */
export function exampleQuickDesign(): QuickDesignInput {
  const T = { type: 'T' as const, tw: 0.06, bf: 0.45, tf: 0.08 };
  return {
    stock_mm: [6, 8, 10, 12, 15, 20, 25, 30, 40],
    increment_mm: 5,
    min: { t_mm: 6, hw_mm: 50, bf_mm: 50 },
    ratios: { stiffener: { ...T }, transverse: { ...T }, girder: { type: 'T', tw: 0.03, bf: 0.4, tf: 0.05 }, vgirder: { type: 'T', tw: 0.03, bf: 0.4, tf: 0.05 } },
    applied: {},
  };
}

export function exampleInputs(): ProjectInputs {
  return {
    structureType: 'minorBulkhead',
    title: 'Example minor bulkhead (invented data)',
    boundary: { shape: 'rectangle', width_mm: 3000, span_mm: 2000 },
    plate: { t_mm: 8, edgeCondition: 'clamped' },
    material: { E_MPa: 200_000, nu: 0.3, rho_kg_m3: 7850, sigmaY_MPa: 355 },
    pressure: { value: 50, unit: 'kPa', side: 'plate' },
    stiffeners: {
      spacing_mm: 500,
      endCondition: 'SS',
      section: { type: 'T', hw_mm: 150, tw_mm: 8, bf_mm: 60, tf_mm: 10 },
      effectiveBreadth: { method: 'faulkner' },
    },
    memberLoads: [{ kind: 'point', stiffener: 3, P_N: 5000, x_mm: 800, factor: 1.5, label: 'Equipment bracket' }],
    girders: null,
    girderLoads: [],
    transverses: null,
    vgirders: null,
    plateSpansTo: 'auto',
    loadPathOrder: 'stiffness',
    plateLoads: [],
    quickDesign: exampleQuickDesign(),
    criteria: { fBending: 0.8, fShear: 0.8, fPlate: 0.8, memberDeflectionRatio: 250, plateDeflectionRatio: null },
  };
}

/** Invented two-level example (seed case B12 geometry): one horizontal girder at mid-height. */
export function exampleWithGirder(): ProjectInputs {
  const e = exampleInputs();
  e.title = 'Example minor bulkhead with girder (invented data)';
  e.pressure = { value: 100, unit: 'kPa', side: 'plate' };
  e.memberLoads = [];
  e.girders = {
    positions_mm: [1000],
    endCondition: 'SS',
    section: { type: 'T', hw_mm: 350, tw_mm: 10, bf_mm: 150, tf_mm: 15 },
    effectiveBreadth: { method: 'faulkner' },
    stiffenerConnection: 'continuous',
  };
  e.girderLoads = [];
  e.plateLoads = [];
  return e;
}

/** Invented major bulkhead (R = 3500 mm, as in seed case B11): vertical stiffeners on two
 *  horizontal primary girders, all ending at the hull. Round numbers; not a real design. */
export function exampleMajorBulkhead(): ProjectInputs {
  return {
    structureType: 'majorBulkhead',
    title: 'Example major bulkhead (invented data)',
    boundary: { shape: 'circle', radius_mm: 3500, stiffenerOnCentreline: true },
    plate: { t_mm: 12, edgeCondition: 'clamped' },
    material: { E_MPa: 200_000, nu: 0.3, rho_kg_m3: 7850, sigmaY_MPa: 355 },
    pressure: { value: 100, unit: 'kPa', side: 'plate' },
    stiffeners: {
      spacing_mm: 600,
      endCondition: 'SS',
      section: { type: 'T', hw_mm: 200, tw_mm: 10, bf_mm: 100, tf_mm: 15 },
      effectiveBreadth: { method: 'faulkner' },
    },
    memberLoads: [],
    girders: {
      positions_mm: [-1200, 1200],
      endCondition: 'SS',
      section: { type: 'T', hw_mm: 600, tw_mm: 15, bf_mm: 250, tf_mm: 25 },
      effectiveBreadth: { method: 'faulkner' },
      stiffenerConnection: 'continuous',
    },
    girderLoads: [],
    transverses: null,
    vgirders: null,
    plateSpansTo: 'auto',
    loadPathOrder: 'stiffness',
    plateLoads: [],
    quickDesign: exampleQuickDesign(),
    criteria: { fBending: 0.8, fShear: 0.8, fPlate: 0.8, memberDeflectionRatio: 250, plateDeflectionRatio: null },
  };
}

/** Invented three-level major bulkhead: plating spans to closely spaced transverse stiffeners,
 *  which are carried by vertical stiffeners, which are carried by two primary girders, all
 *  ending at the hull. Round numbers; not a real design. */
export function exampleMajorBulkheadThreeLevel(): ProjectInputs {
  const e = exampleMajorBulkhead();
  e.title = 'Example major bulkhead, three levels (invented data)';
  e.stiffeners.spacing_mm = 900;
  e.stiffeners.section = { type: 'T', hw_mm: 300, tw_mm: 12, bf_mm: 120, tf_mm: 18 };
  e.transverses = {
    spacing_mm: 600,
    endCondition: 'SS',
    section: { type: 'T', hw_mm: 120, tw_mm: 8, bf_mm: 60, tf_mm: 10 },
    effectiveBreadth: { method: 'faulkner' },
    connection: 'continuous',
  };
  return e;
}

/** Invented deck grillage (Stage 4): longitudinals continuous through transverse stiffeners (deck
 *  beams), one longitudinal girder on the centre line crossing two transverse girders, all simply
 *  supported at the boundary. Round numbers; not a real design. */
export function exampleDeckGrillage(): ProjectInputs {
  const e = exampleInputs();
  e.structureType = 'deck';
  e.title = 'Example deck grillage (invented data)';
  e.boundary = { shape: 'rectangle', width_mm: 6000, span_mm: 9000 };
  e.plate = { t_mm: 10, edgeCondition: 'clamped' };
  e.pressure = { value: 30, unit: 'kPa', side: 'plate' };
  e.stiffeners = { spacing_mm: 600, endCondition: 'SS', section: { type: 'T', hw_mm: 150, tw_mm: 8, bf_mm: 80, tf_mm: 10 }, effectiveBreadth: { method: 'faulkner' } };
  e.memberLoads = [];
  e.transverses = { spacing_mm: 1500, endCondition: 'SS', section: { type: 'T', hw_mm: 250, tw_mm: 10, bf_mm: 100, tf_mm: 12 }, effectiveBreadth: { method: 'faulkner' }, connection: 'continuous' };
  e.girders = { positions_mm: [3000, 6000], endCondition: 'SS', section: { type: 'T', hw_mm: 500, tw_mm: 12, bf_mm: 200, tf_mm: 20 }, effectiveBreadth: { method: 'faulkner' }, stiffenerConnection: 'continuous' };
  e.vgirders = { positions_mm: [3000], endCondition: 'SS', section: { type: 'T', hw_mm: 500, tw_mm: 12, bf_mm: 200, tf_mm: 20 }, effectiveBreadth: { method: 'faulkner' } };
  return e;
}

/** Invented major bulkhead with two vertical webs crossing the two horizontal girders (Stage 4). */
export function exampleMajorBulkheadWebs(): ProjectInputs {
  const e = exampleMajorBulkhead();
  e.title = 'Example major bulkhead with vertical webs (invented data)';
  e.vgirders = { positions_mm: [-1800, 1800], endCondition: 'SS', section: { type: 'T', hw_mm: 600, tw_mm: 15, bf_mm: 250, tf_mm: 25 }, effectiveBreadth: { method: 'faulkner' } };
  return e;
}

/** Published academic specimen (not vessel data): Sample Grillage 1 of S. Parsanejad, "Ultimate
 *  strength analysis of plate grillage under combined loads using a grid model", PhD dissertation,
 *  Lehigh University, 1972 (microfilm 1973); local copy in references/validation/ (not committed).
 *  Geometry from Fig. 19 (printed p. 79, PDF p. 92): 240 in × 120 in, four T longitudinals at 24 in,
 *  four T transverses at 48 in, all edges simply supported, pressure on the plated side.
 *  Table 1 (printed p. 63, PDF p. 76, read from the rendered scan 2026-12-01): t = 0.315 in;
 *  longitudinal web 5.88 × 0.28 in, flange 3.00 × 0.56 in; transverse web 9.80 × 0.36 in, flange
 *  5.00 × 0.72 in; σ_yp = 37.0 ksi (255.1 MPa). E is not stated in the thesis: 200 000 MPa assumed.
 *  The thesis loads to collapse with axial compression; here lateral pressure only, at the 48 kPa of
 *  the engineering lead's first run. Acceptance factors are the usual placeholders. */
export function exampleParsanejadSG1(): ProjectInputs {
  return {
    // A ship bottom grillage (thesis Fig. 1): deck-type panel (longitudinals, transverses).
    structureType: 'deck',
    title: 'SG-1, Parsanejad (1972) Lehigh test grillage, lateral pressure only',
    boundary: { shape: 'rectangle', width_mm: 120 * IN_MM, span_mm: 240 * IN_MM },
    plate: { t_mm: 8, edgeCondition: 'clamped' },
    material: { E_MPa: 200_000, nu: 0.3, rho_kg_m3: 7850, sigmaY_MPa: 255.1 },
    pressure: { value: 48, unit: 'kPa', side: 'plate' },
    stiffeners: {
      spacing_mm: 24 * IN_MM,
      endCondition: 'SS',
      section: { type: 'T', hw_mm: 149.35, tw_mm: 7.11, bf_mm: 76.2, tf_mm: 14.22 },
      effectiveBreadth: { method: 'faulkner' },
    },
    memberLoads: [],
    girders: null,
    girderLoads: [],
    transverses: {
      spacing_mm: 48 * IN_MM,
      endCondition: 'SS',
      section: { type: 'T', hw_mm: 248.92, tw_mm: 9.14, bf_mm: 127, tf_mm: 18.29 },
      effectiveBreadth: { method: 'faulkner' },
      connection: 'continuous',
    },
    vgirders: null,
    plateSpansTo: 'auto',
    loadPathOrder: 'stiffness',
    plateLoads: [],
    quickDesign: null,
    criteria: { fBending: 0.8, fShear: 0.8, fPlate: 0.8, memberDeflectionRatio: 250, plateDeflectionRatio: null },
  };
}

const IN_MM = 25.4;

/** Invented "method check" panel (Method C, feedback round 2): one family of simply supported
 *  stiffeners under uniform pressure only, so Methods C, A and B must give identical answers. Add a
 *  girder to see them separate. */
export function exampleMethodCheck(): ProjectInputs {
  const e = exampleInputs();
  e.title = 'Method check: simple stiffened panel (invented data)';
  e.memberLoads = [];
  return e;
}
