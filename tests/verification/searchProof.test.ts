// Design search: the early stop is exact (docs/review/optimiser_proof.md, V-O6 and V-O7).
import { describe, expect, it, vi } from 'vitest';
import type { ProjectInputs } from '../../src/engine/types';

// V-O7 replaces feasibility by an arbitrary, non-monotone pattern; V-O6 uses the real engine.
const fake = { on: false };
vi.mock('../../src/engine/run', async (orig) => {
  const real = await orig<typeof import('../../src/engine/run')>();
  return {
    ...real,
    runCalculation: (inp: ProjectInputs) => {
      const r = real.runCalculation(inp);
      if (!fake.on || (r.status !== 'PASS' && r.status !== 'FAIL')) return r;
      // Deterministic hash of the varied inputs → PASS on scattered islands along each line.
      const sec = inp.stiffeners.section;
      const h = sec.type === 'T' ? sec.hw_mm : sec.h_mm;
      const seed = Math.round(h) + 31 * Math.round(inp.plate.t_mm) + 977 * Math.round(inp.stiffeners.spacing_mm);
      const pass = (Math.imul(seed, 2654435761) >>> 0) % 5 < 3;
      return { ...r, status: pass ? 'PASS' : 'FAIL' };
    },
  };
});

const { runSearch } = await import('../../src/engine/search');
const ex = await import('../../src/engine/example');
const { sectionOf } = await import('../../src/engine/quick');

const depth = (inp: ProjectInputs, f: 'stiffener' | 'girder' | 'transverse' | 'vgirder') => {
  const s = sectionOf(inp, f);
  return s ? (s.type === 'T' ? s.hw_mm : s.h_mm) : null;
};
const designOf = (c: { t: number; s: number; inputs: ProjectInputs } | null) =>
  c && { t: c.t, s: c.s, stiff: c.inputs.stiffeners.section, girder: c.inputs.girders?.section ?? null, transverse: c.inputs.transverses?.section ?? null, vgirder: c.inputs.vgirders?.section ?? null };

const cases: [string, () => ProjectInputs][] = [
  ['minor bulkhead', ex.exampleInputs],
  ['with girder', ex.exampleWithGirder],
  ['major bulkhead', ex.exampleMajorBulkhead],
  ['major bulkhead, three levels', ex.exampleMajorBulkheadThreeLevel],
  ['deck', ex.exampleDeckGrillage],
  ['vertical webs', ex.exampleMajorBulkheadWebs],
];

function gridFor(inp: ProjectInputs, penalty: number) {
  const hs = depth(inp, 'stiffener')!;
  const depths: { stiffener: number[]; girder?: number[] } = { stiffener: [0.6, 0.8, 1, 1.2, 1.4, 1.7].map((k) => Math.round((hs * k) / 5) * 5) };
  const hg = depth(inp, 'girder');
  if (hg) depths.girder = [1, 1.25].map((k) => Math.round((hg * k) / 5) * 5);
  return {
    plateT: [inp.plate.t_mm, inp.plate.t_mm + 2],
    spacing: [inp.stiffeners.spacing_mm, Math.round(inp.stiffeners.spacing_mm * 0.8)],
    depths,
    penaltyPerMember_kg: penalty,
    activeU: 0.95,
  };
}

for (const [mode, on] of [['V-O6: real engine', false], ['V-O7: arbitrary non-monotone feasibility (several local minima per line)', true]] as const)
  describe(mode, () => {
    for (const [name, make] of cases)
      for (const penalty of name === 'minor bulkhead' || name === 'major bulkhead' ? [0, 150] : [0])
        it(`${name}, penalty ${penalty} kg/member: early stop = full enumeration`, () => {
          fake.on = on;
          const base = make();
          if (!base.quickDesign) base.quickDesign = ex.exampleQuickDesign();
          const spec = gridFor(base, penalty);
          const pruned = runSearch(base, spec, true);
          const brute = runSearch(base, spec, false);
          fake.on = false;
          expect(designOf(pruned.best)).toEqual(designOf(brute.best));
          if (brute.best) expect(pruned.best!.objective).toBe(brute.best.objective);
          expect(pruned.evaluated).toBeLessThanOrEqual(brute.evaluated);
          if (on) {
            // The pattern really is non-monotone: some line has a feasible point followed by an infeasible one.
            const n = spec.depths.stiffener!.length;
            let islands = false;
            for (let i = 0; i < brute.candidates.length; i += n) {
              const f = brute.candidates.slice(i, i + n).map((c) => c.feasible);
              if (f.some((x, j) => x && f.slice(j + 1).some((y, k) => !y && f.slice(j + 2 + k).some(Boolean)))) islands = true;
            }
            expect(islands).toBe(true);
          }
        }, 60_000);
  });
