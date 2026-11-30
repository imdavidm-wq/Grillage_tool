// EQ-N5 deflection field for plotting (class N): reproduces the solved member deflections on every
// member line and the zero boundary; adds the plate's own bending inside the bays.
import { describe, expect, it } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { deflectionField } from '../../src/engine/field';
import { planPoint } from '../../src/engine/geometry';
import { exampleInputs, exampleMajorBulkheadThreeLevel } from '../../src/engine/example';
import { sg1 } from '../validation/cases/sg1';

for (const [name, make] of [['one level', exampleInputs], ['SG-1 two families', sg1], ['three levels, circle', exampleMajorBulkheadThreeLevel]] as const)
  describe(`Field on member lines and boundary: ${name}`, () => {
    const r = runCalculation(make());
    const f = deflectionField(r, { plate: false })!;
    it('equals the member deflection v(s) along every member', () => {
      for (const m of r.layout!.members) {
        const res = r.members.find((mm) => mm.name === m.name || mm.stiffeners.includes(m.k) && m.family === 'stiffener')!;
        for (const t of [0.13, 0.5, 0.77]) {
          const s = t * m.span;
          const q = planPoint(m, s);
          expect(f.at(q.x, q.y)).toBeCloseTo(res.sol.v(s), 9);
        }
      }
    });
    it('is zero on a rectangular boundary', () => {
      const lay = r.layout!;
      if (lay.shape !== 'rectangle') return;
      for (const t of [0.2, 0.6]) {
        expect(f.at(lay.xMin, lay.yMin + t * (lay.yMax - lay.yMin))).toBeCloseTo(0, 12);
        expect(f.at(lay.xMin + t * (lay.xMax - lay.xMin), lay.yMax)).toBeCloseTo(0, 12);
      }
    });
    it('the plate term adds the Roark bay deflection at bay centres only', () => {
      const g = deflectionField(r, { plate: true })!;
      const lay = r.layout!;
      const m = lay.stiffeners[0]!;
      const q = planPoint(m, m.span * 0.4);
      expect(g.at(q.x, q.y)).toBeCloseTo(f.at(q.x, q.y), 9);
      expect(Math.abs(g.max.w)).toBeGreaterThan(Math.abs(f.max.w));
    });
  });

it('NaN outside a circular boundary', () => {
  const r = runCalculation(exampleMajorBulkheadThreeLevel());
  const f = deflectionField(r)!;
  expect(f.at(3400, 3400)).toBeNaN();
});

it('EQ-W19: a user girder b_e wider than its plating is flagged (applicability)', async () => {
  const { exampleWithGirder } = await import('../../src/engine/example');
  const e = exampleWithGirder();
  e.girders!.effectiveBreadth = { method: 'user', user_mm: 5000 };
  const r = runCalculation(e);
  expect(r.warnings.some((w) => w.id === 'EQ-W19' && w.kind === 'applicability')).toBe(true);
  e.girders!.effectiveBreadth = { method: 'faulkner' };
  expect(runCalculation(e).warnings.some((w) => w.id === 'EQ-W19')).toBe(false);
});
