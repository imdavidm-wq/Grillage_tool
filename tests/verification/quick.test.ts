// Stage 5: quick design (V-Q1–V-Q3), "find h_w" scan, sensitivity, baseline and schema v7.
import { describe, expect, it } from 'vitest';
import { generateSection, roundUpStock, roundUpTo, evaluateCandidate, scanDepth, runScan, sensitivity, withSection, type ScanRow } from '../../src/engine/quick';
import { runCalculation } from '../../src/engine/run';
import { exampleInputs, exampleQuickDesign, exampleWithGirder } from '../../src/engine/example';
import { serialiseProject, parseProject } from '../../src/engine/project';
import type { QuickDesignInput } from '../../src/engine/types';
import { expectRel, TOL } from './tolerances';

const qd = (): QuickDesignInput => ({ ...exampleQuickDesign(), stock_mm: [6, 8, 10, 12, 15, 20], increment_mm: 5, min: { t_mm: 8, hw_mm: 100, bf_mm: 60 } });

describe('V-Q1 ratios → raw dimensions (class M, T0)', () => {
  it('T: t_w = r_tw·h_w, b_f = r_bf·h_w, t_f = r_tf·h_w', () => {
    const g = generateSection(173, { type: 'T', tw: 0.06, bf: 0.45, tf: 0.08 }, qd());
    expectRel(g.raw.tw_mm!, 0.06 * 173, TOL.T0);
    expectRel(g.raw.bf_mm!, 0.45 * 173, TOL.T0);
    expectRel(g.raw.tf_mm!, 0.08 * 173, TOL.T0);
  });
  it('flat bar: t = r_t·h', () => {
    const g = generateSection(120, { type: 'flat', t: 0.1 }, qd());
    expectRel(g.raw.t_mm!, 12, TOL.T0);
  });
});

describe('V-Q2 rounding: stock, then increment, then minimums (class S, exact)', () => {
  it('helpers round up, never down', () => {
    expect(roundUpStock(10.0, [6, 8, 10, 12])).toBe(10);
    expect(roundUpStock(10.0001, [6, 8, 10, 12])).toBe(12);
    expect(roundUpStock(13, [6, 8, 10, 12])).toBeNull();
    expect(roundUpTo(171, 5)).toBe(175);
    expect(roundUpTo(175, 5)).toBe(175);
  });
  it('h_w = 173: t_w 10.38 → 12, b_f 77.85 → 80, t_f 13.84 → 15, h_w → 175', () => {
    const g = generateSection(173, { type: 'T', tw: 0.06, bf: 0.45, tf: 0.08 }, qd());
    expect(g.section).toEqual({ type: 'T', hw_mm: 175, tw_mm: 12, bf_mm: 80, tf_mm: 15 });
    expect(g.outOfStock).toBe(false);
  });
  it('minimums are applied after rounding: h_w = 60 → t_w 3.6 → 6 (stock) → 8 (min); b_f 27 → 30 → 60 (min); h_w 60 → 100 (min)', () => {
    const g = generateSection(60, { type: 'T', tw: 0.06, bf: 0.45, tf: 0.08 }, qd());
    expect(g.section).toEqual({ type: 'T', hw_mm: 100, tw_mm: 8, bf_mm: 60, tf_mm: 8 });
    expect(g.log.join(' | ')).toMatch(/t_w: 3\.60 → 6 mm \(stock\) \| t_w: 6 → 8 mm \(minimum thickness\)/);
  });
  it('a thickness above the largest stock value is flagged, not silently capped', () => {
    const g = generateSection(400, { type: 'T', tw: 0.06, bf: 0.45, tf: 0.08 }, qd());
    expect(g.outOfStock).toBe(true);
    expect(g.log.some((l) => /exceeds the largest stock/.test(l))).toBe(true);
  });
});

describe('V-Q3 generated section = manual entry of the same dimensions (class Q, identical)', () => {
  it('the engine record is identical', () => {
    const inp = exampleInputs();
    const g = generateSection(173, { type: 'T', tw: 0.06, bf: 0.45, tf: 0.08 }, qd());
    const a = runCalculation(withSection(inp, 'stiffener', g.section));
    const m = structuredClone(inp);
    m.stiffeners.section = { type: 'T', hw_mm: 175, tw_mm: 12, bf_mm: 80, tf_mm: 15 };
    const b = runCalculation(m);
    expect(JSON.stringify(a.checks)).toBe(JSON.stringify(b.checks));
    expect(JSON.stringify(a.groups)).toBe(JSON.stringify(b.groups));
  });
});

describe('Find h_w: upward scan with monotonicity check (01 §16)', () => {
  const inp = exampleWithGirder();
  inp.pressure = { value: 130, unit: 'kPa', side: 'plate' }; // plate U ≈ 0.89, so the stiffeners decide
  const r = inp.quickDesign!.ratios.stiffener!;
  const res = runScan(scanDepth((h) => evaluateCandidate(inp, 'stiffener', h, r, inp.quickDesign!), 50, 600, 5, 5));
  it('finds a first feasible depth; the depth below it fails', () => {
    expect(res.first).not.toBeNull();
    const i = res.rows.indexOf(res.first!);
    expect(i).toBeGreaterThan(0);
    expect(res.rows[i - 1]!.feasible).toBe(false);
  });
  it('continues N = 5 steps beyond the first feasible depth; monotone here', () => {
    expect(res.rows.at(-1)!.h - res.first!.h).toBe(25);
    expect(res.nonMonotone).toEqual([]);
  });
  it('rule 8: the chosen design re-run as an ordinary calculation gives the same utilisation', () => {
    const again = runCalculation(withSection(inp, 'stiffener', res.first!.gen.section));
    expect(again.status).toBe('PASS');
    expect(again.governing!.U).toBe(res.first!.U);
  });
  it('non-monotone behaviour is reported, not assumed away', () => {
    const fake = (h: number): ScanRow => ({ h, gen: generateSection(h, r, qd()), status: 'PASS', U: 0, governing: '', massPerArea: 0, feasible: h === 100 || h >= 115 });
    const s = runScan(scanDepth(fake, 90, 300, 5, 5));
    expect(s.first!.h).toBe(100);
    expect(s.nonMonotone.map((x) => x.h)).toEqual([105, 110]);
  });
});

describe('One-at-a-time sensitivity (±10 %)', () => {
  const s = sensitivity(exampleWithGirder());
  it('covers span, spacing, plate thickness and each family web depth', () => {
    expect(s.rows.map((x) => x.key)).toEqual(['span', 'spacing', 't', 'hw.stiffener', 'hw.girder']);
  });
  it('a longer span and shallower webs raise the governing utilisation', () => {
    const span = s.rows.find((x) => x.key === 'span')!;
    expect(span.plus).toBeGreaterThan(s.base);
    expect(span.minus).toBeLessThan(s.base);
    const hw = s.rows.find((x) => x.key === 'hw.girder')!;
    expect(hw.minus).toBeGreaterThanOrEqual(s.base);
  });
  it('a zero perturbation reproduces the base', () => {
    const z = sensitivity(exampleWithGirder(), 0);
    for (const row of z.rows) {
      expect(row.minus).toBe(z.base);
      expect(row.plus).toBe(z.base);
    }
  });
});

describe('Schema v7: quick-design settings and baseline', () => {
  it('a v6 file gains quickDesign: null and loads unchanged otherwise', () => {
    const inp = exampleInputs();
    const f = JSON.parse(serialiseProject(inp)) as Record<string, unknown>;
    f.schemaVersion = 6;
    delete (f.inputs as Record<string, unknown>).quickDesign;
    const back = parseProject(JSON.stringify(f));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.inputs).toEqual({ ...inp, quickDesign: null });
  });
  it('the baseline round-trips with the project file', () => {
    const cur = exampleInputs();
    const base = exampleWithGirder();
    const back = parseProject(serialiseProject(cur, 'n', new Date('2026-11-30T00:00:00Z'), { label: 'Option A', savedAt: '2026-11-30T00:00:00Z', inputs: base }));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.inputs).toEqual(cur);
    expect(back.baseline).toEqual({ label: 'Option A', savedAt: '2026-11-30T00:00:00Z', inputs: base });
  });
  it('an invalid baseline refuses the whole file (nothing loaded partially)', () => {
    const bad = exampleWithGirder();
    bad.plate.t_mm = -1;
    const back = parseProject(serialiseProject(exampleInputs(), '', new Date(), { label: 'x', savedAt: '', inputs: bad }));
    expect(back.ok).toBe(false);
    if (!back.ok) expect(back.errors[0]).toMatch(/^baseline: plate\.t_mm/);
  });
});
