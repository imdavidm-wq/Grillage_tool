// Invented, round-number example (generic and unclassified; Addendum B item 3).
// Not a default: material and criteria values are illustrative only.
import type { ProjectInputs } from './types';

export function exampleInputs(): ProjectInputs {
  return {
    structureType: 'minorBulkhead',
    title: 'Example minor bulkhead (invented data)',
    panel: { width_mm: 3000, span_mm: 2000 },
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
    plateLoads: [],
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
