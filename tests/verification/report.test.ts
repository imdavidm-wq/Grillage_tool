// V-R1 (report reproduces record numbers), V-R2 (method selections present), MathML smoke test.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runCalculation } from '../../src/engine/run';
import { exampleInputs } from '../../src/engine/example';
import { reportDocument } from '../../src/report/report';
import { texToMathML } from '../../src/report/mathml';
import { fmt } from '../../src/engine/record';

describe('V-R1 report numbers come from the record', () => {
  const r = runCalculation(exampleInputs());
  const html = reportDocument(r, new Date('2026-11-25T12:00:00Z'));
  it('every check demand, capacity and utilisation appears as formatted from the record', () => {
    for (const c of r.checks) {
      expect(html).toContain(fmt(c.demand));
      expect(html).toContain(fmt(c.capacity));
      expect(html).toContain(fmt(c.U, 3));
    }
  });
  it('every step result appears', () => {
    for (const g of r.groups) for (const s of g.steps) if (s.result) expect(html).toContain(fmt(s.result.value));
  });
  it('the report module never imports calculation code (rendering only)', () => {
    const src = readFileSync('src/report/report.ts', 'utf8');
    expect(src).not.toMatch(/from '\.\.\/engine\/(beam1d|section|plate|effectiveBreadth)'/);
    expect(src).not.toMatch(/runCalculation\(/);
  });
});

describe('V-R2 report states selections, criteria and status', () => {
  const r = runCalculation(exampleInputs());
  const html = reportDocument(r);
  it('contains method selections, user-defined criteria, assumptions, audits and verdict', () => {
    expect(html).toContain('Faulkner (1973) Eq. (1)');
    expect(html).toContain('USER-DEFINED');
    expect(html).toContain('P-12');
    expect(html).toContain('Audit checks');
    expect(html).toContain(r.verdict);
    expect(html).toContain('PRELIMINARY DESIGN TOOL');
  });
  it('an invalid calculation shows no PASS/FAIL verdict', () => {
    const bad = runCalculation(exampleInputs(), { faultInject: 'AUD-01' });
    const h = reportDocument(bad);
    expect(h).toContain('CALCULATION INVALID');
    expect(h).not.toMatch(/class="banner (pass|fail)"/);
  });
  it('the standalone document forbids network access', () => {
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/https?:\/\//);
  });
});

describe('MathML conversion', () => {
  it('fractions, sub/superscripts and ×10^n', () => {
    const m = texToMathML('\\sigma_{max} = \\frac{\\beta q b^2}{t^2} = 4.973\\times10^{7}');
    expect(m).toContain('<mfrac>');
    expect(m).toContain('<msub><mi>σ</mi>');
    expect(m).toContain('<msup><mn>10</mn><mn>7</mn></msup>');
  });
});
