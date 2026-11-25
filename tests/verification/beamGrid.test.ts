// Stiffness solver verification (proposal 03 §5.4; 04 §6 M1, M6).
// V-K1 compares stiffness-only quantities (nodal displacements, reactions) with the
// closed form AND with the external seed values; V-K2 continuous beam; B9/V-K3b crossing
// beams; V-K4 discrete 5×3 grid (Phase 0 force method, independently reproduced by the
// review script docs/review/checks/grid_and_orthotropic_check.py); V-K6 mechanism; V-K9
// extreme stiffness ratio.
import { describe, it, expect } from 'vitest';
import { solveGrid, GridError, type GridNode, type GridMember } from '../../src/engine/beamGrid';
import { solveBeam, type BeamLoad } from '../../src/engine/beam1d';
import { TOL, expectRel } from './tolerances';

const EI = 2e12;
const L = 2000;

/** A single member on two end supports, with optional interior nodes. */
function line(loads: BeamLoad[], fixed: boolean, interior: number[] = []) {
  const xs = [0, ...interior, L];
  const nodes: GridNode[] = xs.map((x, i) => ({ x, y: 0, wFixed: i === 0 || i === xs.length - 1 }));
  const m: GridMember = { name: 'm', nodes: xs.map((_, i) => i), EI, loads, fixedStart: fixed, fixedEnd: fixed, hinges: [] };
  return solveGrid(nodes, [m]);
}

describe('V-K1 stiffness solver vs closed form and seed values (class N, T0′)', () => {
  const cases: [string, BeamLoad[]][] = [
    ['UDL', [{ kind: 'udl', w: 60, x1: 0, x2: L, label: 'u' }]],
    ['point at 500', [{ kind: 'point', P: 10_000, a: 500, label: 'p' }]],
    ['patch 300–1400 + point', [{ kind: 'udl', w: 60, x1: 300, x2: 1400, label: 'u' }, { kind: 'point', P: 10_000, a: 1700, label: 'p' }]],
  ];
  for (const fixed of [false, true])
    for (const [name, loads] of cases)
      it(`${fixed ? 'FF' : 'SS'} ${name}: reactions, interior nodal deflection, extremes`, () => {
        const cf = solveBeam(L, EI, fixed ? 'FF' : 'SS', loads);
        const g = line(loads, fixed, [700, 1250]);
        expectRel(g.reactions.get(0)!, cf.RA, TOL.T0p);
        expectRel(g.reactions.get(3)!, cf.RB, TOL.T0p);
        expectRel(g.w[1]!, cf.v(700), TOL.T0p);
        expectRel(g.w[2]!, cf.v(1250), TOL.T0p);
        const m = g.members[0]!;
        expectRel(m.Mmax.value, cf.Mmax.value, TOL.T0p);
        expectRel(m.vmaxAbs.value, cf.vmax.value, TOL.T0p);
        for (const x of [111, 640, 1333, 1900]) expectRel(m.M(x), cf.M(x), TOL.T0p, Math.abs(cf.Mmax.value));
      });
  it('seed B2 and B4 values directly from the grid', () => {
    expectRel(line([{ kind: 'udl', w: 60, x1: 0, x2: L, label: 'u' }], false, [1000]).w[1]!, 6.25, TOL.T0p);
    const g = line([{ kind: 'point', P: 10_000, a: 500, label: 'p' }], true, [800]);
    expectRel(g.reactions.get(0)!, 8437.5, TOL.T0p);
    expectRel(g.w[1]!, 0.1125, TOL.T0p);
  });
});

describe('V-K2 two-span continuous beam (B12b stiffener): 3/8, 10/8, 3/8 wℓ (class M)', () => {
  it('reactions', () => {
    const nodes: GridNode[] = [0, 1000, 2000].map((y) => ({ x: 0, y, wFixed: true }));
    const g = solveGrid(nodes, [{ name: 's', nodes: [0, 1, 2], EI, loads: [{ kind: 'udl', w: 50, x1: 0, x2: 2000, label: 'p' }], fixedStart: false, fixedEnd: false, hinges: [] }]);
    expectRel(g.reactions.get(0)!, 18_750, TOL.T0p);
    expectRel(g.reactions.get(1)!, 62_500, TOL.T0p);
    expectRel(g.reactions.get(2)!, 18_750, TOL.T0p);
  });
  it('a hinge at the interior support gives two simple spans (B12a): 25 000 / 50 000 / 25 000', () => {
    const nodes: GridNode[] = [0, 1000, 2000].map((y) => ({ x: 0, y, wFixed: true }));
    const g = solveGrid(nodes, [{ name: 's', nodes: [0, 1, 2], EI, loads: [{ kind: 'udl', w: 50, x1: 0, x2: 2000, label: 'p' }], fixedStart: false, fixedEnd: false, hinges: [1] }]);
    expectRel(g.reactions.get(1)!, 50_000, TOL.T0p);
    expectRel(g.reactions.get(0)!, 25_000, TOL.T0p);
  });
});

function crossing(L1: number, L2: number, fixed2: boolean) {
  // beam 1 along x through (0,0)…(L1,0); beam 2 along y; intersection at both midspans
  const nodes: GridNode[] = [
    { x: -L1 / 2, y: 0, wFixed: true },
    { x: L1 / 2, y: 0, wFixed: true },
    { x: 0, y: -L2 / 2, wFixed: true },
    { x: 0, y: L2 / 2, wFixed: true },
    { x: 0, y: 0, wFixed: false, P: 10_000 },
  ];
  return solveGrid(nodes, [
    { name: 'b1', nodes: [0, 4, 1], EI: 2e12, loads: [], fixedStart: false, fixedEnd: false, hinges: [] },
    { name: 'b2', nodes: [2, 4, 3], EI: 2e12, loads: [], fixedStart: fixed2, fixedEnd: fixed2, hinges: [] },
  ]);
}

describe('B9 two crossing SS beams, point load at the intersection (class M + Q)', () => {
  const g = crossing(2000, 3000, false);
  it('load split 27/35 and 8/35; common deflection 0.642857 mm', () => {
    expectRel(g.members[0]!.delivered.get(0)! * 2, 7714.2857, 1e-7);
    expectRel(g.members[1]!.delivered.get(2)! * 2, 2285.7143, 1e-7);
    expectRel(g.w[4]!, 0.642857142857, TOL.T0p);
  });
  it('V-K3 invariants: identical beams split equally; stiffer/shorter beam attracts more', () => {
    const eq = crossing(2000, 2000, false);
    expectRel(eq.members[0]!.delivered.get(0)!, 2500, TOL.T0p);
    const short = crossing(1500, 3000, false);
    expect(short.members[0]!.delivered.get(0)! * 2).toBeGreaterThan(7714.29);
  });
  it('V-K3b beam 2 fixed–fixed: P1 = 4576.27 N', () => {
    const f = crossing(2000, 3000, true);
    expectRel(f.members[0]!.delivered.get(0)! * 2, 10_000 * (27 / 192) / (27 / 192 + 8 / 48), TOL.T0p);
  });
});

describe('V-K4 discrete 5×3 grid G-1 (class M for the idealisation; force method, Phase 0 + review)', () => {
  // x-members span 2000 (along x) at y = 300 … 2700; y-members span 3000 at x = 400, 1000, 1600.
  // All SS; EI = 2×10¹²; w = 60 N/mm on the x-members only.
  const ys = [300, 900, 1500, 2100, 2700];
  const xs = [400, 1000, 1600];
  const nodes: GridNode[] = [];
  const id = new Map<string, number>();
  const add = (x: number, y: number, fixed: boolean) => {
    const k = `${x},${y}`;
    if (!id.has(k)) {
      id.set(k, nodes.length);
      nodes.push({ x, y, wFixed: fixed });
    }
    return id.get(k)!;
  };
  const members: GridMember[] = [];
  for (const y of ys)
    members.push({
      name: `x@${y}`,
      nodes: [add(0, y, true), ...xs.map((x) => add(x, y, false)), add(2000, y, true)],
      EI,
      loads: [{ kind: 'udl', w: 60, x1: 0, x2: 2000, label: 'p' }],
      fixedStart: false,
      fixedEnd: false,
      hinges: [],
    });
  for (const x of xs)
    members.push({ name: `y@${x}`, nodes: [add(x, 0, true), ...ys.map((y) => add(x, y, false)), add(x, 3000, true)], EI, loads: [], fixedStart: false, fixedEnd: false, hinges: [] });
  const g = solveGrid(nodes, members);
  it('centre x-member: M(1000) = 3.1707×10⁷ N·mm, δ = 6.5737 mm', () => {
    const c = g.members[2]!;
    expectRel(c.M(1000), 3.1707e7, 5e-5);
    expectRel(c.v(1000), 6.5737, 5e-5);
  });
  it('load carried to the y-members: 146 018 N; node forces on the centre x-member −1397.6 / −2296.6 / −1397.6 N', () => {
    const toY = members.slice(5).reduce((acc, _m, j) => acc + g.members[5 + j]!.totalLoad + [...g.members[5 + j]!.delivered.entries()].filter(([n]) => nodes[n]!.wFixed).reduce((a, [, v]) => a + v, 0), 0);
    expectRel(toY, 146_018, 5e-5);
    const c = g.members[2]!;
    // Force on the x-member from each y-member = load the x-member delivers to that node.
    const f = xs.map((x) => c.delivered.get(id.get(`${x},1500`)!)!);
    expectRel(f[0]!, -1397.6, 5e-4);
    expectRel(f[1]!, -2296.6, 5e-4);
  });
  it('global equilibrium (AUD-01) and solver residual (AUD-06)', () => {
    const applied = 5 * 60 * 2000;
    const R = [...g.reactions.values()].reduce((a, b) => a + b, 0);
    expectRel(R, applied, 1e-10);
    expect(g.residualRel).toBeLessThan(1e-9);
  });
});

describe('V-K6 mechanism → controlled error (class X)', () => {
  it('member with a single support throws GridError', () => {
    const nodes: GridNode[] = [{ x: 0, y: 0, wFixed: true }, { x: 1000, y: 0, wFixed: false }];
    expect(() => solveGrid(nodes, [{ name: 'c', nodes: [0, 1], EI, loads: [{ kind: 'point', P: 1, a: 1000, label: 'p' }], fixedStart: false, fixedEnd: false, hinges: [] }])).toThrow(GridError);
  });
});

describe('V-K9 extreme stiffness ratio 10⁵ (class N; review M6)', () => {
  it('girder 10⁵ × stiffer than the member it supports: equilibrium and residual still hold', () => {
    const nodes: GridNode[] = [
      { x: 0, y: 0, wFixed: true },
      { x: 0, y: 2000, wFixed: true },
      { x: -1500, y: 1000, wFixed: true },
      { x: 1500, y: 1000, wFixed: true },
      { x: 0, y: 1000, wFixed: false },
    ];
    const g = solveGrid(nodes, [
      { name: 's', nodes: [0, 4, 1], EI: 2e10, loads: [{ kind: 'udl', w: 50, x1: 0, x2: 2000, label: 'p' }], fixedStart: false, fixedEnd: false, hinges: [] },
      { name: 'g', nodes: [2, 4, 3], EI: 2e15, loads: [], fixedStart: false, fixedEnd: false, hinges: [] },
    ]);
    const R = [...g.reactions.values()].reduce((a, b) => a + b, 0);
    expectRel(R, 100_000, 1e-9);
    expect(g.residualRel).toBeLessThan(1e-9);
    // Nearly rigid girder: the member approaches the two-span continuous result 10/8 wℓ = 62 500 N.
    expectRel(g.members[0]!.delivered.get(4)!, 62_500, 1e-3);
  });
});
