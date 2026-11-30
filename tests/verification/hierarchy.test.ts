// P-24 load-path order by stiffness, P-23 plateSpansTo auto, P-25 sliver edge bay (class I).
import { describe, expect, it } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { exampleWithGirder, exampleMajorBulkheadThreeLevel } from '../../src/engine/example';
import { buildLayout, resolvePlateSpansTo, type Family } from '../../src/engine/geometry';
import { rankFamilies, familyStiffness } from '../../src/engine/hierarchy';
import { computeSection } from '../../src/engine/section';
import { expectRel, TOL } from './tolerances';

describe('Family stiffness k = c·EI/L³', () => {
  it('c = 48 for simply supported ends, 192 for fixed ends', () => {
    const e = exampleWithGirder();
    const m = buildLayout(e).girders[0]!;
    const full = { section: e.girders!.section, end: 'SS' as const, eb: { method: 'full' as const } };
    const k = familyStiffness(m, full, e.plate.t_mm, 7850, 200_000);
    const I = computeSection(e.girders!.section, m.b, e.plate.t_mm, 7850).I;
    expectRel(k.k_N_per_mm, (48 * 200_000 * I) / m.span ** 3, TOL.T0);
    expectRel(familyStiffness(m, { ...full, end: 'FF' }, e.plate.t_mm, 7850, 200_000).k_N_per_mm, 4 * k.k_N_per_mm, TOL.T0);
  });
});

describe('Method A order', () => {
  it('a stiff girder supports the stiffeners (same as the declared order)', () => {
    const r = runCalculation(exampleWithGirder());
    expect(r.comparison!.levels).toEqual(['stiffener', 'girder']);
    expect(r.warnings.some((w) => w.id === 'EQ-W18')).toBe(false);
  });
  it('a girder softer than the stiffeners is carried by them; the declared order then raises EQ-W18', () => {
    const e = exampleWithGirder();
    e.girders!.section = { type: 'flat', h_mm: 60, t_mm: 10 };
    const r = runCalculation(e);
    expect(r.comparison!.levels).toEqual(['girder', 'stiffener']);
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
    e.loadPathOrder = 'declared';
    const d = runCalculation(e);
    expect(d.comparison!.levels).toEqual(['stiffener', 'girder']);
    expect(d.warnings.some((w) => w.id === 'EQ-W18')).toBe(true);
  });
  it('stiffeners hinged at a soft girder are still supported by it (connection constraint)', () => {
    const e = exampleWithGirder();
    e.girders!.section = { type: 'flat', h_mm: 60, t_mm: 10 };
    e.girders!.stiffenerConnection = 'hinged';
    const r = runCalculation(e);
    expect(r.comparison!.levels).toEqual(['stiffener', 'girder']);
    expect(r.warnings.some((w) => w.id === 'EQ-W18' && /connections fix/.test(w.message))).toBe(true);
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
  });
  it('rankFamilies returns every family present, softest first', () => {
    const e = exampleMajorBulkheadThreeLevel();
    const fi = (f: Family) =>
      f === 'stiffener'
        ? { section: e.stiffeners.section, end: e.stiffeners.endCondition, eb: e.stiffeners.effectiveBreadth }
        : f === 'girder'
          ? { section: e.girders!.section, end: e.girders!.endCondition, eb: e.girders!.effectiveBreadth }
          : { section: e.transverses!.section, end: e.transverses!.endCondition, eb: e.transverses!.effectiveBreadth };
    const rk = rankFamilies(buildLayout(e), fi, e.plate.t_mm, 7850, 200_000, { hinged: false, intercostal: false });
    expect(rk.ranking.map((x) => x.family).sort()).toEqual(['girder', 'stiffener', 'transverse']);
    for (let i = 1; i < rk.ranking.length; i++) expect(rk.ranking[i]!.k_N_per_mm).toBeGreaterThanOrEqual(rk.ranking[i - 1]!.k_N_per_mm);
  });
});

describe('plateSpansTo auto (P-23)', () => {
  it('picks the closer-spaced family', () => {
    const e = exampleMajorBulkheadThreeLevel(); // transverses 600 < stiffeners 900
    expect(resolvePlateSpansTo(e)).toBe('transverses');
    e.transverses!.spacing_mm = 2000;
    expect(resolvePlateSpansTo(e)).toBe('stiffeners');
    expect(resolvePlateSpansTo(exampleWithGirder())).toBe('stiffeners');
  });
});

describe('Sliver edge bay (P-25)', () => {
  it('rejects an edge bay below 10% of the spacing and suggests the equal-bay spacing', () => {
    const e = exampleWithGirder(); // width 3000
    e.stiffeners.spacing_mm = 595; // five stiffeners, edge bay 25 mm
    const r = runCalculation(e);
    expect(r.status).toBe('INPUT ERROR');
    expect(r.inputErrors[0]!.field).toBe('stiffeners.spacing_mm');
    expect(r.inputErrors[0]!.message).toMatch(/25 mm.*600 mm/);
  });
  it('accepts an edge bay of 10% or more', () => {
    const e = exampleWithGirder();
    e.stiffeners.spacing_mm = 540; // edge bay 300 mm
    expect(runCalculation(e).status).not.toBe('INPUT ERROR');
  });
});

describe('V-R3 schema v5: migration from v4', () => {
  it('a v4 file keeps the fixed order (declared) and its plate-span choice, so its results are unchanged', async () => {
    const { serialiseProject, parseProject } = await import('../../src/engine/project');
    const inp = exampleMajorBulkheadThreeLevel();
    inp.plateSpansTo = 'transverses';
    const v4 = JSON.parse(serialiseProject(inp)) as Record<string, unknown>;
    v4.schemaVersion = 4;
    delete (v4.inputs as Record<string, unknown>).loadPathOrder;
    const back = parseProject(JSON.stringify(v4));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.migratedFrom).toBe(4);
    expect(back.inputs).toEqual({ ...inp, loadPathOrder: 'declared', quickDesign: null });
    expect(runCalculation(back.inputs).comparison!.orderBasis).toBe('declared');
  });
});
