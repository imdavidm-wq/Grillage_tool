// Stage 6 design search (V-O1 … V-O5, 03 §6).
import { describe, expect, it } from 'vitest';
import { runSearch, evaluateDesign, searchSize, type SearchSpec } from '../../src/engine/search';
import { runCalculation } from '../../src/engine/run';
import { exampleWithGirder } from '../../src/engine/example';
import { generateSection } from '../../src/engine/quick';

const base = () => {
  const e = exampleWithGirder();
  e.pressure = { value: 120, unit: 'kPa', side: 'plate' };
  return e;
};
const spec = (over: Partial<SearchSpec> = {}): SearchSpec => ({
  plateT: [8, 10],
  spacing: [500, 600],
  depths: { stiffener: [80, 100, 120, 140, 160, 180], girder: [250, 300, 350, 400] },
  penaltyPerMember_kg: 0,
  activeU: 0.95,
  ...over,
});

describe('V-O1 / V-O5: pruned enumeration = brute force on a small grid', () => {
  const pruned = runSearch(base(), spec(), true);
  const brute = runSearch(base(), spec(), false);
  it('same best design', () => {
    expect(pruned.best).not.toBeNull();
    expect(brute.best).not.toBeNull();
    expect({ t: pruned.best!.t, s: pruned.best!.s, hw: pruned.best!.hw }).toEqual({ t: brute.best!.t, s: brute.best!.s, hw: brute.best!.hw });
    expect(pruned.best!.objective).toBe(brute.best!.objective);
  });
  it('pruning saves evaluations; brute force tries the whole grid (2 × 2 × 4 × 6 = 96)', () => {
    expect(brute.evaluated).toBe(96);
    expect(pruned.evaluated).toBeLessThan(brute.evaluated);
    expect(searchSize(base(), spec())).toEqual({ outer: 16, worst: 96, inner: 'stiffener' });
  });
  it('the lightest feasible point of every inner line is its first feasible one (the basis of the pruning)', () => {
    for (let i = 0; i < brute.candidates.length; i += 6) {
      const line = brute.candidates.slice(i, i + 6);
      const feas = line.filter((c) => c.feasible);
      if (!feas.length) continue;
      const lightest = feas.reduce((a, b) => (b.objective < a.objective ? b : a));
      expect(lightest.objective).toBe(feas[0]!.objective);
    }
  });
  it('generated sections never get lighter as h_w increases (mass non-decreasing along a line)', () => {
    const r = base().quickDesign!.ratios.stiffener!;
    let prev = 0;
    for (let h = 50; h <= 600; h += 5) {
      const s = generateSection(h, r, base().quickDesign!).section;
      const area = s.type === 'T' ? s.hw_mm * s.tw_mm + s.bf_mm * s.tf_mm : s.h_mm * s.t_mm;
      expect(area).toBeGreaterThanOrEqual(prev);
      prev = area;
    }
  });
});

describe('V-O2: an infeasible grid gives no best design', () => {
  it('"no feasible design in grid"', () => {
    const r = runSearch(base(), spec({ plateT: [6], depths: { stiffener: [60, 70], girder: [150] } }));
    expect(r.best).toBeNull();
    expect(r.feasible).toBe(0);
  });
});

describe('V-O3: the best design re-run as an ordinary calculation gives identical utilisations', () => {
  it('identical governing U and checks', () => {
    const r = runSearch(base(), spec());
    const again = runCalculation(r.best!.inputs);
    expect(again.status).toBe('PASS');
    expect(again.governing!.U).toBe(r.best!.U);
    expect(evaluateDesign(base(), r.best!.t, r.best!.s, r.best!.hw, spec()).objective).toBe(r.best!.objective);
  });
});

describe('V-O4: tightening a constraint never decreases the optimal mass', () => {
  it('lower allowable bending factor → same or heavier optimum', () => {
    const loose = runSearch(base(), spec());
    const tight = base();
    tight.criteria.fBending = 0.6;
    const r = runSearch(tight, spec());
    expect(r.best).not.toBeNull();
    expect(r.best!.objective).toBeGreaterThanOrEqual(loose.best!.objective);
  });
});

describe('Complexity penalty', () => {
  it('a penalty per member never favours more members than the mass-only optimum', () => {
    const m0 = runSearch(base(), spec());
    const m1 = runSearch(base(), spec({ penaltyPerMember_kg: 200 }));
    expect(m1.best!.members).toBeLessThanOrEqual(m0.best!.members);
  });
});
