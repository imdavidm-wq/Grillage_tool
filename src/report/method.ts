// Report section 2 "Method": a short, formula-level description of what the tool calculates and
// how, so the three load-path methods (C, A, B) and the checks can be followed without reading the
// detailed record (feedback round 2). Pure rendering of the CalcResult: nothing is recalculated
// here except the hand-check line M = wL²/8 (or /12), which is shown beside the solved value.

import type { CalcResult } from '../engine/run';
import { familyWords } from '../engine/geometry';
import { planeOf } from '../engine/types';
import { fmt } from '../engine/record';
import { texToMathML, escapeHtml } from './mathml';
import { methodAOrder } from './report';

type Cat = 'REF' | 'DER' | 'IDL' | 'USR' | 'NUM';

/** One formula row: equation, what it means, evidence category and register id. */
function row(tex: string, meaning: string, cat: Cat, ref: string): string {
  return `<tr><td class="eq">${texToMathML(tex)}</td><td>${meaning}</td><td><span class="cat cat-${cat}">${cat}</span></td><td>${escapeHtml(ref)}</td></tr>`;
}
const table = (rows: string[]) => `<table class="grid method"><tr><th>Formula</th><th>Meaning</th><th>Cat.</th><th>Ref.</th></tr>${rows.join('')}</table>`;

export function methodSection(r: CalcResult, n: number): string {
  const inp = r.inputs;
  const lay = r.layout;
  const w = familyWords(planeOf(inp.structureType));
  const circle = inp.boundary.shape === 'circle';
  const multi = !!(inp.girders || inp.transverses || inp.vgirders);
  const spansTo = lay?.pressureDir === 'h' ? `${w.transverse.many}${inp.girders ? ` and ${w.girder.many}` : ''}` : w.stiffener.many;
  const ebMethods = new Set([inp.stiffeners.effectiveBreadth.method, inp.girders?.effectiveBreadth.method, inp.transverses?.effectiveBreadth.method, inp.vgirders?.effectiveBreadth.method]);
  const h: string[] = [];
  const s = (k: number) => `${n}.${k}`;

  h.push(`<h2>${n} Method (formula summary)</h2>`);
  h.push(
    `<p>The stiffened plating is idealised as a <b>grid of beams</b>: each member (${[w.stiffener.many, inp.transverses ? w.transverse.many : '', inp.girders ? w.girder.many : '', inp.vgirders ? w.vgirder.many : ''].filter(Boolean).join(', ')}) acts with an effective breadth of attached plating, and the plating between members is checked as separate plate panels. This is a beam-and-plate hand-calculation model, <b>not a finite-element analysis</b>. The detailed numbers for this design are in sections ${n + 3} (calculations) and ${n + 4} (checks); this section states the formulas only.</p>`,
  );

  // Load path
  const order = r.comparison ? `${methodAOrder(r.comparison.groups, w)} → boundary` : `${w.stiffener.many} → boundary`;
  h.push(`<h3>${s(1)} Load path</h3>`);
  h.push(
    `<p>Pressure p on the plating → plating spans to the ${escapeHtml(spansTo)} → ${multi ? escapeHtml(`members carry each other (Method A order: ${order})`) : escapeHtml(order)}. The outermost strips of plating deliver their load straight to the ${circle ? 'hull' : 'boundary'}.</p>`,
  );

  // Loads
  h.push(`<h3>${s(2)} Pressure to line load</h3>`);
  h.push(
    table([
      row('p = \\frac{p_{kPa}}{1000}', 'design pressure in N/mm² (MPa)', 'NUM', 'EQ-N4'),
      circle
        ? row('w = p\\,\\bar{b} = \\frac{p\\,A}{c}', 'line load on a member: pressure on its strip of plating (area A between the half-way lines to its neighbours, EQ-31) spread over its chord c = 2√(R² − d²)', 'IDL', 'EQ-31/33')
        : row('w = p\\,b', 'line load on a member: pressure × tributary breadth b (half-way to each neighbour)', 'IDL', 'EQ-16'),
      ...(inp.plateLoads.length ? [row('q_e = \\frac{P\\,f}{(x_2 - x_1)(y_2 - y_1)}', 'equipment on plating: load × amplification factor spread over its footprint, routed like pressure', 'IDL', 'EQ-26')] : []),
    ]),
  );

  // Sections
  h.push(`<h3>${s(3)} Member section (member + attached plating)</h3>`);
  h.push(
    table([
      ...(ebMethods.has('faulkner')
        ? [row('\\frac{b_e}{b} = \\frac{1.1}{1 + 2 (b / C_L)^2} \\le 1', 'effective breadth of attached plating; C_L = distance between zero-moment points (L for simply supported, L/√3 fixed)', 'REF', 'EQ-12/13')]
        : []),
      ...(ebMethods.has('full') ? [row('b_e = b', 'full tributary breadth', 'IDL', 'EQ-10')] : []),
      ...(ebMethods.has('user') ? [row('b_e = b_{e,user}', 'user value', 'USR', 'EQ-11')] : []),
      row('\\bar{y} = \\frac{\\sum A_i y_i}{\\sum A_i}', 'neutral axis of the composite section (plate strip b_e × t, web, flange)', 'REF', 'EQ-01'),
      row('I = \\sum (I_i + A_i (y_i - \\bar{y})^2)', 'second moment of area (parallel-axis theorem)', 'REF', 'EQ-02'),
      row('Z_f = \\frac{I}{y_f}, \\; Z_p = \\frac{I}{y_p}', 'section moduli at the flange tip and at the plate fibre', 'REF', 'EQ-03'),
      row('A_v = h_w t_w', 'shear area = web only', 'IDL', 'EQ-04'),
    ]),
  );

  // Three methods
  h.push(`<h3>${s(4)} Member forces: three methods</h3>`);
  if (!multi) {
    h.push(
      `<p>With one family of ${escapeHtml(w.stiffener.many)} on the boundary there is only one load path, and Methods C, A and B give the same answer. Each ${escapeHtml(w.stiffener.one.toLowerCase())} is a single beam of span L:</p>`,
    );
    h.push(
      table([
        row('M_{max} = \\frac{w L^2}{8}, \\; \\delta = \\frac{5 w L^4}{384 E I}', 'simply supported ends, uniform load (mid-span)', 'REF', 'EQ-18'),
        row('M_{end} = \\frac{w L^2}{12}, \\; \\delta = \\frac{w L^4}{384 E I}', 'fixed ends, uniform load (moment at the ends, deflection at mid-span)', 'REF', 'EQ-18'),
        row('R = \\frac{w L}{2}, \\; V_{max} = R', 'end reactions and shear', 'REF', 'EQ-25'),
      ]),
    );
    h.push('<p class="small">Equipment and patch loads are added by superposition of the Roark Table 8.1 cases (EQ-17/19); the solved values in the calculations include them.</p>');
  } else {
    h.push(
      `<p>Where members cross, the share of load each one carries depends on their relative stiffness. The tool computes it three ways. <b>Method B decides the verdict</b>; A and C are comparisons that show how much the idealisation matters (they are not validation).</p>`,
    );
    h.push('<table class="grid method"><tr><th>Method</th><th>Idea</th><th>Formulas</th><th>Cat.</th></tr>');
    h.push(
      `<tr><td><b>C</b> tributary area (hand check)</td><td>Each member on its own, simply supported between its supports (crossings with members of a higher level); loaded by the pressure on the area it supports. No continuity, rigid supports.</td><td class="eq">${texToMathML('w = p\\,\\bar{b} + \\frac{\\sum R}{L}')}<br>${texToMathML('M = \\frac{w L^2}{8}, \\; R = \\frac{w L}{2}')}</td><td><span class="cat cat-IDL">IDL</span> EQ-28, P-27</td></tr>`,
    );
    h.push(
      `<tr><td><b>A</b> series (rigid supports)</td><td>Levels in order of stiffness (${escapeHtml(order)}). Each level is a continuous beam on rigid supports at the members of the level above; its support reactions are applied as point loads to that level.</td><td class="eq">${texToMathML('k = \\frac{c\\,E I}{L^3}, \\; c = 48 \\text{ (SS)}, 192 \\text{ (fixed)}')}<br>${texToMathML('P_{level+1} = R_{level}')}</td><td><span class="cat cat-IDL">IDL</span> EQ-25/27, P-07/P-24</td></tr>`,
    );
    h.push(
      `<tr><td><b>B</b> coupled grid (verdict)</td><td>All members together as one grid of beam elements, joined at the crossings (equal deflection, torsion neglected). Each member's forces follow from the solved grid; supports are only the boundary.</td><td class="eq">${texToMathML('K\\,u = F')}<br>${texToMathML('M(s), V(s), \\delta(s) \\text{ from } u')}</td><td><span class="cat cat-NUM">NUM</span> EQ-22/23, EQ-N3</td></tr>`,
    );
    h.push('</table>');
    if (r.comparison?.eta)
      h.push(
        `<p class="small">A fourth hand estimate, the Rankine–Grashof split ${texToMathML('\\eta_i = \\frac{K_i}{\\sum K}, \\; K = \\frac{E I}{C s L^4}')} (EQ-20), is shown beside Method B in section ${n + 4} for two crossing families; it is comparison only.</p>`,
      );
    h.push(
      `<p class="small">Section ${n + 3} records the Method B calculation of every member in full; section ${n + 4} tabulates Methods C, A and B side by side, and ${s(7)} below works one Method C span by hand.</p>`,
    );
  }

  // Plate
  h.push(`<h3>${s(5)} Plate panels</h3>`);
  h.push(
    table([
      row('\\sigma_{max} = \\frac{\\beta\\,q\\,b^2}{t^2}', `plate bending stress, b = short side, β from a/b (${inp.plate.edgeCondition === 'simplySupported' ? 'simply supported' : 'fixed'} edges)`, 'REF', inp.plate.edgeCondition === 'simplySupported' ? 'EQ-35' : 'EQ-36'),
      row('y_{max} = \\frac{\\alpha\\,q\\,b^4}{E\\,t^3}', 'plate deflection, α from a/b', 'REF', inp.plate.edgeCondition === 'simplySupported' ? 'EQ-35' : 'EQ-36'),
    ]),
  );

  // Checks
  h.push(`<h3>${s(6)} Stresses, checks and verdict</h3>`);
  const cr = inp.criteria;
  h.push(
    table([
      row('\\sigma_f = \\frac{M}{Z_f}, \\; \\sigma_p = \\frac{M}{Z_p}', 'member bending stress at the flange tip and plate fibre', 'REF', 'EQ-40'),
      row('\\tau = \\frac{|V|_{max}}{A_v}', 'average web shear stress', 'IDL', 'EQ-41'),
      row(`\\sigma_{allow} = ${fmt(cr.fBending, 3)}\\,\\sigma_y, \\; \\tau_{allow} = ${fmt(cr.fShear, 3)}\\,\\frac{\\sigma_y}{\\sqrt{3}}, \\; \\sigma_{plate} = ${fmt(cr.fPlate, 3)}\\,\\sigma_y`, 'allowables from your factors (placeholders, no standard claimed)', 'USR', 'EQ-42'),
      row(`\\delta \\le \\frac{L}{${fmt(cr.memberDeflectionRatio, 4)}}${cr.plateDeflectionRatio ? `, \\; y \\le \\frac{b}{${fmt(cr.plateDeflectionRatio, 4)}}` : ''}`, 'deflection limits', 'USR', 'EQ-43'),
      row('U = \\frac{\\text{demand}}{\\text{allowable}}', 'utilisation of each check; PASS if every U ≤ 1', 'USR', '—'),
    ]),
  );
  h.push(
    `<p class="small">Before any PASS/FAIL is given, audits check equilibrium (applied load = reactions + outboard strips), the linear solve residual and finiteness of all results (section ${n + 5}). If an audit fails the result is CALCULATION INVALID, not PASS or FAIL.</p>`,
  );

  // Worked Method C span
  const tr = r.methods?.rows.filter((x) => x.traceC).reduce<NonNullable<CalcResult['methods']>['rows'][number] | null>((a, b) => (!a || b.UC > a.UC ? b : a), null);
  if (tr?.traceC) {
    const t = tr.traceC;
    const wTot = t.wOwn + t.wRec;
    const c = t.end === 'SS' ? 8 : 12;
    h.push(`<h3>${s(7)} Worked hand check (Method C, highest-utilised member: ${escapeHtml(tr.member)})</h3>`);
    h.push(
      `<p>Governing span L = ${fmt(t.L, 4)} mm, ${t.end === 'SS' ? 'simply supported' : 'fixed'} ends. Line load ${texToMathML(`w = p\\,\\bar{b} + \\frac{\\sum R}{L} = ${fmt(t.wOwn, 4)} + ${fmt(t.wRec, 4)} = ${fmt(wTot, 4)}`)} N/mm.</p>`,
    );
    if (t.uniformOnly)
      h.push(
        `<p>${texToMathML(`M = \\frac{w L^2}{${c}} = \\frac{${fmt(wTot, 4)} \\times ${fmt(t.L, 4)}^2}{${c}} = ${fmt((wTot * t.L * t.L) / c / 1e6, 4)}`)} kN·m; solved closed form ${fmt(t.M / 1e6, 4)} kN·m.</p>`,
      );
    else h.push(`<p>The span also carries equipment or patch loads, so M is not wL²/${c}; closed-form result |M|max = ${fmt(t.M / 1e6, 4)} kN·m (superposition, EQ-19).</p>`);
    h.push(`<p>Governing check: ${escapeHtml(t.check)} = ${fmt(t.demand, 4)} / ${fmt(t.capacity, 4)} ${escapeHtml(t.unit)}, U<sub>C</sub> = ${fmt(tr.UC, 3)} (Method B: U = ${fmt(tr.UB, 3)}).</p>`);
  }

  // Search
  h.push(`<h3>${s(tr?.traceC ? 8 : 7)} Design search (if used)</h3>`);
  h.push(
    '<p class="small">The design search only proposes inputs; every candidate is checked by the calculation above, and a chosen design is re-run as an ordinary design (this report). It enumerates the user grid in full except that each stiffener-depth scan stops at its first passing depth, which is exact because mass never falls with depth (derived; docs/review/optimiser_proof.md). The result is the lightest passing design in the grid, not a continuous optimum (EQ-O1).</p>',
  );
  return h.join('\n');
}
