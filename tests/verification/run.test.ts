// Whole-calculation tests: B1, B14, V-L2, V-L4, V-N1, V-U1…V-U3 (proposal 03 §5).
import { describe, it, expect } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { exampleInputs } from '../../src/engine/example';
import type { ProjectInputs } from '../../src/engine/types';
import { TOL, expectRel } from './tolerances';

const clone = (x: ProjectInputs): ProjectInputs => JSON.parse(JSON.stringify(x));

describe('B1 / V-N1 pressure to line load, unit conversion (class I/M, T0)', () => {
  it('100 kPa → 0.1 MPa; w = 60 N/mm at s = 600', () => {
    const inp = clone(exampleInputs());
    inp.pressure = { value: 100, unit: 'kPa', side: 'plate' };
    inp.stiffeners.spacing_mm = 600;
    (inp.boundary as { width_mm: number }).width_mm = 3000;
    inp.memberLoads = [];
    const r = runCalculation(inp);
    expect(r.p_MPa).toBe(0.1);
    const interior = r.members.find((m) => m.tributary_mm === 600)!;
    expectRel((interior.loads[0] as { w: number }).w, 60, TOL.T0);
  });
});

describe('V-L2 / AUD-01 / AUD-04 conservation (class Q, T3)', () => {
  it('example: all audits pass, status is a verdict', () => {
    const r = runCalculation(exampleInputs());
    for (const a of r.audits) expect(a.pass, a.title).toBe(true);
    expect(['PASS', 'FAIL']).toContain(r.status);
  });
  it('uneven last bay (width not a multiple of spacing) still closes', () => {
    const inp = clone(exampleInputs());
    (inp.boundary as { width_mm: number }).width_mm = 3170;
    const r = runCalculation(inp);
    expect(r.audits.every((a) => a.pass)).toBe(true);
    expect(r.edgeStrips_mm[1]).toBeCloseTo((3170 - 3000) / 2, 9);
  });
  it('zero pressure and no equipment is valid input and gives zeros, not NaN', () => {
    const inp = clone(exampleInputs());
    inp.pressure.value = 0;
    inp.memberLoads = [];
    const r = runCalculation(inp);
    expect(r.status).toBe('PASS');
    expect(r.checks.every((c) => c.U === 0)).toBe(true);
  });
});

describe('V-L4 amplification factor applied exactly once (class S/Q)', () => {
  it('factor 2 doubles the equipment contribution to the reaction', () => {
    const base = clone(exampleInputs());
    base.pressure.value = 0;
    base.memberLoads = [{ kind: 'point', stiffener: 1, P_N: 1000, x_mm: 500, factor: 1 }];
    const r1 = runCalculation(base);
    base.memberLoads[0]!.factor = 2;
    const r2 = runCalculation(base);
    const ra = (r: ReturnType<typeof runCalculation>) => r.members.find((m) => m.stiffeners.includes(1))!.sol.RA;
    expectRel(ra(r2), 2 * ra(r1), TOL.T0);
    expectRel(ra(r1), 750, TOL.T0);
  });
});

describe('B14 controlled errors (class X)', () => {
  const bad: [string, (i: ProjectInputs) => void][] = [
    ['zero span', (i) => ((i.boundary as { span_mm: number }).span_mm = 0)],
    ['negative thickness', (i) => (i.plate.t_mm = -8)],
    ['zero spacing', (i) => (i.stiffeners.spacing_mm = 0)],
    ['spacing ≥ width', (i) => (i.stiffeners.spacing_mm = 3000)],
    ['zero modulus', (i) => (i.material.E_MPa = 0)],
    ['NaN input', (i) => (i.material.sigmaY_MPa = NaN)],
    ['blank (null) input', (i) => ((i.boundary as unknown as Record<string, unknown>).width_mm = null)],
    ['point load outside span', (i) => (i.memberLoads = [{ kind: 'point', stiffener: 1, P_N: 1, x_mm: 2500, factor: 1 }])],
    ['patch x2 ≤ x1', (i) => (i.memberLoads = [{ kind: 'patch', stiffener: 1, w_N_per_mm: 1, x1_mm: 900, x2_mm: 900, factor: 1 }])],
    ['patch outside span', (i) => (i.memberLoads = [{ kind: 'patch', stiffener: 1, w_N_per_mm: 1, x1_mm: 1500, x2_mm: 2100, factor: 1 }])],
    ['user b_e > spacing', (i) => (i.stiffeners.effectiveBreadth = { method: 'user', user_mm: 600 })],
    ['load on non-existent stiffener', (i) => (i.memberLoads = [{ kind: 'point', stiffener: 9, P_N: 1, x_mm: 10, factor: 1 }])],
  ];
  for (const [name, mutate] of bad)
    it(name, () => {
      const inp = clone(exampleInputs());
      mutate(inp);
      const r = runCalculation(inp);
      expect(r.status).toBe('INPUT ERROR');
      expect(r.inputErrors.length).toBeGreaterThan(0);
      expect(r.checks).toHaveLength(0);
      expect(r.governing).toBeNull();
    });
});

describe('V-U1 governing check and utilisation arithmetic', () => {
  it('governing = max U; U = demand / capacity', () => {
    const r = runCalculation(exampleInputs());
    const max = Math.max(...r.checks.map((c) => c.U));
    expect(r.governing!.U).toBe(max);
    for (const c of r.checks) expectRel(c.U, c.demand / c.capacity, TOL.T0, 1);
  });
});

describe('V-U2 fault injection: a failed audit can never yield PASS/FAIL (class S)', () => {
  for (const id of ['AUD-01', 'AUD-03', 'AUD-04', 'AUD-08', 'AUD-09'])
    it(id, () => {
      const r = runCalculation(exampleInputs(), { faultInject: id });
      expect(r.status).toBe('CALCULATION INVALID');
      expect(r.verdict).toBe('CALCULATION INVALID');
      expect(r.governing).toBeNull();
      expect(r.sensitivity).toBeNull();
    });
});

describe('V-U3 applicability warnings qualify, informational do not (D-A)', () => {
  it('plate δ/t > 0.5 adds OUTSIDE VALIDATED RANGE without changing PASS/FAIL', () => {
    const inp = clone(exampleInputs());
    inp.plate.t_mm = 4; // thin plate → large δ/t
    inp.plate.edgeCondition = 'simplySupported';
    inp.criteria.fPlate = 100; // keep the plate check passing
    inp.criteria.fBending = 100;
    const r = runCalculation(inp);
    expect(r.warnings.some((w) => w.id === 'EQ-W1')).toBe(true);
    expect(r.status).toBe('PASS');
    expect(r.verdict).toBe('PASS – OUTSIDE VALIDATED RANGE');
  });
  it('an informational warning alone leaves the verdict plain', () => {
    const inp = clone(exampleInputs());
    inp.memberLoads = [];
    inp.material.nu = 0.31; // EQ-W12 informational
    inp.criteria = { fBending: 100, fShear: 100, fPlate: 100, memberDeflectionRatio: 1, plateDeflectionRatio: null };
    const r = runCalculation(inp);
    expect(r.warnings.some((w) => w.id === 'EQ-W12')).toBe(true);
    expect(r.warnings.some((w) => w.kind === 'applicability')).toBe(false);
    expect(r.verdict).toBe('PASS');
  });
});

describe('Member grouping and equipment-dominated fallback', () => {
  it('stiffener with equipment is assessed separately', () => {
    const r = runCalculation(exampleInputs());
    expect(r.members.some((m) => m.stiffeners.length === 1 && m.stiffeners[0] === 3)).toBe(true);
  });
  it('point-load dominated member uses b_e = s/2 and raises EQ-W11', () => {
    const inp = clone(exampleInputs());
    inp.memberLoads = [{ kind: 'point', stiffener: 2, P_N: 100_000, x_mm: 1000, factor: 1 }];
    const r = runCalculation(inp);
    const m = r.members.find((mm) => mm.stiffeners.includes(2))!;
    expect(m.eb.fallback).toBe(true);
    expect(m.section.be_mm).toBe(250);
    expect(r.warnings.some((w) => w.id === 'EQ-W11')).toBe(true);
  });
});
