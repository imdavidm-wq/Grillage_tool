// Calculation record: the single source of truth rendered by both the UI and the report
// (proposal 01 §14). Every step carries its evidence category and equation-register ID.

export type Category = 'REF' | 'DER' | 'IDL' | 'USR' | 'NUM';

export const CATEGORY_LABEL: Record<Category, string> = {
  REF: 'Referenced equation',
  DER: 'Derived equation',
  IDL: 'Engineering idealisation',
  USR: 'User-defined criterion',
  NUM: 'Software / numerical method',
};

export interface StepResult {
  value: number;
  unit: string;
}

export interface Step {
  id: string;
  title: string;
  category: Category;
  /** Equation register ID(s), e.g. "EQ-02" (docs/proposal/02_calculation_basis.md). */
  ref?: string;
  /** Source location as printed in the report, e.g. "Roark 7th ed., Table 8.1 case 1d, printed p. 190". */
  source?: string;
  /** TeX-subset expressions rendered to MathML by the report (src/report/mathml.ts). */
  symbolic?: string;
  substituted?: string;
  result?: StepResult;
  note?: string;
}

export interface StepGroup {
  id: string;
  title: string;
  steps: Step[];
}

export class RecordBuilder {
  readonly groups: StepGroup[] = [];

  group(id: string, title: string): StepGroup {
    const g: StepGroup = { id, title, steps: [] };
    this.groups.push(g);
    return g;
  }
}

/** Format a number to `sf` significant figures as TeX (×10^n for large/small magnitudes). */
export function tex(x: number, sf = 4): string {
  if (!Number.isFinite(x)) return '\\text{' + String(x) + '}';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  if (ax >= 1e5 || ax < 1e-3) {
    const e = Math.floor(Math.log10(ax));
    let m = x / 10 ** e;
    let mStr = m.toPrecision(sf);
    // Guard against rounding to 10.00
    if (Math.abs(parseFloat(mStr)) >= 10) {
      m = m / 10;
      mStr = m.toPrecision(sf);
      return `${trim(mStr)}\\times10^{${e + 1}}`;
    }
    return `${trim(mStr)}\\times10^{${e}}`;
  }
  return trim(x.toPrecision(sf));
}

/** Plain-text number formatting for UI and tables. */
export function fmt(x: number, sf = 4): string {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return '0';
  const ax = Math.abs(x);
  if (ax >= 1e5 || ax < 1e-3) {
    const s = x.toExponential(sf - 1);
    const [m, e] = s.split('e');
    return `${trim(m ?? '')}×10${superscript(String(Number(e)))}`;
  }
  return trim(x.toPrecision(sf));
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function superscript(s: string): string {
  return [...s].map((c) => SUP[c] ?? c).join('');
}

function trim(s: string): string {
  // Keep significant trailing zeros out only after a decimal point; never alter integers.
  if (!s.includes('.') || s.includes('e')) return s;
  return s.replace(/0+$/, '').replace(/\.$/, '');
}
