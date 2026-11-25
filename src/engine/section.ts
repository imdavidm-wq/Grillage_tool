// Composite plate + stiffener section properties (EQ-01 … EQ-05).
// Datum: plate outer face (CV-4); y measured toward the stiffener flange.

import type { SectionInput } from './types';
import { tex, type Step } from './record';

export interface Component {
  name: string;
  b: number; // width (mm)
  t: number; // depth in y (mm)
  A: number;
  y: number; // centroid from datum
  Iown: number;
}

export interface SectionProps {
  components: Component[];
  be_mm: number;
  tp_mm: number;
  H_mm: number; // overall depth from plate outer face to stiffener tip
  A: number;
  ybar: number;
  I: number;
  /** I computed with the datum at the stiffener tip (AUD-09). */
  I_altDatum: number;
  Z_plateOuter: number;
  Z_plateMid: number | null; // null when the NA lies within half the plate thickness
  Z_flange: number;
  Av: number; // shear area h_w·t_w (EQ-04)
  A_stiffener: number; // excluding attached plate
  massPerM_withPlate: number; // kg/m
  massPerM_stiffener: number; // kg/m
  naInPlate: boolean; // EQ-W9
}

export function sectionComponents(sec: SectionInput, be: number, tp: number): Component[] {
  const c: Component[] = [rect('Attached plate', be, tp, tp / 2)];
  if (sec.type === 'T') {
    c.push(rect('Web', sec.tw_mm, sec.hw_mm, tp + sec.hw_mm / 2));
    c.push(rect('Flange', sec.bf_mm, sec.tf_mm, tp + sec.hw_mm + sec.tf_mm / 2));
  } else {
    c.push(rect('Flat bar', sec.t_mm, sec.h_mm, tp + sec.h_mm / 2));
  }
  return c;
}

function rect(name: string, b: number, t: number, y: number): Component {
  return { name, b, t, A: b * t, y, Iown: (b * t ** 3) / 12 };
}

export function sectionDepth(sec: SectionInput, tp: number): number {
  return sec.type === 'T' ? tp + sec.hw_mm + sec.tf_mm : tp + sec.h_mm;
}

export function computeSection(sec: SectionInput, be: number, tp: number, rho_kg_m3: number): SectionProps {
  const comps = sectionComponents(sec, be, tp);
  const H = sectionDepth(sec, tp);
  const A = sum(comps.map((c) => c.A));
  const ybar = sum(comps.map((c) => c.A * c.y)) / A;
  const I = sum(comps.map((c) => c.Iown + c.A * (c.y - ybar) ** 2));
  // AUD-09: same section, datum at the stiffener tip (y' = H − y).
  const ybar2 = sum(comps.map((c) => c.A * (H - c.y))) / A;
  const I2 = sum(comps.map((c) => c.Iown + c.A * (H - c.y - ybar2) ** 2));
  const Av = sec.type === 'T' ? sec.hw_mm * sec.tw_mm : sec.h_mm * sec.t_mm;
  const A_st = A - be * tp;
  const kgPerM = (area_mm2: number) => rho_kg_m3 * area_mm2 * 1e-6; // mm² × 1 m length → m³ = 1e-6
  return {
    components: comps,
    be_mm: be,
    tp_mm: tp,
    H_mm: H,
    A,
    ybar,
    I,
    I_altDatum: I2,
    Z_plateOuter: I / ybar,
    Z_plateMid: ybar - tp / 2 > 1e-9 * H ? I / (ybar - tp / 2) : null,
    Z_flange: I / (H - ybar),
    Av,
    A_stiffener: A_st,
    massPerM_withPlate: kgPerM(A),
    massPerM_stiffener: kgPerM(A_st),
    naInPlate: ybar < tp,
  };
}

/** Bending stress at the plate outer face and the stiffener tip for a sagging-positive moment M,
 *  with load acting from the plate side (sideSign = +1) or the stiffener side (−1).
 *  Plate-side load + sagging puts the plate fibre in compression (sign negative). */
export function fibreStresses(s: SectionProps, M: number, sideSign: number): { plate: number; flange: number } {
  return {
    plate: (-sideSign * M * s.ybar) / s.I,
    flange: (sideSign * M * (s.H_mm - s.ybar)) / s.I,
  };
}

export function sectionSteps(s: SectionProps, prefix: string): Step[] {
  const rows = s.components;
  const steps: Step[] = [];
  steps.push({
    id: `${prefix}.A`,
    title: 'Component areas and total area',
    category: 'REF',
    ref: 'EQ-01',
    symbolic: 'A = \\sum A_i = \\sum b_i t_i',
    substituted: 'A = ' + rows.map((c) => `${tex(c.b)}\\cdot${tex(c.t)}`).join(' + '),
    result: { value: s.A, unit: 'mm^2' },
  });
  steps.push({
    id: `${prefix}.ybar`,
    title: 'Neutral axis from plate outer face',
    category: 'REF',
    ref: 'EQ-01',
    symbolic: '\\bar{y} = \\frac{\\sum A_i y_i}{\\sum A_i}',
    substituted: `\\bar{y} = \\frac{${rows.map((c) => `${tex(c.A)}\\cdot${tex(c.y)}`).join(' + ')}}{${tex(s.A)}}`,
    result: { value: s.ybar, unit: 'mm' },
  });
  steps.push({
    id: `${prefix}.I`,
    title: 'Second moment of area about the neutral axis (parallel-axis theorem)',
    category: 'REF',
    ref: 'EQ-02',
    symbolic: 'I_{NA} = \\sum \\left( \\frac{b_i t_i^3}{12} + A_i (y_i - \\bar{y})^2 \\right)',
    substituted:
      'I_{NA} = ' +
      rows.map((c) => `\\left(${tex(c.Iown)} + ${tex(c.A)}\\cdot(${tex(c.y)} - ${tex(s.ybar)})^2\\right)`).join(' + '),
    result: { value: s.I, unit: 'mm^4' },
  });
  steps.push({
    id: `${prefix}.Zp`,
    title: 'Section modulus at plate outer face',
    category: 'REF',
    ref: 'EQ-03',
    symbolic: 'Z_{p} = \\frac{I_{NA}}{\\bar{y}}',
    substituted: `Z_{p} = \\frac{${tex(s.I)}}{${tex(s.ybar)}}`,
    result: { value: s.Z_plateOuter, unit: 'mm^3' },
  });
  steps.push({
    id: `${prefix}.Zf`,
    title: 'Section modulus at stiffener tip (flange outer face)',
    category: 'REF',
    ref: 'EQ-03',
    symbolic: 'Z_{f} = \\frac{I_{NA}}{H - \\bar{y}}',
    substituted: `Z_{f} = \\frac{${tex(s.I)}}{${tex(s.H_mm)} - ${tex(s.ybar)}}`,
    result: { value: s.Z_flange, unit: 'mm^3' },
  });
  steps.push({
    id: `${prefix}.Av`,
    title: 'Shear area (web only, clear web depth)',
    category: 'IDL',
    ref: 'EQ-04',
    symbolic: 'A_v = h_w t_w',
    substituted: `A_v = ${tex(rows[1]!.t)}\\cdot${tex(rows[1]!.b)}`,
    result: { value: s.Av, unit: 'mm^2' },
    note: 'Convention: the web carries the shear; flange and plate contributions are ignored.',
  });
  steps.push({
    id: `${prefix}.m`,
    title: 'Stiffener mass per metre (excluding attached plate)',
    category: 'DER',
    ref: 'EQ-05',
    symbolic: 'm = \\rho (A - b_e t_p)',
    substituted: `m = \\rho\\,(${tex(s.A)} - ${tex(s.be_mm)}\\cdot${tex(s.tp_mm)})`,
    result: { value: s.massPerM_stiffener, unit: 'kg/m' },
    note: 'Plate mass is counted once, from the panel area.',
  });
  return steps;
}

function sum(a: number[]): number {
  return a.reduce((p, c) => p + c, 0);
}
