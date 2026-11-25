// Plate panel between stiffeners under uniform pressure (EQ-35 … EQ-38).
// Roark 7th ed. Table 11.4: case 1a (all edges simply supported) printed p. 502 (PDF p. 508);
// case 8a (all edges fixed) printed p. 508 (PDF p. 514). Notation: a = long side, b = short side,
// ν = 0.3. Transcription verified twice (V-P0): page images and the PDF text layer, 2026-11-25.

import type { PlateEdgeCondition } from './types';
import { tex, type Step } from './record';

const INF = Infinity;

/** Roark 7th Table 11.4 case 1a. */
export const ROARK_1A = {
  ab: [1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 3.0, 4.0, 5.0, INF],
  beta: [0.2874, 0.3762, 0.453, 0.5172, 0.5688, 0.6102, 0.7134, 0.741, 0.7476, 0.75],
  alpha: [0.0444, 0.0616, 0.077, 0.0906, 0.1017, 0.111, 0.1335, 0.14, 0.1417, 0.1421],
} as const;

/** Roark 7th Table 11.4 case 8a. */
export const ROARK_8A = {
  ab: [1.0, 1.2, 1.4, 1.6, 1.8, 2.0, INF],
  beta1: [0.3078, 0.3834, 0.4356, 0.468, 0.4872, 0.4974, 0.5],
  beta2: [0.1386, 0.1794, 0.2094, 0.2286, 0.2406, 0.2472, 0.25],
  alpha: [0.0138, 0.0188, 0.0226, 0.0251, 0.0267, 0.0277, 0.0284],
} as const;

export interface Interp {
  value: number;
  exactRow: boolean;
  lo: number;
  hi: number;
}

/** EQ-37: linear in a/b between finite rows; between the last finite row and ∞, linear in b/a. */
export function interpTable(abRows: readonly number[], vals: readonly number[], ab: number): Interp {
  for (let i = 0; i < abRows.length; i++) {
    if (abRows[i] === ab) return { value: vals[i]!, exactRow: true, lo: ab, hi: ab };
  }
  for (let i = 0; i + 1 < abRows.length; i++) {
    const lo = abRows[i]!;
    const hi = abRows[i + 1]!;
    if (ab > lo && ab < hi) {
      const vlo = vals[i]!;
      const vhi = vals[i + 1]!;
      if (hi === INF) {
        const r = 1 / ab;
        const rlo = 1 / lo; // r_hi = 0
        return { value: vhi + ((vlo - vhi) * r) / rlo, exactRow: false, lo, hi };
      }
      return { value: vlo + ((vhi - vlo) * (ab - lo)) / (hi - lo), exactRow: false, lo, hi };
    }
  }
  throw new Error(`a/b = ${ab} outside table range`);
}

export interface PlateResult {
  a: number;
  b: number;
  ab: number;
  edge: PlateEdgeCondition;
  sigmaMax: number;
  sigmaCentre: number;
  sigmaEdge: number | null;
  deflection: number;
  deltaOverT: number;
  interpolated: boolean;
  steps: Step[];
}

export function platePanel(
  panelLength: number,
  panelWidth: number,
  t: number,
  q: number,
  E: number,
  edge: PlateEdgeCondition,
  prefix: string,
): PlateResult {
  const a = Math.max(panelLength, panelWidth);
  const b = Math.min(panelLength, panelWidth);
  const ab = a / b;
  const steps: Step[] = [];
  const caseLbl = edge === 'simplySupported' ? '1a' : '8a';
  const src = `Roark 7th ed., Table 11.4 case ${caseLbl}, printed p. ${edge === 'simplySupported' ? 502 : 508}`;
  steps.push({
    id: `${prefix}.ab`,
    title: 'Panel aspect ratio (a = long side, b = short side)',
    category: 'DER',
    ref: 'EQ-35',
    symbolic: '\\frac{a}{b}',
    substituted: `\\frac{${tex(a)}}{${tex(b)}}`,
    result: { value: ab, unit: '' },
  });
  let sigmaCentre: number;
  let sigmaEdge: number | null = null;
  let alpha: Interp;
  let interpolated: boolean;
  const coefNote = (i: Interp) =>
    i.exactRow ? 'Tabulated row.' : `Linear interpolation between tabulated a/b = ${i.lo} and ${i.hi === INF ? '∞ (linear in b/a)' : i.hi} (EQ-37).`;
  if (edge === 'simplySupported') {
    const beta = interpTable(ROARK_1A.ab, ROARK_1A.beta, ab);
    alpha = interpTable(ROARK_1A.ab, ROARK_1A.alpha, ab);
    interpolated = !beta.exactRow;
    sigmaCentre = (beta.value * q * b * b) / (t * t);
    steps.push({
      id: `${prefix}.beta`,
      title: 'Stress coefficient β',
      category: beta.exactRow ? 'REF' : 'NUM',
      ref: beta.exactRow ? 'EQ-35' : 'EQ-37',
      source: src,
      result: { value: beta.value, unit: '' },
      note: coefNote(beta),
    });
    steps.push({
      id: `${prefix}.sigma`,
      title: 'Maximum plate bending stress (at centre)',
      category: 'REF',
      ref: 'EQ-35',
      source: src,
      symbolic: '\\sigma_{max} = \\frac{\\beta q b^2}{t^2}',
      substituted: `\\sigma_{max} = \\frac{${tex(beta.value)}\\cdot${tex(q)}\\cdot${tex(b)}^2}{${tex(t)}^2}`,
      result: { value: sigmaCentre, unit: 'MPa' },
    });
  } else {
    const b1 = interpTable(ROARK_8A.ab, ROARK_8A.beta1, ab);
    const b2 = interpTable(ROARK_8A.ab, ROARK_8A.beta2, ab);
    alpha = interpTable(ROARK_8A.ab, ROARK_8A.alpha, ab);
    interpolated = !b1.exactRow;
    sigmaEdge = (b1.value * q * b * b) / (t * t);
    sigmaCentre = (b2.value * q * b * b) / (t * t);
    steps.push({
      id: `${prefix}.beta1`,
      title: 'Edge stress coefficient β₁ (centre of long edge)',
      category: b1.exactRow ? 'REF' : 'NUM',
      ref: b1.exactRow ? 'EQ-36' : 'EQ-37',
      source: src,
      result: { value: b1.value, unit: '' },
      note: coefNote(b1),
    });
    steps.push({
      id: `${prefix}.sigmaEdge`,
      title: 'Plate bending stress at centre of long edge (governs)',
      category: 'REF',
      ref: 'EQ-36',
      source: src,
      symbolic: '\\sigma_{edge} = \\frac{\\beta_1 q b^2}{t^2}',
      substituted: `\\sigma_{edge} = \\frac{${tex(b1.value)}\\cdot${tex(q)}\\cdot${tex(b)}^2}{${tex(t)}^2}`,
      result: { value: sigmaEdge, unit: 'MPa' },
    });
    steps.push({
      id: `${prefix}.sigmaCentre`,
      title: 'Plate bending stress at centre',
      category: 'REF',
      ref: 'EQ-36',
      source: src,
      symbolic: '\\sigma_{c} = \\frac{\\beta_2 q b^2}{t^2}',
      substituted: `\\sigma_{c} = \\frac{${tex(b2.value)}\\cdot${tex(q)}\\cdot${tex(b)}^2}{${tex(t)}^2}`,
      result: { value: sigmaCentre, unit: 'MPa' },
    });
  }
  const deflection = (alpha.value * q * b ** 4) / (E * t ** 3);
  steps.push({
    id: `${prefix}.alpha`,
    title: 'Deflection coefficient α',
    category: alpha.exactRow ? 'REF' : 'NUM',
    ref: alpha.exactRow ? (edge === 'simplySupported' ? 'EQ-35' : 'EQ-36') : 'EQ-37',
    source: src,
    result: { value: alpha.value, unit: '' },
    note: coefNote(alpha),
  });
  steps.push({
    id: `${prefix}.delta`,
    title: 'Maximum plate deflection (at centre)',
    category: 'REF',
    ref: edge === 'simplySupported' ? 'EQ-35' : 'EQ-36',
    source: src,
    symbolic: 'y_{max} = \\frac{\\alpha q b^4}{E t^3}',
    substituted: `y_{max} = \\frac{${tex(alpha.value)}\\cdot${tex(q)}\\cdot${tex(b)}^4}{${tex(E)}\\cdot${tex(t)}^3}`,
    result: { value: deflection, unit: 'mm' },
  });
  const sigmaMax = sigmaEdge === null ? sigmaCentre : Math.max(sigmaEdge, sigmaCentre);
  return {
    a,
    b,
    ab,
    edge,
    sigmaMax,
    sigmaCentre,
    sigmaEdge,
    deflection,
    deltaOverT: deflection / t,
    interpolated,
    steps,
  };
}
