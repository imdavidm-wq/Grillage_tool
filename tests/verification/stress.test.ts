// Post-processing stresses (feedback round 2, plot only): formulas and consistency with the checks.
import { describe, expect, it } from 'vitest';
import { computeSection, fibreStresses } from '../../src/engine/section';
import { vonMises2, principal, memberStressAt, Qabove, memberStress, plateStresses } from '../../src/engine/stress';
import { runCalculation } from '../../src/engine/run';
import { exampleInputs, exampleMajorBulkhead } from '../../src/engine/example';
import { platePanel } from '../../src/engine/plate';

describe('von Mises and principal stresses', () => {
  it('uniaxial, pure shear, equal biaxial', () => {
    expect(vonMises2(100, 0)).toBeCloseTo(100, 12);
    expect(vonMises2(0, 0, 50)).toBeCloseTo(50 * Math.sqrt(3), 12);
    expect(vonMises2(80, 80)).toBeCloseTo(80, 12);
    const p = principal(0, 0, 40);
    expect(p.s1).toBeCloseTo(40, 12);
    expect(p.s2).toBeCloseTo(-40, 12);
    const q = principal(120, -30, 0);
    expect([q.s1, q.s2]).toEqual([120, -30]);
  });
});

describe('member section stresses', () => {
  const sec = computeSection({ type: 'T', hw_mm: 200, tw_mm: 10, bf_mm: 100, tf_mm: 12 }, 400, 10, 7850);
  it('Q of the whole section about the NA is zero; Q at the web–plate junction = plate first moment', () => {
    expect(Qabove(sec, 0)).toBeCloseTo(0, 6);
    expect(Qabove(sec, 10)).toBeCloseTo(400 * 10 * Math.abs(sec.ybar - 5), 6);
    // At the web–flange junction: the flange alone.
    expect(Qabove(sec, 210)).toBeCloseTo(100 * 12 * Math.abs(216 - sec.ybar), 6);
  });
  it('fibre stresses match the check convention; τ = VQ/(I t_w); vm = √(σ² + 3τ²)', () => {
    const M = 30e6;
    const V = 80e3;
    const p = memberStressAt(sec, M, V, 1);
    const f = fibreStresses(sec, M, 1);
    expect(p.sPlate).toBeCloseTo(f.plate, 9);
    expect(p.sTip).toBeCloseTo(f.flange, 9);
    const t = (V * 400 * 10 * Math.abs(sec.ybar - 5)) / (sec.I * 10);
    expect(p.tWebBottom).toBeCloseTo(t, 9);
    expect(p.vmWebBottom).toBeCloseTo(Math.sqrt(p.sWebBottom ** 2 + 3 * t * t), 9);
    expect(p.vm).toBe(Math.max(p.vmTip, p.vmWebTop, p.vmWebBottom, p.vmPlate));
  });
});

describe('stresses on solved designs', () => {
  for (const make of [exampleInputs, exampleMajorBulkhead]) {
    const r = runCalculation(make());
    it(`${r.inputs.title}: member von Mises ≥ the checked bending stresses`, () => {
      for (const m of r.layout!.members) {
        const ms = memberStress(r, m);
        if (!ms) continue;
        const res = r.members.find((x) => x.name === m.name || x.stiffeners.includes(m.k));
        if (!res || m.family !== res.family) continue;
        const sMax = Math.max(Math.abs(res.flangeFibre.max), Math.abs(res.flangeFibre.min), Math.abs(res.plateFibre.max), Math.abs(res.plateFibre.min));
        expect(ms.max.vm).toBeGreaterThanOrEqual(sMax * (1 - 1e-6));
      }
    });
    it(`${r.inputs.title}: plating von Mises ≥ that of local plate bending alone`, () => {
      const bays = plateStresses(r);
      expect(bays.length).toBeGreaterThan(0);
      for (const b of bays) {
        const sl = platePanel(b.y1 - b.y0, b.x1 - b.x0, r.inputs.plate.t_mm, r.p_MPa, r.inputs.material.E_MPa, r.inputs.plate.edgeCondition, 't').sigmaMax;
        expect(b.local).toBeCloseTo(sl, 9);
        // Biaxial local bending alone (σ, νσ) gives σ√(1 − ν + ν²) < σ; the primary stresses only add.
        expect(b.vm).toBeGreaterThanOrEqual(vonMises2(sl, r.inputs.material.nu * sl) * (1 - 1e-9));
        expect(b.vm).toBeCloseTo(vonMises2(b.s1, b.s2), 9);
      }
    });
  }
});
