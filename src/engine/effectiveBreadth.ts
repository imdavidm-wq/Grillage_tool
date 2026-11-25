// Effective breadth of attached plating in bending (shear lag), EQ-10 … EQ-14.
// Faulkner 1973 Part I Eq. (1), PDF p. 11; cap at b_e ≤ s decided at Phase 0 review (R-003).

import type { EffectiveBreadthMethod, EndCondition } from './types';
import { tex, type Step } from './record';

export interface EffectiveBreadthResult {
  method: EffectiveBreadthMethod | 'clarksonFallback';
  be_mm: number;
  CL_mm: number | null;
  ratioUncapped: number | null;
  capped: boolean; // EQ-W5 (informational)
  fallback: boolean; // EQ-W11 (applicability)
  steps: Step[];
}

/** Distance between points of zero moment for a uniformly loaded member (EQ-13). */
export function zeroMomentLength(L: number, end: EndCondition): number {
  return end === 'SS' ? L : L / Math.sqrt(3);
}

export function faulknerRatio(b: number, CL: number): number {
  return 1.1 / (1 + 2 * (b / CL) ** 2);
}

export function effectiveBreadth(
  method: EffectiveBreadthMethod,
  b_mm: number,
  L_mm: number,
  end: EndCondition,
  userValue: number | undefined,
  equipmentDominated: boolean,
  prefix: string,
  /** Optional C_L taken from an actual moment diagram (zero-moment points s1 < s2). */
  clFromDiagram?: { value: number; s1: number; s2: number },
): EffectiveBreadthResult {
  if (method === 'full') {
    return {
      method,
      be_mm: b_mm,
      CL_mm: null,
      ratioUncapped: null,
      capped: false,
      fallback: false,
      steps: [
        {
          id: `${prefix}.be`,
          title: 'Effective breadth: full tributary breadth',
          category: 'IDL',
          ref: 'EQ-10',
          symbolic: 'b_e = b',
          substituted: `b_e = ${tex(b_mm)}`,
          result: { value: b_mm, unit: 'mm' },
          note: 'Upper bound on attached plating; no shear-lag reduction.',
        },
      ],
    };
  }
  if (method === 'user') {
    const v = userValue ?? NaN;
    return {
      method,
      be_mm: v,
      CL_mm: null,
      ratioUncapped: null,
      capped: false,
      fallback: false,
      steps: [
        {
          id: `${prefix}.be`,
          title: 'Effective breadth: user-defined',
          category: 'USR',
          ref: 'EQ-11',
          symbolic: 'b_e = b_{e,user}',
          substituted: `b_e = ${tex(v)}`,
          result: { value: v, unit: 'mm' },
        },
      ],
    };
  }
  // Faulkner method
  if (equipmentDominated) {
    const be = b_mm / 2;
    return {
      method: 'clarksonFallback',
      be_mm: be,
      CL_mm: null,
      ratioUncapped: null,
      capped: false,
      fallback: true,
      steps: [
        {
          id: `${prefix}.be`,
          title: 'Effective breadth: Clarkson half-spacing (fallback, member dominated by point/patch loads)',
          category: 'REF',
          ref: 'EQ-14',
          source: 'Faulkner 1973, PDF p. 14 (Clarkson recommendation for single skins)',
          symbolic: 'b_e = \\frac{b}{2}',
          substituted: `b_e = \\frac{${tex(b_mm)}}{2}`,
          result: { value: be, unit: 'mm' },
          note:
            'Point/patch loads cause more than 50% of the peak moment. Shear-lag breadth is lowest under concentrated loads ' +
            '(Faulkner PDF p. 11), so the uniform-load Faulkner expression is not applied (proposal 04 §6, M2).',
        },
      ],
    };
  }
  const CL = clFromDiagram ? clFromDiagram.value : zeroMomentLength(L_mm, end);
  const r = faulknerRatio(b_mm, CL);
  const capped = r > 1;
  const be = Math.min(r, 1) * b_mm;
  const clStep: Step = clFromDiagram
    ? {
        id: `${prefix}.CL`,
        title: 'Distance between points of zero bending moment around the peak sagging moment',
        category: 'NUM',
        ref: 'EQ-13',
        symbolic: 'C_L = s_{0,2} - s_{0,1}',
        substituted: `C_L = ${tex(clFromDiagram.s2)} - ${tex(clFromDiagram.s1)}`,
        result: { value: CL, unit: 'mm' },
        note: 'Zero-moment points located on the rigid-support (Method A) moment diagram of this member, which does not depend on EI. Faulkner defines C_L this way (PDF p. 11).',
      }
    : {
        id: `${prefix}.CL`,
        title: 'Distance between points of zero bending moment (uniform load)',
        category: 'DER',
        ref: 'EQ-13',
        source: 'From Roark 7th ed. Table 8.1 case 2d/2e moment diagram, printed p. 193',
        symbolic: end === 'SS' ? 'C_L = L' : 'C_L = \\frac{L}{\\sqrt{3}}',
        substituted: end === 'SS' ? `C_L = ${tex(L_mm)}` : `C_L = \\frac{${tex(L_mm)}}{\\sqrt{3}}`,
        result: { value: CL, unit: 'mm' },
        note: end === 'FF' ? 'Sagging region of a fixed-ended member; hogging-zone breadth is not refined.' : undefined,
      };
  const steps: Step[] = [
    clStep,
    {
      id: `${prefix}.ber`,
      title: 'Effective breadth ratio (Faulkner Eq. 1)',
      category: 'REF',
      ref: 'EQ-12',
      source: 'Faulkner 1973 MITSG 73-11, Part I, Eq. (1), PDF p. 11',
      symbolic: '\\frac{b_e}{b} = \\frac{1.1}{1 + 2 (b / C_L)^2}',
      substituted: `\\frac{b_e}{b} = \\frac{1.1}{1 + 2\\,(${tex(b_mm)} / ${tex(CL)})^2}`,
      result: { value: r, unit: '' },
    },
    {
      id: `${prefix}.be`,
      title: 'Effective breadth, capped at the tributary breadth',
      category: 'IDL',
      ref: 'EQ-12',
      symbolic: 'b_e = \\min\\left(\\frac{b_e}{b}, 1\\right) b',
      substituted: `b_e = \\min(${tex(r)}, 1)\\cdot${tex(b_mm)}`,
      result: { value: be, unit: 'mm' },
      note: capped ? 'Eq. (1) exceeds 1.0 here; capped at b_e = b (R-003).' : undefined,
    },
  ];
  return { method, be_mm: be, CL_mm: CL, ratioUncapped: r, capped, fallback: false, steps };
}
