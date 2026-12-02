// Feedback round 2, step 1: position lists and transverse bays.
import { describe, expect, it } from 'vitest';
import { parsePositions } from '../../src/ui/positions';
import { transverseBays, transversePositions } from '../../src/engine/geometry';
import { runCalculation } from '../../src/engine/run';
import { exampleMajorBulkheadThreeLevel } from '../../src/engine/example';

describe('comma-separated positions', () => {
  it('ignores a trailing comma while typing', () => expect(parsePositions('1000,')).toEqual({ ok: true, values: [1000] }));
  it('ignores empty entries and accepts the typographic minus', () => expect(parsePositions('1000,, −500')).toEqual({ ok: true, values: [1000, -500] }));
  it('reports a non-number', () => expect(parsePositions('1000, a')).toEqual({ ok: false, bad: 'a' }));
});

describe('transverse bays (EQ-W21)', () => {
  it('n = ceil(bay/spacing) - 1 per bay; positions are the union of the bays', () => {
    const inp = exampleMajorBulkheadThreeLevel();
    const bays = transverseBays(inp);
    for (const b of bays) expect(b.ys.length).toBe(Math.max(Math.ceil((b.b - b.a) / inp.transverses!.spacing_mm - 1e-9) - 1, 0));
    expect(bays.flatMap((b) => b.ys)).toEqual(transversePositions(inp));
  });
  it('warns when a bay is no longer than the spacing', () => {
    const inp = exampleMajorBulkheadThreeLevel();
    const bays = transverseBays(inp);
    const shortest = Math.min(...bays.map((b) => b.b - b.a));
    const longest = Math.max(...bays.map((b) => b.b - b.a));
    expect(shortest).toBeLessThan(longest);
    inp.transverses!.spacing_mm = shortest;
    const r = runCalculation(inp);
    expect(r.warnings.some((w) => w.id === 'EQ-W21')).toBe(true);
  });
});
