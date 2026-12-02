// Calculation report (proposal 01 §14). A pure rendering of the CalcResult record:
// nothing is recalculated here (V-R1). Output is a standalone HTML document that can be
// saved and printed to PDF from the browser. Exceptions, both labelled in the report: the hand-check
// line of section 2 (method.ts) and the post-processing stresses (engine/stress.ts, for information).

import type { CalcResult } from '../engine/run';
import { familyWords, type Family, type FamilyWords } from '../engine/geometry';
import { planeOf } from '../engine/types';
import { ledgerMeaning } from './ledgerText';
import { CATEGORY_LABEL, fmt, type Step } from '../engine/record';
import { texToMathML, escapeHtml } from './mathml';
import { methodSection } from './method';
import { memberStress, plateStresses, resultOf } from '../engine/stress';

/** Short source descriptions for the equation-register extract (02 §K). */
export const EQ_REGISTER: Record<string, string> = {
  'EQ-01': 'Composite area and centroid (first moment of area). MIT 2.080J Lecture 7 Eq. (7.66).',
  'EQ-02': 'Parallel-axis theorem for I about the neutral axis.',
  'EQ-03': 'Section modulus Z = I / distance to named fibre (σ = M c / I).',
  'EQ-04': 'Shear area A_v = h_w t_w (convention; engineering idealisation).',
  'EQ-05': 'Mass per length = ρ × area.',
  'EQ-10': 'Effective breadth = full tributary breadth (idealisation).',
  'EQ-11': 'Effective breadth = user value (user criterion).',
  'EQ-12': 'Faulkner (1973) Part I Eq. (1), PDF p. 11; capped at b_e ≤ b (R-003).',
  'EQ-13': 'Distance between zero-moment points from the uniform-load moment diagram (derived from Roark 7th Table 8.1 2d/2e).',
  'EQ-14': 'Clarkson half-spacing, reported by Faulkner (1973) PDF p. 14.',
  'EQ-16': 'Tributary line load w = p s (idealisation).',
  'EQ-17': 'Roark 7th ed. Table 8.1 cases 1d/1e (point load), printed p. 190.',
  'EQ-18': 'Roark 7th ed. Table 8.1 cases 2d/2e (distributed load), printed p. 193.',
  'EQ-17/18': 'Roark 7th ed. Table 8.1 general expressions, printed p. 189.',
  'EQ-19': 'Superposition; patch = case 2(a = x1) − case 2(a = x2).',
  'EQ-22': 'Crossing / supporting members: compatibility at intersections (force method, Udoeyo 2020 Ch. 10, printed p. 284); torsion neglected.',
  'EQ-23': 'Direct stiffness, exact Euler–Bernoulli elements (slope-deflection basis, Udoeyo §11.3, printed p. 320); fixed-end actions from Roark 7th Table 8.1 cases 1d/2d.',
  'EQ-22/23': 'Direct-stiffness beam grid (EQ-22, EQ-23).',
  'EQ-25': 'Statics: reactions from equilibrium; reactions of one level applied as point loads on the next.',
  'EQ-26': 'Equipment footprint on plating spread as pressure over the footprint and routed by tributary strips (idealisation).',
  'EQ-20': 'Rankine–Grashof two-family split η_i = K_i/ΣK, K = EI/(C s L⁴), C = 5/384 (SS) or 1/384 (fixed), Roark 7th Table 8.1 cases 2e/2d, printed p. 193 (derived; comparison only, never the acceptance basis, not conservative: about 20–27% low on the central moment relative to a torsion-free point-connected grid, 04 R4).',
  'EQ-27': 'Method A order by stiffness: family stiffness k = c·EI/L³ of its longest member, c = 48 (SS) or 192 (fixed), derived from the mid-span point-load deflections PL³/48EI and PL³/192EI (point-load cases of Roark 7th Table 8.1, EQ-17, printed p. 190); the softer family is supported by the stiffer (P-24, idealisation).',
  'EQ-28': 'Method C load: w = p·b̄ + ΣR/L (own strip pressure plus the reactions of the supported members spread over the span = pressure on the area supported); each span simply supported between its supports, Roark 7th Table 8.1 closed forms (idealisation; hand check, comparison only).',
  'EQ-30': 'Chord of a straight member crossing a circle, c = 2√(R² − d²) (derived, Pythagoras).',
  'EQ-31': 'Area of the circle between two parallel lines, A = F(d₂) − F(d₁), F(d) = d√(R² − d²) + R² arcsin(d/R) (derived, ∫ c(d) dd).',
  'EQ-32': 'Member segments from line–line and line–circle intersections (derived geometry).',
  'EQ-33': 'Strip pressure load p·A spread uniformly over the member chord: w = p·A/c (idealisation; equals p·s for a rectangle).',
  'EQ-35': 'Roark 7th ed. Table 11.4 case 1a (all edges simply supported), printed p. 502.',
  'EQ-36': 'Roark 7th ed. Table 11.4 case 8a (all edges fixed), printed p. 508.',
  'EQ-37': 'Linear interpolation of tabulated plate coefficients (numerical method).',
  'EQ-40': 'Bending stress σ = M / Z at named fibre.',
  'EQ-41': 'Average web shear τ = V / A_v (idealisation).',
  'EQ-42': 'Allowable stresses: user-defined factors × σy; τ via σy/√3.',
  'EQ-43': 'Deflection limits L/n and b/n (user-defined).',
  'EQ-N1': 'Extremes evaluated analytically at breakpoints and zero-shear / zero-slope points.',
  'EQ-N3': 'Dense Gaussian elimination with partial pivoting; residual and pivot ratio reported (AUD-06).',
  'EQ-N4': 'Unit conversion at the input boundary.',
  'EQ-N5': 'Deflection plot only: member deflections on member lines, Coons blend between them, plus each bay’s plate deflection × a mode shape. A plotting interpolation, not an FE field; no check uses it.',
};

const ASSUMPTIONS_STAGE1: [string, string][] = [
  ['P-01', 'Linear elastic, small displacement, static.'],
  ['P-02', 'Euler–Bernoulli members; shear deformation neglected.'],
  ['P-03', 'Attached plating acts over b_e; one prismatic section per member.'],
  ['P-04', 'Pressure reaches stiffeners by tributary strips; outer strips deliver half to the boundary.'],
  ['P-09', 'Supporting boundaries are rigid; end condition as selected (SS or fixed).'],
  ['P-10', 'Plate panel edges as selected (default clamped at stiffener lines).'],
  ['P-11', 'Span = centre-to-centre of supports; brackets not modelled.'],
  ['P-12', 'Effective breadth by the selected method, capped at b_e ≤ b.'],
  ['P-13', 'σ = M/Z at named fibres; τ = V/(h_w t_w).'],
  ['P-14', 'Equipment amplification factors are user-defined and applied once.'],
  ['P-15', 'Allowables are user-defined; no design standard is claimed.'],
  ['P-06', 'Two-level runs: member torsion and plate twisting stiffness neglected in the grid.'],
  ['P-07', 'Multi-level runs, Method A only: supporting members are rigid supports for the members they carry. Method B (verdict) removes this assumption.'],
  ['P-08', 'Two-level runs: members connect at points on the plate plane; neutral-axis offsets between stiffeners and girders ignored.'],
  ['—', 'Equipment loads act on the named stiffener, in the same direction as the pressure; local plating under equipment is not checked.'],
];

/** Additional idealisations for a circular boundary (02 §I). */
const ASSUMPTIONS_CIRCLE: [string, string][] = [
  ['P-18', 'Circular boundary: members are straight chords ending at the hull, which is a rigid line support (P-09); in-plane hull effects are excluded (01 §8 item 1).'],
  ['P-19', 'Each stiffener carries exactly the pressure on its own strip (EQ-31), spread uniformly along its chord (EQ-33); the plating outboard of the outer strips goes directly to the hull.'],
  ['P-20', 'Plate panels next to the hull are idealised as rectangles: bay width on the centre line × segment of the longer bounding stiffener.'],
];

export function unitHtml(u: string): string {
  return escapeHtml(u).replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\^4/g, '⁴');
}

export function hashString(s: string): string {
  // FNV-1a 32-bit: identifies the exact input set in the report header (not a security hash).
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function stepHtml(st: Step, n: string): string {
  const cat = `<span class="cat cat-${st.category}">${st.category}</span>`;
  const ref = st.ref ? ` · ${escapeHtml(st.ref)}` : '';
  const parts: string[] = [`<div class="step"><div class="step-h"><b>${n} ${escapeHtml(st.title)}</b> ${cat}<span class="ref">${ref}</span></div>`];
  if (st.source) parts.push(`<div class="src">Source: ${escapeHtml(st.source)}</div>`);
  if (st.symbolic) parts.push(`<div class="eq">${texToMathML(st.symbolic)}</div>`);
  if (st.substituted) parts.push(`<div class="eq">${texToMathML(st.substituted)}</div>`);
  if (st.result)
    parts.push(`<div class="res">= <b>${escapeHtml(fmt(st.result.value))}</b> ${unitHtml(st.result.unit)}</div>`);
  if (st.note) parts.push(`<div class="note">${escapeHtml(st.note)}</div>`);
  parts.push('</div>');
  return parts.join('');
}

/** Method A levels in words; a joint level (P-26) shown as "[a + b as one grid]". */
export function methodAOrder(groups: Family[][], w: Record<Family, FamilyWords>): string {
  return groups.map((g) => (g.length > 1 ? `[${g.map((f) => w[f].many).join(' + ')} as one grid]` : w[g[0]!].many)).join(' → ');
}

function structureText(r: CalcResult): string {
  const lv = r.comparison?.levels;
  const w = familyWords(planeOf(r.inputs.structureType));
  const fams = [r.inputs.transverses ? w.transverse.many : '', w.stiffener.many, r.inputs.girders ? w.girder.many : '', r.inputs.vgirders ? w.vgirder.many : ''].filter(Boolean).join(', ');
  const path = lv ? `${lv.length} level${lv.length > 1 ? 's' : ''} in series (${lv.map((f) => w[f].many).join(' → ')})` : 'one level';
  const base =
    r.inputs.structureType === 'majorBulkhead' ? 'Major bulkhead, circular boundary' : r.inputs.structureType === 'deck' ? 'Deck panel, rectangular boundary' : 'Minor bulkhead, rectangular boundary';
  return `${base}: ${fams}; ${path}`;
}

/** Post-processing stresses for information (Post-processing tab, engine/stress.ts). Derived from
 *  the record's solved M(s), V(s) and section properties; not checks, not part of the verdict. */
function stressSummary(r: CalcResult): string {
  const lay = r.layout;
  if (!lay) return '';
  const rows: string[] = [];
  const seen = new Set<string>();
  for (const m of lay.members) {
    const res = resultOf(r, m);
    if (!res || seen.has(res.name)) continue;
    seen.add(res.name);
    const st = memberStress(r, m);
    if (!st) continue;
    const p = st.at(st.max.s);
    rows.push(
      `<tr><td>${escapeHtml(res.name)}</td><td>${fmt(st.max.vm, 4)}</td><td>${fmt(st.max.s, 4)}</td><td>${fmt(p.vmTip, 3)} / ${fmt(p.vmWebTop, 3)} / ${fmt(p.vmWebBottom, 3)} / ${fmt(p.vmPlate, 3)}</td><td>${fmt(p.tWebBottom, 3)}</td></tr>`,
    );
  }
  const bays = plateStresses(r);
  const worst = bays.reduce<(typeof bays)[number] | null>((a, b) => (!a || b.vm > a.vm ? b : a), null);
  return [
    '<h3>Post-processing stresses (for information; not checked)</h3>',
    '<p class="small">Beam-and-plate idealisation, not finite-element stresses. Members: σ = M·(y − ȳ)/I, τ = V·Q/(I·t<sub>w</sub>) (peak shear flow), σ<sub>vm</sub> = √(σ² + 3τ²) at the flange tip, web–flange junction, web foot and plate face. Plating: local plate bending (short side σ, long side νσ) plus the bounding members’ plate-fibre stress, worst combination (upper bound). No acceptance criterion is applied (decided 2026-12-02).</p>',
    '<table class="grid"><tr><th>Member</th><th>Max σ<sub>vm</sub> (MPa)</th><th>at s (mm)</th><th>σ<sub>vm</sub> tip / web top / web foot / plate there (MPa)</th><th>τ at web foot (MPa)</th></tr>',
    ...rows,
    '</table>',
    worst
      ? `<p class="small">Plating: largest σ<sub>vm</sub> ${fmt(worst.vm, 4)} MPa in the ${fmt(worst.x1 - worst.x0, 4)} × ${fmt(worst.y1 - worst.y0, 4)} mm bay at x = ${fmt(worst.x0, 4)} to ${fmt(worst.x1, 4)}, y = ${fmt(worst.y0, 4)} to ${fmt(worst.y1, 4)} mm (σ₁ = ${fmt(worst.s1, 4)}, σ₂ = ${fmt(worst.s2, 4)} MPa; local plate ${fmt(worst.local, 3)} MPa).</p>`
      : '',
  ].join('\n');
}

export function reportBody(r: CalcResult, generatedAt: Date): string {
  const inp = r.inputs;
  const inputHash = hashString(JSON.stringify(inp));
  const statusClass =
    r.status === 'PASS' ? (r.outsideValidatedRange ? 'warn' : 'pass') : r.status === 'FAIL' ? 'fail' : 'invalid';
  const h: string[] = [];
  h.push(`<header class="rpt-head">
<h1>${escapeHtml(inp.title || 'Untitled')}</h1>
<p class="disclaimer">PRELIMINARY DESIGN TOOL — concept-design exploration only. Not a substitute for finite-element analysis or design substantiation. No compliance with any design standard is claimed.</p>
<table class="meta"><tr><td>Tool / engine version</td><td>${escapeHtml(r.engineVersion)}</td><td>Generated</td><td>${escapeHtml(generatedAt.toISOString())}</td></tr>
<tr><td>Structure type</td><td>${structureText(r)}</td><td>Input hash</td><td><code>${inputHash}</code></td></tr>
<tr><td>Prepared by</td><td class="blank"></td><td>Checked by</td><td class="blank"></td></tr></table>
<div class="banner ${statusClass}">${escapeHtml(r.verdict)}</div>
</header>`);

  if (r.status === 'INPUT ERROR') {
    h.push('<h2>Input errors</h2><ul>');
    for (const e of r.inputErrors) h.push(`<li><code>${escapeHtml(e.field)}</code>: ${escapeHtml(e.message)}</li>`);
    h.push('</ul>');
    return h.join('\n');
  }

  // 1 Summary
  h.push('<h2>1 Summary</h2>');
  if (r.governing)
    h.push(
      `<p>Governing check: <b>${escapeHtml(r.governing.title)}</b> on <b>${escapeHtml(r.governing.target)}</b>, utilisation <b>${fmt(r.governing.U, 3)}</b>.</p>`,
    );
  if (r.status === 'CALCULATION INVALID')
    h.push('<p class="invalid-text">One or more audit checks failed (section 7). No PASS/FAIL verdict is given.</p>');
  h.push(
    `<p>Mass: plate ${fmt(r.mass.plate_kg, 3)} kg; stiffeners ${fmt(r.mass.stiffeners_kg, 3)} kg${r.mass.transverses_kg > 0 ? `; transverse stiffeners ${fmt(r.mass.transverses_kg, 3)} kg` : ""}${r.mass.girders_kg > 0 ? `; girders ${fmt(r.mass.girders_kg, 3)} kg` : ""}${r.mass.vgirders_kg > 0 ? `; vertical girders ${fmt(r.mass.vgirders_kg, 3)} kg` : ""}; total ${fmt(r.mass.total_kg, 3)} kg (${fmt(r.mass.perArea_kg_m2, 3)} kg/m²).</p>`,
  );

  // 2 Method
  h.push(methodSection(r, 2));

  // 3 Inputs
  h.push('<h2>3 Inputs (all USER values; no defaults in Stage 1)</h2><table class="grid">');
  const st = inp.stiffeners;
  const sec = st.section;
  const secTxt =
    sec.type === 'T'
      ? `T: web ${sec.hw_mm} × ${sec.tw_mm} mm, flange ${sec.bf_mm} × ${sec.tf_mm} mm`
      : `Flat bar ${sec.h_mm} × ${sec.t_mm} mm`;
  const bd = inp.boundary;
  const rows: [string, string][] = [
    bd.shape === 'rectangle'
      ? ['Panel width × stiffener span', `${bd.width_mm} × ${bd.span_mm} mm`]
      : ['Circular boundary', `radius R = ${bd.radius_mm} mm (origin at the centre); ${bd.stiffenerOnCentreline ? 'a stiffener on the centre line' : 'centre line midway between two stiffeners'}`],
    ['Plate thickness; panel edge condition', `${inp.plate.t_mm} mm; ${inp.plate.edgeCondition === 'clamped' ? 'clamped (P-10)' : 'simply supported'}`],
    ['Material', `E = ${inp.material.E_MPa} MPa, ν = ${inp.material.nu}, ρ = ${inp.material.rho_kg_m3} kg/m³, σy = ${inp.material.sigmaY_MPa} MPa`],
    ['Pressure', `${inp.pressure.value} ${inp.pressure.unit}, acting on the ${inp.pressure.side === 'plate' ? 'plated' : 'stiffener'} side`],
    ['Stiffeners', `spacing ${st.spacing_mm} mm, ${st.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends, ${secTxt}`],
    ['Effective breadth method', { full: 'Full tributary breadth (EQ-10)', user: `User value ${st.effectiveBreadth.user_mm} mm (EQ-11)`, faulkner: 'Faulkner (1973) Eq. (1), capped at b (EQ-12)' }[st.effectiveBreadth.method]],
  ];
  for (const [k, v] of rows) h.push(`<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`);
  for (const ld of inp.memberLoads) {
    const d =
      ld.kind === 'point'
        ? `Point ${ld.P_N} N at x = ${ld.x_mm} mm × factor ${ld.factor}`
        : `Patch ${ld.w_N_per_mm} N/mm from ${ld.x1_mm} to ${ld.x2_mm} mm × factor ${ld.factor}`;
    h.push(`<tr><th>Equipment on stiffener ${ld.stiffener}${ld.label ? ` (${escapeHtml(ld.label)})` : ''}</th><td>${escapeHtml(d)}</td></tr>`);
  }
  if (inp.girders) {
    const g = inp.girders;
    const gs = g.section;
    const gsTxt = gs.type === 'T' ? `T: web ${gs.hw_mm} × ${gs.tw_mm} mm, flange ${gs.bf_mm} × ${gs.tf_mm} mm` : `Flat bar ${gs.h_mm} × ${gs.t_mm} mm`;
    h.push(
      `<tr><th>Girders (level 2)</th><td>${escapeHtml(`at y = ${g.positions_mm.join(', ')} mm ${bd.shape === 'rectangle' ? `from the bottom boundary; span ${bd.width_mm} mm` : 'from the centre; spans = chords (section 5)'}, ${g.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends; ${gsTxt}; stiffeners ${g.stiffenerConnection} at the girders; effective breadth ${g.effectiveBreadth.method}`)}</td></tr>`,
    );
  }
  if (inp.transverses) {
    const t = inp.transverses;
    const ts = t.section;
    const tsTxt = ts.type === 'T' ? `T: web ${ts.hw_mm} × ${ts.tw_mm} mm, flange ${ts.bf_mm} × ${ts.tf_mm} mm` : `Flat bar ${ts.h_mm} × ${ts.t_mm} mm`;
    h.push(
      `<tr><th>Transverse stiffeners</th><td>${escapeHtml(`spacing ≤ ${t.spacing_mm} mm (each bay between girders/boundary divided equally); ${t.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends; ${tsTxt}; ${t.connection === 'intercostal' ? 'intercostal (hinged at each stiffener)' : 'continuous over the stiffeners'}; effective breadth ${t.effectiveBreadth.method}`)}</td></tr>`,
    );
  }
  const spansTo = r.layout ? (r.layout.pressureDir === 'h' ? 'transverses' : 'stiffeners') : inp.plateSpansTo;
  h.push(
    `<tr><th>Plating spans to (P-05)</th><td>${spansTo === 'transverses' ? 'transverse stiffeners (and the parallel girders, P-21)' : 'stiffeners'}${inp.plateSpansTo === 'auto' ? ' — chosen automatically as the closer-spaced family (P-23)' : ''}</td></tr>`,
  );
  if (inp.vgirders) {
    const v = inp.vgirders;
    const vs = v.section;
    const vsTxt = vs.type === 'T' ? `T: web ${vs.hw_mm} × ${vs.tw_mm} mm, flange ${vs.bf_mm} × ${vs.tf_mm} mm` : `Flat bar ${vs.h_mm} × ${vs.t_mm} mm`;
    h.push(
      `<tr><th>${escapeHtml(familyWords(planeOf(inp.structureType)).vgirder.one)}s (Stage 4)</th><td>${escapeHtml(`at x = ${v.positions_mm.join(', ')} mm ${bd.shape === 'rectangle' ? 'from the left boundary' : 'from the centre'}, ${v.endCondition === 'SS' ? 'simply supported' : 'fixed'} ends; ${vsTxt}; continuous through the horizontal girders; effective breadth ${v.effectiveBreadth.method}`)}</td></tr>`,
    );
  }
  if (inp.girders || inp.transverses || inp.vgirders)
    h.push(
      `<tr><th>Method A load path (P-24)</th><td>${inp.loadPathOrder === 'stiffness' ? 'by stiffness: each family supported by the stiffer crossing families (EQ-27)' : 'declared by member type: transverses → stiffeners → girders'}</td></tr>`,
    );
  for (const ld of inp.girderLoads ?? []) {
    const d = ld.kind === 'point' ? `Point ${ld.P_N} N at x = ${ld.x_mm} mm × factor ${ld.factor}` : `Patch ${ld.w_N_per_mm} N/mm from ${ld.x1_mm} to ${ld.x2_mm} mm × factor ${ld.factor}`;
    h.push(`<tr><th>Equipment on girder ${ld.girder}${ld.label ? ` (${escapeHtml(ld.label)})` : ''}</th><td>${escapeHtml(d)}</td></tr>`);
  }
  for (const ld of inp.plateLoads ?? [])
    h.push(
      `<tr><th>Equipment footprint on plating${ld.label ? ` (${escapeHtml(ld.label)})` : ''}</th><td>${escapeHtml(`${ld.P_N} N × factor ${ld.factor} over x ${ld.x1_mm}–${ld.x2_mm} mm, y ${ld.y1_mm}–${ld.y2_mm} mm`)}</td></tr>`,
    );
  // Quick design record (EQ-Q1/Q2): only for families whose current section is the generated one.
  const qd = inp.quickDesign;
  if (qd)
    for (const [fam, ap] of Object.entries(qd.applied)) {
      if (!ap) continue;
      const cur = fam === 'stiffener' ? inp.stiffeners.section : fam === 'girder' ? inp.girders?.section : fam === 'transverse' ? inp.transverses?.section : inp.vgirders?.section;
      if (!cur || JSON.stringify(cur) !== JSON.stringify(ap.section)) continue;
      const r = qd.ratios[fam as keyof typeof qd.ratios];
      const ratioTxt = r ? (r.type === 'T' ? `t_w/h_w = ${r.tw}, b_f/h_w = ${r.bf}, t_f/h_w = ${r.tf}` : `t/h = ${r.t}`) : 'ratios since changed';
      const raw = Object.entries(ap.raw).map(([k, v]) => `${k.replace('_mm', '')} ${fmt(v, 4)}`).join(', ');
      h.push(
        `<tr><th>Quick design (EQ-Q1/Q2, user-defined): ${escapeHtml(familyWords(planeOf(inp.structureType))[fam as keyof ReturnType<typeof familyWords>].many)}</th><td>${escapeHtml(`h_w = ${ap.hw_mm} mm; ${ratioTxt}; raw: ${raw} mm; rounded up to stock thicknesses [${qd.stock_mm.join(', ')}] mm and ${qd.increment_mm} mm increments, then minimums (t ${qd.min.t_mm}, h_w ${qd.min.hw_mm}, b_f ${qd.min.bf_mm} mm) → the section above. The engine treats it as an ordinary section.`)}</td></tr>`,
      );
    }
  const c = inp.criteria;
  h.push(
    `<tr><th>Acceptance criteria <span class="cat cat-USR">USER-DEFINED</span></th><td>σ_allow = ${c.fBending}·σy (members), ${c.fPlate}·σy (plate); τ_allow = ${c.fShear}·σy/√3; member δ ≤ L/${c.memberDeflectionRatio}${c.plateDeflectionRatio !== null ? `; plate δ ≤ b/${c.plateDeflectionRatio}` : '; plate deflection not checked'}</td></tr>`,
  );
  h.push('</table>');

  // 3 Assumptions
  h.push('<h2>4 Active assumptions and idealisations</h2><table class="grid">');
  const extra: [string, string][] = [];
  const byStiff = inp.loadPathOrder === 'stiffness';
  if (inp.transverses)
    extra.push(
      spansTo === 'transverses'
        ? ['P-21', 'The plating spans to the transverse stiffeners. Girders are parallel to them and are plate supports too, so each girder takes the pressure on its own strip. Method A load path: plating → transverses → stiffeners → girders → boundary.']
        : [
            'P-22',
            byStiff
              ? 'The plating spans to the stiffeners. The transverse stiffeners carry no pressure directly; they carry the stiffeners where they are stiffer (Method A, P-24) and share load in the coupled model (Method B).'
              : 'The plating spans to the stiffeners. The transverse stiffeners carry no pressure directly; they share load only through the coupled model (Method B). Method A ignores them.',
          ],
    );
  if (inp.transverses && inp.plateSpansTo === 'auto') extra.push(['P-23', 'Plating spans to the closer-spaced family (the short side of the plate bay); a tie goes to the stiffeners.']);
  if (r.methods)
    extra.push(['P-27', 'Method C (comparison only): each member simply supported between its supports (crossings with members of a higher Method A level), loaded by its own strip plus the reactions of the members it supports spread over its span. No continuity, rigid supports.']);
  if (inp.girders && inp.vgirders)
    extra.push(['P-26', 'Horizontal and vertical girders cross at the same level: Method A solves them together as one grid on the boundary, with the loads received from the level below; lower levels sit on rigid supports. Crossings between girders are continuous.']);
  if (inp.structureType === 'deck' && inp.transverses)
    extra.push(['D-F', 'Deck topology: longitudinals and transverse stiffeners are connected at every crossing (continuous through each other unless intercostal is chosen).']);
  if ((inp.girders || inp.transverses || inp.vgirders) && byStiff)
    extra.push(['P-24', 'Method A order by stiffness: where families cross, the softer (lower k = c·EI/L³ of its longest member) is supported by the stiffer, each level on rigid supports. Hinged or intercostal connections can fix part of the order. Method B does not use this order.']);
  for (const [id, t] of [...ASSUMPTIONS_STAGE1, ...(bd.shape === 'circle' ? ASSUMPTIONS_CIRCLE : []), ...extra]) h.push(`<tr><th>${id}</th><td>${escapeHtml(t)}</td></tr>`);
  h.push('</table><p class="small">Evidence categories: ' + Object.entries(CATEGORY_LABEL).map(([k, v]) => `<span class="cat cat-${k}">${k}</span> ${escapeHtml(v)}`).join(' · ') + '</p>');

  // 5 Calculations
  h.push('<h2>5 Calculations</h2>');
  const lay = r.layout;
  if (lay && (lay.shape === 'circle' || lay.transverses.length || lay.pressureDir === 'h')) {
    const circ = lay.shape === 'circle';
    h.push(
      `<h3>Member geometry (${circ ? 'circular boundary, origin at the centre' : 'rectangular boundary, origin at the bottom-left corner'})</h3><p class="small">${circ ? 'Chord c = 2√(R² − d²) (EQ-30); strip area A by EQ-31; line load w = p·A/c (EQ-33). ' : ''}Strips are given only for the members the plating spans to (${lay.pressureDir === 'v' ? 'the stiffeners' : 'the transverse stiffeners and girders'}). Positions along a member are measured from its end A (lower end of a vertical member, left end of a horizontal one).</p>`,
    );
    h.push(`<table class="grid"><tr><th>Member</th><th>Offset (mm)</th><th>${circ ? 'Chord c' : 'Span'} (mm)</th><th>Attached b (mm)</th><th>Strip (mm)</th><th>A (mm²)</th><th>b̄ = A/c (mm)</th><th>w (N/mm)</th><th>Crossed by</th></tr>`);
    for (const m of lay.members) {
      const s = m.strip;
      h.push(
        `<tr><td>${escapeHtml(m.name)}</td><td>${m.dir === 'v' ? 'x' : 'y'} = ${fmt(m.pos)}</td><td>${fmt(m.span, 5)}</td><td>${fmt(m.b)}</td><td>${s ? `${fmt(s.lo)} to ${fmt(s.hi)}` : '—'}</td><td>${s ? fmt(s.area, 5) : '—'}</td><td>${s ? fmt(s.bEq) : '—'}</td><td>${s ? fmt(r.p_MPa * s.bEq) : '—'}</td><td>${m.crossings.length}</td></tr>`,
      );
    }
    h.push(`<tr><td colspan="5">${circ ? 'Outer segments (to the hull)' : 'Edge strips (to the boundary)'}</td><td>${fmt(lay.edge.areaLo, 5)} + ${fmt(lay.edge.areaHi, 5)}</td><td colspan="3"></td></tr>`);
    h.push(`<tr><td colspan="5">Total (= ${circ ? 'πR²' : 'panel area'})</td><td>${fmt(lay.area, 6)}</td><td colspan="3"></td></tr></table>`);
  }
  r.groups.forEach((g, gi) => {
    h.push(`<h3>5.${gi + 1} ${escapeHtml(g.title)}</h3>`);
    g.steps.forEach((s, si) => h.push(stepHtml(s, `5.${gi + 1}.${si + 1}`)));
  });

  // 6 Checks
  h.push('<h2>6 Checks</h2>');
  if (r.status === 'CALCULATION INVALID') h.push('<p class="invalid-text">Not evaluated as PASS/FAIL: the calculation is invalid.</p>');
  h.push('<table class="grid"><tr><th>Element</th><th>Check</th><th>Demand</th><th>Capacity</th><th>U</th><th>Ref.</th></tr>');
  for (const ck of r.checks) {
    const gov = r.governing && ck === r.governing ? ' class="gov"' : '';
    h.push(
      `<tr${gov}><td>${escapeHtml(ck.target)}</td><td>${escapeHtml(ck.title)}</td><td>${fmt(ck.demand)} ${unitHtml(ck.unit)}</td><td>${fmt(ck.capacity)} ${unitHtml(ck.unit)}</td><td>${fmt(ck.U, 3)}</td><td>${escapeHtml(ck.ref)}</td></tr>`,
    );
  }
  h.push('</table>');
  if (r.sensitivity?.governing)
    h.push(
      `<p><b>Sensitivity (effective breadth):</b> ${escapeHtml(r.sensitivity.title)} — governing member check becomes ${escapeHtml(r.sensitivity.governing.title)} on ${escapeHtml(r.sensitivity.governing.target)}, U = ${fmt(r.sensitivity.governing.U, 3)}.</p>`,
    );

  // 5b Load path and method comparison
  h.push('<h3>Load path ledger</h3><table class="grid"><tr><th>Stage</th><th>Load (kN)</th><th>What it means</th></tr>');
  for (const l of r.ledger)
    h.push(`<tr><td>${escapeHtml(l.label)}</td><td>${fmt(l.value_N / 1000, 5)}</td><td class="small">${r.layout ? escapeHtml(ledgerMeaning(l, r.layout.names)) : ''}</td></tr>`);
  h.push('</table>');
  if (r.comparison) {
    h.push(
      '<h3>Method A (series, rigid supports) vs Method B (coupled; verdict basis)</h3><p class="small">Method A is the hand-checkable series model; Method B removes the rigid-support assumption (P-07). Differences show how much the idealisation matters; neither is a validation of the other.</p>',
    );
    const cmp = r.comparison;
    h.push(
      `<p>Method A order (${cmp.orderBasis === 'stiffness' ? 'by stiffness, P-24' : 'declared by member type'}): ${escapeHtml(methodAOrder(cmp.groups, familyWords(planeOf(inp.structureType))))} → boundary.</p>`,
    );
    h.push('<table class="grid"><tr><th>Family (stiffness rank)</th><th>Representative member</th><th>L (mm)</th><th>b_e (mm)</th><th>I (mm⁴)</th><th>Ends</th><th>k = c·EI/L³ (N/mm)</th></tr>');
    cmp.ranking.forEach((k, i) =>
      h.push(`<tr><td>${i + 1}. ${escapeHtml(k.family)}</td><td>${escapeHtml(k.member)}</td><td>${fmt(k.L_mm)}</td><td>${fmt(k.be_mm)}</td><td>${fmt(k.I_mm4)}</td><td>${k.end} (c = ${k.c})</td><td>${fmt(k.k_N_per_mm)}</td></tr>`),
    );
    h.push('</table><p class="small">Rank 1 is the softest. EQ-27: b_e from the uniform-load C_L, longest member of each family.</p>');
    if (cmp.eta) {
      const e = cmp.eta;
      const nm = familyWords(planeOf(inp.structureType));
      h.push(
        '<h3>Rankine–Grashof estimate η = K/ΣK (EQ-20) — comparison only</h3><p class="small">Quick hand estimate of how the two crossing families share the pressure, shown beside the coupled grid (Method B). It is not the acceptance basis and is not conservative: relative to a torsion-free, point-connected grid with all pressure on one family it underestimates the central-member moment by about 20–27% (04 R4).</p>',
      );
      h.push('<table class="grid"><tr><th>Family</th><th>L (mm)</th><th>s (mm)</th><th>I (mm⁴)</th><th>C</th><th>K = EI/(C s L⁴) (MPa/mm)</th><th>η (estimate)</th><th>Share to the boundary, Method B</th><th>Difference</th></tr>');
      e.families.forEach((f, i) =>
        h.push(
          `<tr><td>${escapeHtml(nm[f].many)}</td><td>${fmt(e.L[i]!)}</td><td>${fmt(e.s[i]!)}</td><td>${fmt(e.I[i]!)}</td><td>${e.result.C[i] === 5 / 384 ? '5/384' : '1/384'}</td><td>${fmt(e.result.K[i]!)}</td><td>${fmt(e.result.eta[i]!, 4)}</td><td>${fmt(e.shareB[i]!, 4)}</td><td>${fmt(e.result.eta[i]! - e.shareB[i]!, 3)}</td></tr>`,
        ),
      );
      h.push(`</table><p class="small">Common deflection by the estimate δ = p/ΣK = ${fmt(e.result.delta, 4)} mm. Σ η = 1 (AUD-07).${e.result.mixedEnds ? ' Different end conditions: the split is heuristic (EQ-W7).' : ''}</p>`);
    }
    h.push('<table class="grid"><tr><th>Girder</th><th>Load from stiffeners, A (kN)</th><th>B (kN)</th><th>B / A</th></tr>');
    for (const g of r.comparison.girderLoads)
      h.push(`<tr><td>${escapeHtml(g.girder)}</td><td>${fmt(g.A / 1000, 4)}</td><td>${fmt(g.B / 1000, 4)}</td><td>${g.A !== 0 ? fmt(g.B / g.A, 3) : '—'}</td></tr>`);
    h.push('</table><table class="grid"><tr><th>Member</th><th>Max U, A</th><th>Governing check, A</th><th>Max U, B</th><th>Governing check, B</th></tr>');
    for (const row of r.comparison.rows)
      h.push(`<tr><td>${escapeHtml(row.member)}</td><td>${fmt(row.UA, 3)}</td><td>${escapeHtml(row.checkA)}</td><td>${fmt(row.UB, 3)}</td><td>${escapeHtml(row.checkB)}</td></tr>`);
    h.push(`</table><p class="small">Largest girder deflection at a stiffener ÷ that stiffener's own span deflection: ${fmt(r.comparison.supportFlexibility, 3)} (EQ-W4).</p>`);
  }
  if (r.methods) {
    h.push(
      '<h3>Methods C, A and B</h3><p class="small">C, tributary-area hand check (P-27, EQ-28): each member alone, simply supported between its supports, loaded by the area it supports — no continuity, rigid supports. A: continuous members on rigid supports, level by level (P-07). B: all members coupled in one grid, the verdict. On a one-family panel the three coincide; differences show the effect of continuity and support flexibility. C is not a design method.</p>',
    );
    h.push('<table class="grid"><tr><th>Member</th><th>Max U, C</th><th>Max U, A</th><th>Max U, B (verdict)</th><th>C spans (mm)</th><th>C governing check</th></tr>');
    for (const row of r.methods.rows)
      h.push(`<tr><td>${escapeHtml(row.member)}</td><td>${fmt(row.UC, 3)}</td><td>${fmt(row.UA, 3)}</td><td>${fmt(row.UB, 3)}</td><td>${row.spansC.map((x) => fmt(x, 4)).join(' + ')}</td><td>${escapeHtml(row.checkC)}</td></tr>`);
    h.push(`</table><p class="small">Method C closure: Σ boundary reactions ${fmt(r.methods.cToBoundary_N / 1000, 5)} kN + outboard strips ${fmt(r.methods.edge_N / 1000, 5)} kN = applied ${fmt(r.methods.applied_N / 1000, 5)} kN (AUD-10).</p>`);
  }
  if (r.members.length > 1) {
    h.push('<h3>All members</h3><table class="grid"><tr><th>Member</th><th>b_e (mm)</th><th>I (mm⁴)</th><th>M<sub>max</sub> / M<sub>min</sub> (kN·m)</th><th>|V|<sub>max</sub> (kN)</th><th>Deflection (mm)</th><th>Basis</th></tr>');
    for (const m of r.members)
      h.push(
        `<tr><td>${escapeHtml(m.name)}</td><td>${fmt(m.section.be_mm)}</td><td>${fmt(m.section.I)}</td><td>${fmt(m.sol.Mmax.value / 1e6, 3)} / ${fmt(m.sol.Mmin.value / 1e6, 3)}</td><td>${fmt(Math.abs(m.sol.Vabs.value) / 1000, 3)}</td><td>${fmt(m.deflection.value, 3)}</td><td>${escapeHtml(m.deflection.basis)}</td></tr>`,
      );
    h.push('</table>');
  }
  h.push(stressSummary(r));

  // 6 Audits
  h.push('<h2>7 Audit checks (run on every calculation)</h2><table class="grid"><tr><th>ID</th><th>Audit</th><th>Residual</th><th>Tolerance</th><th>Result</th></tr>');
  for (const a of r.audits)
    h.push(
      `<tr${a.pass ? '' : ' class="fail-row"'}><td>${a.id}</td><td>${escapeHtml(a.title)}</td><td>${a.residual.toExponential(2)}</td><td>${a.tolerance.toExponential(0)}</td><td>${a.pass ? '✔ pass' : '✘ FAIL'}</td></tr>`,
    );
  h.push('</table>');

  // 7 Warnings
  h.push('<h2>8 Warnings</h2>');
  if (r.warnings.length === 0) h.push('<p>None.</p>');
  else {
    h.push('<table class="grid"><tr><th>ID</th><th>Kind</th><th>Element</th><th>Message</th></tr>');
    for (const w of r.warnings)
      h.push(
        `<tr><td>${w.id}</td><td>${w.kind === 'applicability' ? 'Applicability (qualifies verdict)' : 'Informational'}</td><td>${escapeHtml(w.target)}</td><td>${escapeHtml(w.message)}</td></tr>`,
      );
    h.push('</table>');
  }

  // 8 Register extract
  const used = new Set<string>();
  for (const g of r.groups) for (const s of g.steps) if (s.ref) s.ref.split(/[/,]/).forEach((x) => used.add(x.startsWith('EQ') ? x : `EQ-${x}`));
  for (const ck of r.checks) ck.ref.split('/').forEach((x) => used.add(x.startsWith('EQ') ? x : `EQ-${x}`));
  if (r.comparison?.orderBasis === 'stiffness') used.add('EQ-27');
  if (r.comparison?.eta) used.add('EQ-20');
  if (r.methods) used.add('EQ-28');
  h.push('<h2>9 Equation register extract</h2><table class="grid">');
  for (const id of [...used].sort()) if (EQ_REGISTER[id]) h.push(`<tr><th>${id}</th><td>${escapeHtml(EQ_REGISTER[id]!)}</td></tr>`);
  h.push('</table><p class="small">Full register: docs/proposal/02_calculation_basis.md.</p>');

  // Appendix
  h.push(`<h2>Appendix A: input file</h2><pre class="json">${escapeHtml(JSON.stringify(inp, null, 2))}</pre>`);
  return h.join('\n');
}

export const REPORT_CSS = `
.report{font-family:"Segoe UI",system-ui,sans-serif;color:#111;max-width:60rem;margin:0 auto;padding:1rem;line-height:1.45;background:#fff}
.report h1{font-size:1.5rem;margin:.2rem 0}.report h2{font-size:1.15rem;border-bottom:1px solid #999;margin-top:1.6rem}
.report h3{font-size:1rem;margin-top:1.2rem}.report table{border-collapse:collapse;width:100%;margin:.4rem 0}
.report .grid th,.report .grid td,.report .meta td{border:1px solid #bbb;padding:.25rem .4rem;text-align:left;vertical-align:top;font-size:.88rem}
.report .grid th{background:#f2f2f2;width:auto}.report .meta td.blank{min-width:10rem}
.report .disclaimer{font-size:.85rem;border:1px solid #999;padding:.4rem;background:#fafafa}
.report .banner{font-size:1.3rem;font-weight:700;padding:.5rem .8rem;margin:.6rem 0;border:2px solid}
.report .banner.pass{border-color:#1a7f37;color:#1a7f37}.report .banner.fail{border-color:#b42318;color:#b42318}
.report .banner.warn{border-color:#9a6700;color:#9a6700}.report .banner.invalid{border-color:#555;color:#fff;background:#555}
.report .step{border-left:3px solid #ccc;padding:.2rem .6rem;margin:.6rem 0;break-inside:avoid}
.report .step-h{font-size:.92rem}.report .src,.report .note,.report .small{font-size:.8rem;color:#444}
.report .eq{margin:.15rem 0 .15rem 1rem;font-size:1.05rem}.report .res{margin-left:1rem}
.report .cat{display:inline-block;font-size:.7rem;font-weight:700;border:1px solid;border-radius:3px;padding:0 .3rem;margin-left:.3rem}
.report .cat-REF{color:#1f4e9e}.report .cat-DER{color:#5b3e96}.report .cat-IDL{color:#9a6700}.report .cat-USR{color:#0b6b5e}.report .cat-NUM{color:#555}
.report .ref{font-size:.8rem;color:#444}.report tr.gov td{font-weight:700;background:#fff4d6}.report tr.fail-row td{background:#fde2e1}
.report .invalid-text{color:#b42318;font-weight:600}.report pre.json{font-size:.75rem;background:#f6f6f6;padding:.5rem;overflow:auto;white-space:pre-wrap}
`;

export function reportDocument(r: CalcResult, generatedAt = new Date()): string {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>Calculation report – ${escapeHtml(r.inputs.title || 'Grillage Tool')}</title><style>${REPORT_CSS}@media print{.report{max-width:none;padding:0}}</style></head>
<body><main class="report">${reportBody(r, generatedAt)}</main></body></html>`;
}
