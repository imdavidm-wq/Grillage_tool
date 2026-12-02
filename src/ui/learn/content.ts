// Learning mode content (feedback round 1): short explanations in the voice of a chief engineer
// talking a junior through the tool. Each entry: what it is, the physics, and where to read more.
// Citations: only locations already checked in docs/proposal/02_calculation_basis.md are given with
// page numbers; anything else is marked TO CONFIRM (standing rule 2). Paraphrase only.

export interface LearnEntry {
  title: string;
  /** One line: what this is. */
  what: string;
  /** The physics / engineering meaning, a few sentences. */
  physics: string;
  /** Further reading (reference register IDs; page = printed page unless stated). */
  read?: string;
}

const ROARK_BEAM = 'Roark 7th ed. Table 8.1 (beams), printed pp. 189–193 [R-ROARK]';
const ROARK_PLATE = 'Roark 7th ed. Table 11.4 cases 1a/8a (rectangular plates), printed pp. 502, 508 [R-ROARK]';
const FAULK = 'Faulkner 1973, effective plating review, Eq. (1) and Fig. 2, PDF pp. 11–14 [R-FAULK73]';
const UDOEYO = 'Udoeyo 2020, Structural Analysis, Ch. 10 (force method, printed p. 284) and §11.3 (slope-deflection, printed p. 320) [R-UDOEYO]';
const CLARK = 'Clarkson 1965, The Elastic Analysis of Flat Grillages [R-CLARK65] — not held, TO CONFIRM';
const HP = 'Hughes & Paik 2010, Ship Structural Analysis and Design [R-HP] — not held, chapter TO CONFIRM';

export const LEARN: Record<string, LearnEntry> = {
  // ---- Rail and tabs ----------------------------------------------------------------------
  'rail.geometry': {
    title: 'Geometry & material',
    what: 'The structure: boundary, plate, the member families and their sections, the steel, and how the load path is ordered.',
    physics:
      'A stiffened panel is plating that spans between closely spaced stiffeners, which in turn span between heavier members or the boundary. Most of the answer is decided here: spans, spacings and section depths drive stress roughly with L²/Z and deflection with L⁴/I, so check these before anything else.',
    read: HP,
  },
  'rail.loads': {
    title: 'Loads',
    what: 'The uniform design pressure and any equipment loads.',
    physics:
      'Pressure is shared out by tributary strips: each member collects the plating half-way to its neighbours. Equipment loads are put where you say, multiplied once by your amplification factor. The tool is linear, so doubling every load doubles every stress and deflection.',
  },
  'rail.criteria': {
    title: 'Acceptance criteria',
    what: 'Your allowable stresses and deflection limits, as fractions of yield and L/n.',
    physics:
      'These are placeholders you choose; the tool does not take them from any rule book. Utilisation U = demand / allowable, and U > 1 is a FAIL. Agree the factors with whoever owns the design basis before you trust a PASS.',
  },
  'tab.plan': {
    title: 'Plan',
    what: 'Plan view of the panel: every member, labelled by family, drawn with a line width that grows with its stiffness.',
    physics:
      'Thick lines are the members with the largest second moment of area I. Where a thin line crosses a thick one, the thick one is usually holding the thin one up. Colours show utilisation when the box is ticked.',
  },
  'tab.post': {
    title: 'Post-processing',
    what: 'Plots of the solved results: deflection (contour or 3D), bending moment and shear force along the members, member bending stress, and von Mises stress in members and plating. Click a plot to pin values in a table.',
    physics:
      'This is a beam-grid model drawn like an FE post-processor, not a finite-element analysis. Moments, shears and member bending stresses are the solved beam values used by the checks. The deflection between members and the plating stresses are idealisations for display, and von Mises stress is not checked against anything. On the deflection plot, look for a supporting member sagging with the members it supports — that is load being shared rather than carried by rigid supports.',
    read: 'engine/field.ts (EQ-N5) and engine/stress.ts; report section 2',
  },
  'tab.loadpath': {
    title: 'Load path',
    what: 'Where the applied load goes: into which members, across which crossings, and out to the boundary.',
    physics:
      'Equilibrium means everything that goes in must come out at the supports. Follow the bands: plating loads the closely spaced members, they push on the stiffer members they cross, and those carry it to the boundary. A wide band into a member you thought was secondary is a sign it is working harder than you assumed.',
    read: UDOEYO,
  },
  'tab.section': {
    title: 'Cross-section & effective breadth',
    what: 'The member with the strip of plating that works with it, drawn to scale against its neighbours.',
    physics:
      'The plating acts as the member’s flange, but not all of it: shear lag means the plate far from the web carries less stress, so we use an effective breadth b_e. It can never be more than the plating that belongs to the member (half-way to each neighbour), otherwise the same plating is counted twice.',
    read: FAULK,
  },
  'tab.member': {
    title: 'Member diagrams',
    what: 'Shear force, bending moment and deflection along the selected member.',
    physics:
      'Shear peaks at the supports and sets the web; moment peaks between supports (and at fixed ends) and sets the flange and plate stresses. Where a member crosses a flexible supporter, the moment there is smaller than over a rigid support, because the support moves.',
    read: ROARK_BEAM,
  },
  'tab.report': {
    title: 'Calculation report',
    what: 'Every input, assumption, equation, check, audit and warning, in order, for checking by hand.',
    physics: 'Treat it as the deliverable: a reviewer should be able to follow each number from the inputs. Export it to Word to mark it up.',
  },
  'tab.explore': {
    title: 'Explore',
    what: 'Quick sizing from proportions, a search for the shallowest passing web, a sensitivity chart and a comparison with a saved baseline.',
    physics: 'Use it to learn which inputs matter before you refine anything. Every number here is an ordinary calculation; the tab only proposes inputs.',
  },
  'explore.quick': {
    title: 'Quick design from ratios',
    what: 'Builds a section from one depth and your proportions, rounded to your stock thicknesses and increments.',
    physics:
      'Fabricated T-bars tend to keep similar proportions (web and flange thickness, flange width as fractions of depth), so one number — the depth — sizes the whole section. The ratios are your rules of thumb, not the tool’s; local buckling of slender webs and flanges is not checked here, so keep the proportions within what your rules allow.',
  },
  'explore.find': {
    title: 'Find h_w',
    what: 'Steps the depth up until the whole design passes, then checks a few deeper sections still pass.',
    physics:
      'Bending capacity grows roughly with depth², stiffness with depth³, so the first passing depth is usually the lightest for these proportions. Usually — rounding to stock can make a deeper section thinner-walled, and another member can govern, so the tool checks monotonicity instead of assuming it.',
  },
  'explore.sens': {
    title: 'Sensitivity bars',
    what: 'How the governing utilisation moves when one input changes by ±10 %.',
    physics:
      'Long bars are the inputs your answer depends on most: usually span (moment ∝ L²) and then spacing. If a +10 % span pushes U over 1, the design has little margin against a modest change in arrangement.',
  },
  'explore.baseline': {
    title: 'Baseline',
    what: 'A saved copy of a design to compare the current one against: verdict, utilisation, mass and deflection.',
    physics: 'Set a baseline, change one thing, and read the difference. It is saved in the project file so the comparison survives closing the tool.',
  },
  'tab.search': {
    title: 'Design search',
    what: 'Finds the lightest passing design within grids of plate thickness, spacing and web depths that you set.',
    physics: 'Every candidate is a full ordinary calculation; the search only chooses which to try. “Best” means best within your grid and your ratios — widen the grid if the answer sits on its edge.',
  },
  'search.setup': {
    title: 'Setting up the search',
    what: 'Lists of plate thicknesses and spacings, and a depth range for each family you want to vary.',
    physics:
      'Keep grids practical: the plate thicknesses you can buy, spacings that suit the frame, and depths in fabrication steps. The search is an enumeration, not an iterative optimiser, so it cannot get stuck in a local minimum. The stiffener depth is scanned upwards and stops at the first passing depth, because mass only rises with depth — that early stop cannot miss a lighter design, even if strength is not monotone. A penalty per member stops the search favouring many light members that are expensive to build.',
    read: 'Hughes 1983, Ship Structural Design (degenerate minimum-weight designs) [R-HUGHES] — not held, location TO CONFIRM',
  },
  'search.proof': {
    title: 'Why the early stop cannot miss a lighter design',
    what: 'The search checks every combination you give it, except that each stiffener-depth scan stops at its first passing depth.',
    physics:
      'Your ratios round every dimension up, so a deeper stiffener is never lighter; with everything else fixed, the mass only rises up the scan. Whatever happens to strength further up — fail, pass again, several local minima — any later passing depth is at least as heavy. So the first passing depth is the lightest on its scan, and the best over all scans is the best in the grid. This is a derived argument, not taken from a reference. “Verify by full enumeration” re-runs the grid without the stop and confirms the same answer.',
    read: 'docs/review/optimiser_proof.md (proof and tests V-O1 to V-O7)',
  },
  'search.penalty': {
    title: 'Penalty per member',
    what: 'Extra kilograms added to each member when ranking designs: objective = (mass + penalty × number of members) ÷ plated area.',
    physics:
      'A pure minimum-mass search tends to choose many closely spaced, very light members, which cost more to cut, fit and weld. A penalty of, say, 50 kg per member lets a design with fewer, heavier members win if it is within 50 kg per member removed. It is your fabrication-cost judgement (a user-defined criterion): it never changes the checks, PASS/FAIL or the reported mass. 0 = rank by mass only.',
    read: 'Hughes 1983, Ship Structural Design (degenerate minimum-weight designs) [R-HUGHES] — not held, location TO CONFIRM',
  },
  'search.activeU': {
    title: 'Report checks with U ≥',
    what: 'U is the utilisation of a check: demand ÷ allowable (1.0 = exactly at the allowable). Checks of the best design at or above this value are listed as “active”.',
    physics: 'Active checks are what stop the design getting lighter: thicken or deepen what they point at, not anything else. The value only changes the list shown; it does not change the search or the verdict.',
  },
  'search.result': {
    title: 'Search result',
    what: 'The starting and best designs side by side, with the checks that are close to their limits.',
    physics:
      'Active checks (U near 1) are what limits the design: they tell you where extra material would actually help. If the best design sits at the edge of a range you gave, the true optimum may be outside it. Apply the best design and read its report before trusting it.',
  },
  'search.scatter': {
    title: 'Mass against utilisation',
    what: 'Every passing design found, with the lightest design for each level of utilisation joined up.',
    physics: 'Designs on the line are efficient; anything above it is heavier than it needs to be for the same margin. A design a little heavier than the best but with lower U may be the wiser choice — that is an engineering judgement, not a calculation.',
  },
  'export.word': {
    title: 'Export Word',
    what: 'The calculation report as a Word document, with native equations and the plan, load-path and deflection figures.',
    physics: 'Same content as the HTML report, generated from the same source, so the numbers agree.',
  },
  // ---- Status panel -----------------------------------------------------------------------
  verdict: {
    title: 'Verdict',
    what: 'PASS / FAIL against your criteria, or CALCULATION INVALID if an audit failed, or INPUT ERROR.',
    physics:
      '“OUTSIDE VALIDATED RANGE” means a warning says one of the idealisations is being stretched (for example a short, deep member): the numbers are still produced, but treat them as indicative and check that item properly.',
  },
  audits: {
    title: 'Audits',
    what: 'Self-checks run on every calculation: equilibrium, compatibility and solver accuracy.',
    physics:
      'A structural answer that does not balance its own loads is wrong regardless of how it looks. If any audit fails the tool refuses to give PASS or FAIL. Audits prove the equations were solved correctly; they do not prove the idealisation suits your real structure.',
  },
  methodC: {
    title: 'Method C: the hand check',
    what: 'Each member alone, simply supported between its supports, loaded by the plating area it supports.',
    physics:
      'This is what you would do on a calculation pad: a stiffener carries pressure × spacing over its span between girders, w = p·s, M = wL²/8, R = wL/2; a girder carries the pressure on the area it holds up, spread along it. It ignores continuity (no hogging over supports) and assumes the supports do not move. On a simple panel it must agree with A and B; where it does not, the difference shows what continuity and support flexibility are worth. Not for design.',
    read: ROARK_BEAM,
  },
  methodAB: {
    title: 'Methods A, B and C',
    what: 'Three ways of solving the same grillage: the hand check (C), in series on rigid supports (A), and as one coupled grid (B, the verdict).',
    physics:
      'Method A is the hand-checkable model: each member sits on rigid supports at the stiffer members it crosses. Method B lets every member deflect together, so load is shared according to stiffness. Big differences tell you the supports are flexible and the series model is not representative; the verdict always uses B.',
    read: UDOEYO,
  },
  loadPathOrder: {
    title: 'Method A order',
    what: 'Which family Method A treats as supporting which.',
    physics:
      'At a crossing the stiffer member attracts the load. “By stiffness” ranks the families by k = c·EI/L³ (the force to deflect a span by 1 mm at its middle) and lets the softer sit on the stiffer. “By member type” forces transverses → stiffeners → girders whatever their sizes, which can be badly wrong when a so-called secondary member is actually the stiffest.',
    read: ROARK_BEAM,
  },
  plateSpansTo: {
    title: 'Plating spans to',
    what: 'Which family the plating carries its pressure to.',
    physics:
      'A long plate panel bends mostly across its short side, so it hands its load to the members along its long edges — the closer-spaced family. “Automatic” picks that family for you.',
    read: ROARK_PLATE,
  },
  mass: {
    title: 'Mass',
    what: 'Steel weight of the plating and every member family, and weight per square metre.',
    physics: 'Use kg/m² to compare schemes of different size. A lighter scheme that still passes is better, until fabrication cost (more, smaller members) bites.',
  },
  sensitivity: {
    title: 'Effective-breadth sensitivity',
    what: 'The members re-checked with b_e = half the spacing (Clarkson).',
    physics: 'Effective breadth is one of the least certain inputs. If the governing utilisation jumps when b_e is halved, your design is sensitive to it and deserves a closer look.',
    read: FAULK,
  },
  // ---- Inputs -----------------------------------------------------------------------------
  'field.plate.t_mm': {
    title: 'Plate thickness',
    what: 'Thickness of the plating.',
    physics: 'Plate bending stress goes with (b/t)² and plate deflection with b⁴/t³, where b is the short side of the panel: halving the spacing helps as much as doubling the thickness, for less weight.',
    read: ROARK_PLATE,
  },
  'field.stiffeners.spacing_mm': {
    title: 'Stiffener spacing',
    what: 'Distance between adjacent stiffeners.',
    physics: 'It sets the plate panel width (plate stress ∝ s²) and each stiffener’s share of the pressure (∝ s). Choose it so the plate and the stiffeners are both reasonably utilised.',
  },
  'field.boundary.span_mm': {
    title: 'Stiffener span',
    what: 'Length of the stiffeners between their end supports.',
    physics: 'Moment grows with L² and deflection with L⁴ under pressure: span is the single most powerful number on this page.',
    read: ROARK_BEAM,
  },
  'field.material.sigmaY_MPa': {
    title: 'Yield strength',
    what: 'Stress at which the steel starts to yield.',
    physics: 'Allowables are your factors × σy. Deflection does not depend on σy at all — only on E — so higher-strength steel helps stress but not stiffness.',
  },
  'field.material.E_MPa': {
    title: "Young's modulus",
    what: 'Stiffness of the material.',
    physics: 'All steels are about 200–210 GPa. It changes deflections and how load is shared between members of different materials, not stresses in a statically determinate member.',
  },
  'field.pressure.value': {
    title: 'Design pressure',
    what: 'Uniform lateral pressure on the panel.',
    physics: 'Everything here is linear, so all results scale with it. Make sure you know whether it is a working or a factored value and that your criteria match.',
  },
  'field.criteria.fBending': {
    title: 'Bending allowable factor',
    what: 'σ_allow = factor × σy for member bending stresses.',
    physics: 'Your choice (placeholder). Checked at the plate fibre and the tip of the member, the two extreme fibres of the composite section.',
  },
  // ---- Warnings ---------------------------------------------------------------------------
  'EQ-W1': {
    title: 'Large plate deflection (EQ-W1)',
    what: 'Plate deflection is more than half its thickness.',
    physics:
      'Small-deflection plate theory assumes the plate bends without stretching. Beyond about δ/t = 0.5 membrane tension starts to carry load, so the real plate is stiffer and stresses redistribute. The tool’s plate numbers become conservative-but-wrong; a large-deflection method is needed for a real answer.',
    read: 'Roark 7th ed. §11.11, printed p. 448 [R-ROARK]; ' + ROARK_PLATE,
  },
  'EQ-W2': {
    title: 'Plating in compression near buckling (EQ-W2)',
    what: 'Bending puts the plating into compression above 75% of its elastic buckling stress.',
    physics:
      'When the member sags with the plating on the compression side, the plate may buckle between stiffeners and stop working as a flange. The effective width then falls and the member is weaker than calculated. In-plane buckling is not modelled in this tool (it is a later stage).',
    read: 'Faulkner 1973 Part II (compression effective width) [R-FAULK73] (page TO CONFIRM)',
  },
  'EQ-W3': {
    title: 'Short, deep member (EQ-W3)',
    what: 'Span/depth is below 10.',
    physics:
      'Beam theory here ignores shear deformation. For short, deep members the web’s shear strain adds noticeably to deflection and changes how load is shared, so deflections are underestimated. Stresses from statics are still fine for a simply supported member.',
    read: 'Roark 7th ed. §8.10 (shear deflection), printed p. 166 [R-ROARK]',
  },
  'EQ-W4': {
    title: 'Flexible supports (EQ-W4)',
    what: 'The supporting members deflect a lot compared with the members they support.',
    physics:
      'Method A assumes the supports are rigid. When the supports move, load sheds away from them to the boundary and Method A misjudges the shares. That is why the verdict uses Method B, which couples everything.',
    read: UDOEYO + '; ' + CLARK,
  },
  'EQ-W5': {
    title: 'Effective breadth capped (EQ-W5)',
    what: 'Faulkner’s formula gave more than the available plating, so b_e was set equal to it.',
    physics: 'For long spans shear lag is small and nearly all the plating works. The formula can exceed 1·b; we cap it because plating cannot be counted twice.',
    read: FAULK,
  },
  'EQ-W6': {
    title: 'Short member at a circular boundary (EQ-W6)',
    what: 'A member near the hull has a short chord compared with its depth or the spacing.',
    physics: 'Near the hull the members get short and stubby and the plate panels are no longer rectangles. Beam theory, effective breadth and the rectangular plate model all weaken there; treat the local results with care.',
  },
  'EQ-W9': {
    title: 'Neutral axis in the plate (EQ-W9)',
    what: 'The composite section’s neutral axis lies inside the plate thickness.',
    physics: 'Happens with small members on thick plate. The stresses are still computed correctly from M·c/I; it is a note that the plate is doing most of the work.',
  },
  'EQ-W10': {
    title: 'Plate coefficients interpolated (EQ-W10)',
    what: 'The plate aspect ratio falls between rows of Roark’s table.',
    physics: 'Coefficients are interpolated linearly; the error is well under 1%. Informational.',
    read: ROARK_PLATE,
  },
  'EQ-W11': {
    title: 'Point loads dominate (EQ-W11)',
    what: 'Equipment loads cause most of the peak moment, so b_e = b/2 is used.',
    physics: 'Effective-breadth formulas assume a smooth, distributed load. Under a concentrated load shear lag is stronger and less plating works, so the conservative half-breadth is used.',
    read: FAULK,
  },
  'EQ-W12': {
    title: 'Poisson’s ratio not 0.3 (EQ-W12)',
    what: 'Roark’s plate coefficients assume ν = 0.3.',
    physics: 'For steel this is fine; for other materials the plate numbers carry a small error.',
  },
  'EQ-W13': {
    title: 'Plating under equipment not checked (EQ-W13)',
    what: 'Local plate bending under a footprint load is not assessed.',
    physics: 'The footprint load is passed to the members, but the plate directly under a heavy foot can still dish or yield locally. Check it separately or put the equipment on a member.',
  },
  'EQ-W14': {
    title: 'Non-rectangular panels (EQ-W14)',
    what: 'Plate panels next to the hull are checked as rectangles.',
    physics: 'The widest point of the bay is used, which is conservative for stress in most cases.',
  },
  'EQ-W15': {
    title: 'Girder with no stiffeners (EQ-W15)',
    what: 'No stiffener reaches this girder.',
    physics: 'It only carries loads applied straight onto it. Check whether that is your intent.',
  },
  'EQ-W16': {
    title: 'Crossing at the boundary (EQ-W16)',
    what: 'Two members meet within 1 mm of the boundary, so they are not connected there.',
    physics: 'Both are supported by the boundary at that point anyway; connecting them would add nothing but numerical trouble.',
  },
  'EQ-W17': {
    title: 'Transverses outside Method A (EQ-W17)',
    what: 'With the type-fixed order, the transverses carry nothing in Method A.',
    physics: 'Switch the load path to “by stiffness” so Method A includes them where they are stiffer.',
  },
  'EQ-W18': {
    title: 'Load-path order vs stiffness (EQ-W18)',
    what: 'The Method A order is not the one stiffness would give.',
    physics:
      'A softer member is being treated as holding up a stiffer one, or a stiff family is left out. Method A then reports utilisations that can be badly wrong (the SG-1 validation case showed 3.99 against 0.18). Method B and the verdict are not affected.',
    read: CLARK,
  },
  'EQ-W19': {
    title: 'Effective breadth too wide (EQ-W19)',
    what: 'The user b_e is wider than the plating that belongs to this member.',
    physics: 'The same plating would be counted in two members’ flanges, overstating their stiffness and strength. Reduce the value; the Cross-section tab shows the overlap.',
    read: FAULK,
  },
  'EQ-W20': {
    title: 'Stiffener replaced by a vertical girder (EQ-W20)',
    what: 'A vertical girder stands on a stiffener line, so that stiffener is left out.',
    physics:
      'Two members on the same line would share the same plating and be counted twice. The girder takes the stiffener’s place and its strip of pressure. Stiffener numbers after it shift down by one, so check any equipment loads you put on numbered stiffeners.',
  },
  'EQ-W21': {
    title: 'Bay without transverse stiffeners (EQ-W21)',
    what: 'A bay between girders (or a girder and the boundary) is no longer than the transverse “maximum spacing”, so no transverse is placed in it.',
    physics:
      'Each bay gets ⌈bay length / maximum spacing⌉ − 1 transverses at equal pitch. A bay of 1500 mm with a maximum spacing of 600 mm gets two (pitch 500 mm); with 1500 mm or more it gets none. Moving the girders changes the bays, so transverses can appear or disappear as you edit the girder positions.',
  },
  'field.girders.positions_mm': {
    title: 'Girder positions',
    what: 'Where the girders cross the stiffeners: distances along the stiffener span (rectangle) or offsets y from the circle centre (major bulkhead, negative below).',
    physics: 'Separate values with commas. Each must lie inside the boundary (0 < y < span, or |y| < R) and all must differ. The girders split the stiffener span; transverse stiffeners are then placed bay by bay between them.',
  },
  'field.vgirders.positions_mm': {
    title: 'Vertical girder positions',
    what: 'x positions of the vertical girders, from the left boundary (rectangle) or from the centre (major bulkhead, negative to the left).',
    physics: 'Separate values with commas. Put one exactly on a stiffener line to replace that stiffener, or keep it at least 10% of the spacing clear of the nearest stiffener: a narrower plate bay is rejected as a likely mistake (P-25).',
  },
  vgirders: {
    title: 'Vertical girders',
    what: 'Deep primary members parallel to the stiffeners (bulkhead web frames, deck longitudinal girders), crossing the horizontal girders.',
    physics:
      'Where two sets of primaries cross, neither is simply a support for the other: they share the load according to their stiffness. Method A therefore solves the crossing primaries together as one small grid on the boundary (P-26), with the lighter members sitting on them as rigid supports; Method B couples everything.',
    read: UDOEYO,
  },
  'EQ-W7': {
    title: 'η with mixed end conditions (EQ-W7)',
    what: 'The two crossing families have different end fixity, so the η split is only heuristic.',
    physics:
      'The η formula assumes each family deflects in the same shape. With one simply supported and one fixed, the shapes differ and the single-point compatibility behind η no longer represents the whole grid. Use the Method B shares.',
  },
  eta: {
    title: 'η = K/ΣK estimate',
    what: 'The classic hand estimate of how two crossing families share the pressure, shown beside the grid answer.',
    physics:
      'Each family is treated as one beam carrying a fraction η of the pressure, and both are made to deflect the same amount at one point: η_i = K_i/ΣK with K = EI/(C s L⁴). Short, stiff, closely spaced members attract the load (note the L⁴). It is quick and good for intuition, but against a proper grid it misjudges the central members (about 20–27% low on the central moment in a torsion-free grid), so it is never the acceptance basis and never “conservative”.',
    read: 'Rankine–Grashof two-way split [R-RG]; ' + CLARK,
  },
  // ---- Audits -----------------------------------------------------------------------------
  'AUD-01': { title: 'Global equilibrium (AUD-01)', what: 'Applied load = sum of support reactions + plating that goes straight to the boundary.', physics: 'The first thing any checker does: if the loads do not balance, something is lost or counted twice.' },
  'AUD-02': { title: 'Family and node equilibrium (AUD-02)', what: 'Each family’s loads are accounted for, and the force one member gives at a crossing equals what the other takes.', physics: 'Newton’s third law at every joint.' },
  'AUD-03': { title: 'Member equilibrium (AUD-03)', what: 'Every member’s applied load equals the forces it delivers to its nodes.', physics: 'Each member balanced on its own.' },
  'AUD-04': { title: 'Area closure (AUD-04)', what: 'The tributary strips add up to the whole plated area.', physics: 'No pressure lost or double counted when the plating is shared out.' },
  'AUD-05': { title: 'Compatibility (AUD-05)', what: 'Deflections at each crossing recomputed independently by closed form match the grid.', physics: 'Members that are joined must deflect together; a second, independent method confirms it.' },
  'AUD-06': { title: 'Solver residual (AUD-06)', what: 'How exactly the stiffness equations were solved.', physics: 'A numerical health check; ill-conditioned models show up here.' },
  'AUD-07': { title: 'η sums to one (AUD-07)', what: 'The two η fractions add up to the whole pressure.', physics: 'A bookkeeping check on the hand estimate: no pressure lost or invented.' },
  'AUD-10': { title: 'Method C closes (AUD-10)', what: 'In the hand check, the reactions at the boundary plus the outboard strips equal the applied load.', physics: 'Each member passes its load to exactly one supporter, so nothing is lost or counted twice — the same check you would do at the bottom of a hand calculation.' },
  'AUD-08': { title: 'Finite results (AUD-08)', what: 'No NaN or infinite numbers.', physics: 'Catches degenerate inputs that slipped through.' },
  'AUD-09': { title: 'Section datum check (AUD-09)', what: 'I about the neutral axis is the same whatever reference line it is computed from.', physics: 'Guards the parallel-axis bookkeeping in the section properties.' },
};

/** The guided tour: data-learn targets in order, with the tab to show first. */
export const TOUR: { target: string; id: string; tab?: string }[] = [
  { target: 'rail.geometry', id: 'rail.geometry' },
  { target: 'rail.loads', id: 'rail.loads' },
  { target: 'rail.criteria', id: 'rail.criteria' },
  { target: 'verdict', id: 'verdict' },
  { target: 'tab.plan', id: 'tab.plan', tab: 'plan' },
  { target: 'tab.post', id: 'tab.post', tab: 'post' },
  { target: 'tab.loadpath', id: 'tab.loadpath', tab: 'loadpath' },
  { target: 'tab.section', id: 'tab.section', tab: 'section' },
  { target: 'tab.member', id: 'tab.member', tab: 'member' },
  { target: 'audits', id: 'audits' },
  { target: 'warnings', id: 'EQ-W4' },
  { target: 'tab.explore', id: 'tab.explore', tab: 'explore' },
  { target: 'tab.search', id: 'tab.search', tab: 'search' },
  { target: 'tab.report', id: 'tab.report', tab: 'report' },
  { target: 'export.word', id: 'export.word' },
];
