# 01 Design Proposal

> **Revised 2026-11-25:** see `04_revisions_after_review.md` (Addendum B delivery and save/load, status qualifier D-A, coupled Method B from Stage 2 D-B, thinned Stage 1 D-C, review corrections). Where they differ, 04 governs.

**Phase 0 · for review by the engineering lead · 2026-11-25**

This document answers brief items 1–14 and 16–21. Item 15 (verification
strategy) is in `03_verification_and_validation.md`. Every equation mentioned
here is classified and sourced in `02_calculation_basis.md`, which uses IDs of
the form `EQ-xx`. Proposed assumptions carry IDs `P-xx`. They are proposals
until you accept them, at which point they move to
`references/project_notes/assumptions.md` section C.

> **Evidence status of this proposal.** The following were read at the page
> level: Roark **7th edition** (Young & Budynas, 2002; the copy in the folder is
> the 7th, not the 8th the register assumed), Timoshenko & Woinowsky-Krieger
> 2nd ed. (scanned; pages rendered and read as images), Faulkner 1973 Part I,
> MIT 2.080J Lecture 7, Udoeyo Ch. 10–11, and AWC DA6 (via the register).
> Timoshenko *Strength of Materials* is in the folder but is an image-only
> scan; it was **not** consulted, so its citations remain TO CONFIRM. Hughes,
> Hughes & Paik, Paik, Megson, Clarkson, Schade and SSC-270 are absent;
> dependent statements are marked **TO CONFIRM**. Page convention: "PDF p." is
> the file page, "printed p." is the number on the page. For the Roark file,
> PDF p. = printed p. + 6. For the T&W-K file, PDF p. = printed p. + 12.

---

## Contents

1. Understanding of the engineering problem
2. Proposed structural-analysis philosophy
3. What I agree with
4. What I would change, and why
5. Proposed underlying calculation model
6. Calculation dependency diagram
7. Major engineering assumptions
8. Critical limitations
9. Minimum set of inputs
10. Results the application should calculate
11. User workflow
12. GUI wireframe
13. Visualisation approach
14. Calculation and report format
15. *(see 03_verification_and_validation.md)*
16. Quick scantling generation
17. Optimisation: recommendation and method
18. Software architecture and technology stack
19. Staged development plan
20. Requirements I believe are unnecessary, contradictory or harmful
21. Important requirements that are missing

Appendix A: ideas from the superseded v0 spec (accept / adapt / reject)

---

## 1. Understanding of the engineering problem

A submarine bulkhead or deck is a thin plate that cannot carry lateral load
far on its own. Load goes plate → stiffeners → (one or more levels of heavier
members) → a boundary, which for a major bulkhead is the pressure hull. At
concept stage the designer needs to know, quickly and defensibly:

- which members carry the load, and in what proportions;
- what each member level hands on to the next (reactions);
- which element and which check govern;
- roughly what scantlings work, and how sensitive that is to span, spacing and
  section size.

The physics divides into three different questions:

| Question | Governing mechanics | Character |
|---|---|---|
| Local plate between stiffeners | Small-deflection plate bending (T&W-K; Roark Table 11.4) | Local, nearly independent of the rest |
| Members of **one family** under tributary load | Euler–Bernoulli beam with attached plate (composite section, effective breadth) | Determinate or simply indeterminate; hand-checkable |
| Members that **cross at the same level** | Compatibility between intersecting members (grillage) | Indeterminate; load sharing depends on relative stiffness, span⁴, boundary conditions and the *position* of each member |
| Members at **different levels** | Series transfer: reactions of level *k* become loads on level *k+1* | Statics, provided the supporting level can be treated as rigid |

The three structure types do not differ in mechanics. They differ in
**topology**: how many levels there are, whether two families cross at the
same level or rest one on the other, the boundary shape, and the load types:

| Type | Typical topology | Distinctive features |
|---|---|---|
| Minor bulkhead | 1 level, sometimes 2 (stiffeners on a girder) | Mostly one-way; rectangular; edge framing |
| Deck | 2–3 levels; longitudinals and transverses can be **series** (longitudinals continuous over transverses) or **same-level crossing** (true grillage) | Equipment loads with different routes; continuous members |
| Major bulkhead | 2–3 levels, often with primary girders crossing at the same level | Circular boundary, so chords vary member by member; heavy reactions into the hull |

Two observations from the reference work shape the proposal:

1. **The simple methods do not bound the answer for two-way grillages.** In a
   torsion-free crossing grid, the central member can carry *more* than its
   full one-way tributary load, because the crossing members prop the
   members near the supports and lever load toward the middle. A Phase 0
   calculation (§4.1 and `02_calculation_basis.md` §C) shows this both in
   T&W-K's orthotropic gridwork solution and in an independent discrete
   force-method model. The brief's expectation that the one-way method "can
   provide a conservative or bounding comparison" therefore holds for one-way
   panels, but is **not guaranteed** for two-way grillages.
2. **Equilibrium audits cannot detect idealisation choices.** Seed case B12
   shows two idealisations that both balance exactly while differing by 25% in
   girder load. Showing which idealisation was used, and what changing it
   would do, matters as much as the equilibrium gate.

## 2. Proposed structural-analysis philosophy

1. **One engine, many topologies.** A single hierarchical model (plate →
   levels of member families → boundary) represents all three structure types.
   The structure type is a *template*: it pre-configures topology, boundary
   shape, defaults and drawings. It is not a separate calculation.
2. **Two methods inside every level, deliberately independent.**
   - **Method A, one-way tributary (independent check).** Each member carries
     `w = p·s` (plus routed equipment loads) as a single-span beam with closed-form
     Roark Table 8.1 results. Equations print directly in the report.
   - **Method B, load path (preferred where it applies).** A small
     direct-stiffness beam-grid solver handles continuous members and
     same-level crossing members by compatibility at real intersections.
     Single-span members give identical results to Method A, which provides
     built-in cross-verification between two independent implementations.
3. **Series between levels, compatibility within a level.** Reactions pass up
   the hierarchy as point loads at the actual intersection positions. Members
   at different levels are never put into one stiffness fraction (A-12).
   Treating a supporting level as rigid is an idealisation, so the tool tests
   it: it reports a **support-flexibility ratio** and, from Stage 4, offers a
   coupled comparison of the same members.
4. **The plate is always present** in two roles: the local panel check, and
   attached plating in the composite section, with an explicit, selectable
   effective-breadth method.
5. **Audit gate before verdict.** Status is evaluated in a fixed order:
   `INPUT ERROR` → `CALCULATION INVALID` (any audit fails) → `PASS` / `FAIL`
   (with warnings listed). PASS/FAIL is never shown for an invalid
   calculation.
6. **Idealisation sensitivity is a first-class output.** For the choices that
   matter (effective breadth, end fixity, series vs coupled, load-sharing
   method), the tool can show how the governing utilisation changes.
7. **Elastic, local, lateral-load scope in V1**, with explicit warnings where
   that scope is being stretched (large plate deflection, compressive plating,
   deep short members).

## 3. What I agree with

- The hierarchy view of load paths, and the instruction **not** to put all
  levels into one stiffness fraction. This is correct: those levels act in
  series, not in parallel (`research_notes.md` §3).
- Keeping a simple, hand-checkable one-way method alongside the preferred
  method.
- Equilibrium as a hard gate with a distinct `CALCULATION INVALID` status.
- Defining members by scantlings and deriving section properties in view.
- Quick-design ratios as *generators* rather than rules, and optional
  optimisation that never alters the acceptance calculation.
- The plate must stay in the model, with explicit effective breadth.
- The Mathcad-style report (symbolic → substituted → result) as the
  checking medium.
- Separating verification from validation, building verification bottom-up,
  and never changing benchmarks to fit the code.
- Avoiding false precision.
- Circular chords from geometry (B11).
- Different routing rules for equipment loads.

## 4. What I would change, and why

### 4.1 Demote η = K/ΣK from "preferred" to "quick estimate"

**What it is.** If each crossing family carries a uniform fraction η_i of the
pressure along its whole length, and the two families' deflections are equated
at one point, then η_i = K_i/ΣK with K_i = E_iI_i/(C_i s_i L_i⁴). This is the
Rankine–Grashof two-way slab split (`research_notes.md` §2, R-RG). The
derivation is reproduced in `02_calculation_basis.md` EQ-20.

**A new finding from Phase 0 (derived, `02_calculation_basis.md` EQ-21).** For
two simply supported families with torsion neglected, T&W-K §87 represents the
grid as an orthotropic plate with D_x = B₁/b₁ and D_y = B₂/a₁ (printed p. 369,
PDF p. 381), with Eq. (215) on printed p. 370. Its Navier solution (§88,
printed p. 372, Eq. (c), with H = 0) splits each load harmonic (m, n) between
the families in the ratio (m⁴D_x/a⁴) : (n⁴D_y/b⁴). For the fundamental
harmonic m = n = 1 this is **exactly** K₁ : K₂ with C₁ = C₂. So the brief's
formula is the exact split of the *fundamental harmonic only*. A uniform
pressure also contains every higher harmonic, and those are split
differently.

**Consequences, quantified (Phase 0 calculation, set-up values E = 200 000 MPa,
I = 1×10⁷ mm⁴, s = 600 mm, p = 0.1 MPa, all simply supported).**

| Case | Centre-member moment, η method | Orthotropic plate, H = 0 (T&W-K series) | Discrete 5×3 crossing beams (force method) | One-way, family carries 100% |
|---|---|---|---|---|
| Square 2000×2000, identical families | 1.50×10⁷ N·mm | 1.85×10⁷ (+23%) | — | 3.0×10⁷ |
| B10a: 2000 × 3000 | 2.51×10⁷ N·mm | 3.12×10⁷ (+25%) | 3.17×10⁷ (+27%) | 3.0×10⁷ |
| Global share to the long-span family (B10a) | 0.165 | ≈ 0.27 | 0.24 | 0 |

Two conclusions follow:

- **η = K/ΣK is unconservative for the most heavily loaded (central)
  members**, by about 20–27% in these cases, even in the symmetric square
  case where it gets the global split right. It has no compatibility away from
  the single matching point and no information about *where* a member sits.
- **The one-way 100% assumption is not a bound either** for the central
  member of a torsion-free grid (3.17×10⁷ > 3.0×10⁷ in B10a). The discrete
  model shows why: the long transverse members carry upward forces from the
  members near the boundaries and *downward* forces onto the central member
  (−1.4 kN to −2.3 kN at each node). Real plating adds some twisting stiffness
  and rotational restraint, which will moderate this. How much is a
  **validation** question, not something to assume away.

**Proposal.**

- Same-level crossing members are solved by **discrete compatibility at the
  real intersections** (Method B, direct-stiffness beam grid; classical basis:
  force method / consistent deformations, Udoeyo Ch. 10, printed p. 284 on;
  Clarkson 1965, TO CONFIRM). It is still small, inspectable and hand-checkable
  for one or two intersections (B9).
- η = K/ΣK stays available as a labelled **Rankine–Grashof quick estimate**
  (Engineering idealisation), shown beside the grid result with the
  difference reported. It must not be described as conservative or bounding.
- For mixed boundary conditions (C₁ ≠ C₂) the η formula has no plate-theory
  equivalent; the tool should warn that it is then purely heuristic.

### 4.2 The simple method is an *independent check*, not a guaranteed bound

The brief says the one-way method "can also provide a conservative or bounding
comparison". For one-way panels it gives the same answer as Method B, which
is useful for cross-checking. For two-way grillages it is not a bound (§4.1).
I propose the report present it as an *independent comparison*. The word
"conservative" should appear only where it has been demonstrated for that
configuration.

### 4.3 Effective breadth: separate shear lag from compression, and add a sensitivity check

- Faulkner Part I (PDF p. 11) gives b_e/b = 1.1/(1 + 2(b/C_L)²) for uniform
  load on *multiple* stiffeners. He states that effective breadth does not
  depend on thickness, and calls thickness-based rules "the old 30t confusion".
- Faulkner also reports Clarkson's recommendation of **half the spacing** for
  single-skin structures, because welding distortion reduces effectiveness and
  plane-stress theory ignores distortion, residual stress and buckling (PDF
  pp. 13–14).
- **Roark §8.12 (printed p. 174, PDF p. 180) gives materially lower values
  than Faulkner Eq. (1) for what looks like the same case.** For a simply
  supported beam under uniform load (Roark case 2e) at l/b = 3, b′/b = 0.830;
  at l/b = 4, 0.897. Faulkner Eq. (1) at the same ratios gives 0.900 and 0.978, so Roark is about 8% lower. The
  definitions differ: Roark's b is the flange width per web, from
  Hildebrand–Reissner with G/E = 0.375 and an assumed web/cover inertia ratio.
  Faulkner's is the stiffener spacing in a multi-stiffener panel. This is a
  reference disagreement to *explain*, not choose silently between (see
  `02_calculation_basis.md` EQ-12).
- Faulkner's exception (b), PDF p. 14: if grillage bending puts the plating in
  compression above ¾ of its local buckling stress, compression **effective
  width** (Part II) should govern instead. With pressure on the plate side,
  stiffener sagging puts the plating in *compression* at midspan. That is the
  normal case for a bulkhead loaded from the plated side. The tool therefore
  needs to know **which side the pressure acts on**, and must warn when this
  limit is approached (§21).

**Proposal:** offer five methods, all shown in the report: (1) full spacing;
(2) user-defined; (3) Faulkner Eq. (1), C_L from the boundary condition,
capped at 1.0; (4) Clarkson half-spacing; (5) k·t "legacy convention",
labelled as such. Default to be decided by you; my recommendation is (3),
with an automatic sensitivity line showing the governing utilisation under (4).

### 4.4 Report one-way extremes analytically, not at stations

The v0 spec's 200 stations are fine for plotting. Reported extremes should be
evaluated analytically at supports, load points and zero-shear points
(Software/numerical method, EQ-N2).

### 4.5 Do not use Google Sheets / Apps Script for this tool

See §18. In short: cloud execution conflicts with the offline/secure
environment intent, unit testing is weak, and equation rendering and reports
are awkward.

### 4.6 "Compatible members have compatible displacement" needs an independent audit

A solver that enforces compatibility will always report compatible
displacements, so checking its own output is circular. The audit must
**recompute** each member's deflection at shared points from that member's
own loads, using its own beam equations, and compare (AUD-05,
`02_calculation_basis.md` §F).

## 5. Proposed underlying calculation model

### 5.1 Object model

```
Structure
 ├─ type template:   MinorBulkhead | Deck | MajorBulkhead   (presets only)
 ├─ boundary:        Rectangle(Lx, Ly) | Circle(R)          (+ edge restraint idealisation)
 ├─ material(s):     E, ν, ρ, σy  (default values flagged)
 ├─ plate:           t, pressure side, panel edge condition idealisation
 ├─ levels[1..n]     (1 = lowest, carries the plate)
 │    └─ families[1..2]   (2 only if the families cross at this level)
 │         ├─ direction, positions (spacing or explicit list)
 │         ├─ section (manual | quick-design ratios)
 │         ├─ effective-breadth method
 │         └─ end conditions at each support (SS | Fixed | user rotational spring*)
 │       solver: OneWay | CrossingGrid            (* later stage)
 ├─ supports:        level k members are supported by level k+1 members or the boundary
 ├─ loads:           pressure p (uniform in V1);
 │                   equipment loads [point | patch] × routing {plate, members under
 │                   footprint, stool→named members, named girder}, amplification factor
 └─ criteria:        user-defined allowables, deflection limits, slenderness limits
```

Each member is a **line segment clipped to the boundary**. For a circle, its
length is the chord c = 2√(R² − d²) (EQ-30) or the segment between supporting
members. Intersections with higher-level members become supports.
Intersections with same-level crossing members become compatibility nodes.

### 5.2 Load path algorithm

```
1. Validate inputs                                  → INPUT ERROR if any fail
2. Geometry: clip members, find intersections, build tributary regions
   (strips; circular-segment areas for a circular boundary)
3. Plate panels: identify panel a×b between level-1 members; local check
4. Pressure → level-1 members: w = p · s_trib(x)  (+ edge strips to boundary)
   Equipment loads → their declared targets
5. For k = 1..n:
     solve level k with its solver (OneWay closed form or CrossingGrid stiffness)
     with supports rigid at level k+1 intersections and boundary
     audits: Σ load in = Σ reactions out; member equilibrium; compatibility residual
     transfer reactions → point loads on level k+1 at the intersection positions
6. Boundary reactions; global audit Σ boundary + direct-to-boundary = Σ applied
7. Checks (stress, shear, deflection, plate, slenderness) → utilisations
8. Status: INVALID if any audit failed; else PASS/FAIL + warnings
9. Calculation record → UI summary + report (same record, never recomputed)
```

### 5.3 How the three types map onto it

| Template | Levels (default) | Same-level crossing? | Boundary | Default solver |
|---|---|---|---|---|
| Minor bulkhead | L1 vertical stiffeners; optional L2 horizontal girder(s) | No | Rectangle, edge framing rigid | OneWay (L1 continuous over girders if selected → grid solver in 1D) |
| Deck | L1 longitudinals; L2 transverses; optional L3 deep girders | Optional: L1+L2 as one crossing level (true grillage) | Rectangle | Series by default; CrossingGrid when the user declares that the families cross at the same level |
| Major bulkhead | L1 tertiary; L2 secondary; L3 primary (vertical + horizontal primaries crossing) | Typically at L3 | Circle; hull treated as rigid line support | Series L1→L2; CrossingGrid at L3 |

So the three types *are* structurally different in the model, through
topology, boundary and routing, and none of them duplicates calculation code.
Adding a fourth type (e.g. a tank top) would only need a new template.

### 5.4 Why not other abstractions

- **Orthotropic plate (Huber) as the main model.** It is elegant and
  T&W-K-referenced, but it smears discrete members. That suits many light,
  dense stiffeners. It does not suit the one or two heavy primaries that
  dominate a bulkhead, and it cannot follow chords that vary across a circle.
  Keep it as a **verification limit** for dense regular grids (V-K5).
- **A full plate + beam FE model.** This is out of scope by the brief's own
  terms, and its results are not hand-checkable. It is valuable for
  *validation*.
- **One global η matrix.** Rejected for the series/parallel reasons in §3 and
  §4.1.

## 6. Calculation dependency diagram

```mermaid
flowchart TD
  IN[Inputs: geometry, material, plate, levels, sections, loads, criteria] --> VAL{Input validation}
  VAL -- fail --> IE[INPUT ERROR]
  VAL -- ok --> GEO[Geometry: clip members, chords, intersections, tributary regions]
  GEO --> AREA[AUD: Σ tributary area = boundary area]
  IN --> SEC[Section properties per family<br/>A, ȳ, I, Z_plate, Z_flange, A_v, mass]
  EB[Effective-breadth method<br/>needs span / C_L from BC] --> SEC
  GEO --> EB
  GEO --> PL[Plate panel a×b check<br/>Roark 11.4 1a / 8a]
  GEO --> LD[Load routing: w = p·s, equipment loads to targets]
  LD --> L1[Level 1 solve<br/>OneWay closed form or Grid stiffness]
  SEC --> L1
  L1 --> A1[AUD: Σin = Σout, member equilibrium, compatibility residual]
  L1 --> T12[Reactions → point loads on Level 2]
  T12 --> L2[Level 2 solve]
  SEC --> L2
  L2 --> A2[AUD level 2]
  L2 --> Ln[... Level n → boundary reactions]
  Ln --> AG[AUD: Σ boundary = Σ applied]
  L1 & L2 & Ln & PL --> CHK[Checks: σ plate/flange fibre, τ web, δ, plate σ & δ/t, slenderness]
  CR[User criteria: allowables, limits] --> CHK
  A1 & A2 & AG & AREA --> ST{All audits pass?}
  CHK --> ST
  ST -- no --> INV[CALCULATION INVALID]
  ST -- yes --> PF[PASS / FAIL + governing check + warnings]
  PF --> REC[Calculation record]
  INV --> REC
  REC --> UI[GUI summary & drawings]
  REC --> RPT[HTML/PDF calculation report]
  REC -.optional.-> DS[Design search: enumerate candidates → re-run engine]
  DS -.-> IN
```

Effective breadth depends on the span and boundary condition of the member
(C_L), so section properties are computed *after* geometry. Under the
Faulkner method they are member-specific, not just family-specific. Circular
chords make this matter.

## 7. Major engineering assumptions (proposed)

| ID | Assumption | Category | Basis / note |
|---|---|---|---|
| P-01 | Linear elastic, small displacement, static | Engineering idealisation | Scope (A-05); plate δ/t warning, EQ-W1 |
| P-02 | Members are Euler–Bernoulli beams; shear deformation neglected in V1 | Engineering idealisation | Roark §8.10 (printed p. 166) says shear deflection may not be negligible for small span/depth; warning EQ-W3 |
| P-03 | Attached plate acts as the flange over b_e; section is prismatic along the member, using one b_e per member for stiffness | Engineering idealisation | Faulkner Part I; hogging-zone b_e refinement deferred |
| P-04 | Pressure reaches level-1 members by tributary strips (w = p·s); outer strips go to the boundary | Engineering idealisation | Ignores two-way plate action near supports (B1, B12) |
| P-05 | In a crossing grid, all pressure is applied to the family with the *closer* spacing; the other family receives load only through intersection forces. User may override | Engineering idealisation | Plate panels with aspect ≥ 2 span essentially one way (T&W-K printed p. 120: strip for b/a > 3; Roark 11.4 shows near-strip values by a/b ≈ 3) |
| P-06 | Torsional stiffness of members and twisting stiffness of plating neglected in the grid (H = 0) | Engineering idealisation | Conservative or not depends on configuration; see §4.1. Torsion option later |
| P-07 | Higher-level members act as rigid supports for the level below (series model) | Engineering idealisation | Tested by support-flexibility ratio EQ-W4; coupled comparison later |
| P-08 | Reactions transfer as point loads at intersection positions; vertical offsets between member neutral axes are ignored | Engineering idealisation | |
| P-09 | Boundary (hull, edge framing) is a rigid line support; end condition per member is user-selected (SS or fixed) | Engineering idealisation | Real restraint is partial; sensitivity shown |
| P-10 | Plate panels between stiffeners: interior panels clamped at stiffener lines (default), simply supported available | Engineering idealisation | Symmetry argument (`research_notes.md` §4); end panels less restrained |
| P-11 | Span = distance between support lines (centre-to-centre); bracket reduction not modelled in V1 | Engineering idealisation | Must be stated in report |
| P-12 | Effective breadth by the selected method; Faulkner Eq. (1) capped at b_e ≤ s | Engineering idealisation | R-003 |
| P-13 | Stresses: σ = M/Z at named fibres; τ = V/A_v (average web shear, h_w·t_w) | Referenced + Engineering idealisation | EQ-40, EQ-41 |
| P-14 | Equipment loads: user-defined amplification factor applied once, at input | User-defined criterion | A-07 |
| P-15 | Allowables are user-defined factors × σy; τ_allow uses σy/√3 by default | User-defined criterion | Placeholder; no standard claimed |
| P-16 | No material defaults are proposed. E, ν, ρ and σy are inputs, prefilled only with values you approve. The benchmark values (200 000 MPa / 0.3 / 7850 kg/m³) are not defaults | Default value | Decision D-9 |
| P-17 | Units internal: N, mm, MPa, kg; conversion only at the input/output boundary | Software/numerical method | A-06 |

## 8. Critical limitations of the simplified analysis

1. **No in-plane loads.** A major bulkhead at the pressure hull sees in-plane
   effects from hull deformation under pressure, and decks may see hull-girder
   stresses. These are excluded (A-04), and the results are not valid where
   they are significant.
2. **No buckling or ultimate strength.** Plate buckling, stiffener tripping,
   flange and web local buckling, and overall grillage buckling (Faulkner
   1973b) are excluded. Only geometric slenderness limits and a
   compressive-plating warning are provided.
3. **Torsion-free grid.** Twisting stiffness and member torsion are ignored
   (P-06). §4.1 shows that this changes central-member moments by tens of
   percent, so the direction of the error is configuration-dependent.
4. **Rigid-support series model.** Where a girder is not much stiffer than
   the members it supports, moments redistribute. The tool flags this but does
   not model it in Stages 1–3.
5. **Effective breadth uncertainty** of the order of 10–20% (Clarkson via
   Faulkner, PDF p. 14), and disagreement between references (Roark vs
   Faulkner). This matters most for deflection and plate-side stress.
6. **Plate check is linear.** It is beyond its validity range above δ/t ≈ 0.5
   (Roark §11.11, printed p. 448: "larger than about one-half the thickness").
   Membrane action then makes the linear answer conservative for stress at a
   given load (Roark, same page), but the answer is still outside the theory.
7. **Near a circular boundary** members become short and deep, and panels
   become non-rectangular. Beam theory, effective breadth and the rectangular
   plate coefficients all weaken there.
8. **Connections.** End brackets, welds, penetrations and openings are not
   modelled; reactions are reported for separate connection design.
9. **Shock and dynamics.** Only user-defined static amplification factors are
   used; there is no dynamic structural response.
10. **Concept-design fidelity only.** It does not substitute for FE analysis
    or for design substantiation against a standard.

## 9. Minimum set of inputs

| Group | Minimum | Optional / later |
|---|---|---|
| Type | Template | — |
| Boundary | Rectangle Lx × Ly, or circle R | Edge restraint per edge |
| Material | E, ν, ρ, σy (explicit or approved defaults) | Different grade per level |
| Plate | t; pressure side (plate side / stiffener side / both) | Corrosion allowance |
| Pressure | p (MPa, or kPa converted at input) | Load cases |
| Level 1 family | Direction, spacing (or positions), section, end condition, effective-breadth method | Second crossing family |
| Higher levels | Same, per family | — |
| Equipment loads | Magnitude, point or footprint, position, routing target, amplification factor | — |
| Criteria | Allowable factors (bending, shear, plate), deflection limits (members, plate) | Slenderness limits, minimum dimensions |

An invented minimum example (minor bulkhead): 3000 × 2000, t = 8 mm,
p = 0.1 MPa, flat-bar stiffeners 150 × 10 at 500 mm, SS ends, Faulkner b_e,
σy = 355 MPa (example value only).

## 10. Results the application should calculate

**Per run:** status banner (`INPUT ERROR` / `CALCULATION INVALID` / `PASS` /
`FAIL`); governing check and member; max utilisation per check type; warnings;
audit table; mass (plate, each level, total, per m²).

**Per family / member** (one representative member fully, all members tabled):
span (or chord); tributary width; applied loads; end reactions and moments;
V_max, M⁺_max, M⁻_max with positions; δ_max and its position; b_e (with
method); section A, ȳ, I, Z_plate, Z_flange, A_v, mass/m; σ at plate fibre
and flange fibre at each critical section; τ_web; utilisations; span/depth;
slenderness ratios.

**Plate panel:** a, b, a/b; edge condition; σ_max (edge and centre); δ_max;
δ/t; utilisation; coefficient source and interpolation note.

**Load path ledger:** applied load → each level (received, reactions out) →
boundary (per edge or per sector for a circle) → closure error.

**Comparisons (when selected):** Method A vs Method B for each member;
η estimate vs grid; sensitivity to b_e method and end fixity.

## 11. User workflow

```mermaid
flowchart LR
  A[1 Choose type] --> B[2 Boundary & geometry]
  B --> C[3 Material]
  C --> D[4 Loads]
  D --> E[5 Levels & scantlings<br/>manual or quick-design]
  E --> F[6 Run]
  F --> G{Status}
  G -- INPUT ERROR / INVALID --> H[Read reason, fix input] --> F
  G -- PASS/FAIL --> I[7 Governing check & utilisation map]
  I --> J[8 Load path view]
  J --> K[9 Explore: edit one variable, compare with saved design]
  K --> F
  I --> L[Export calc report HTML → print PDF]
  K -.optional.-> M[Design search]
  M --> F
```

The calculation runs on demand (button or Ctrl+Enter), not on every
keystroke, so that each result corresponds to a clear input state. A saved
"baseline" is shown beside the current design in compare mode.

## 12. Rough GUI wireframe

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Grillage Tool · PRELIMINARY DESIGN TOOL – NOT FOR SUBSTANTIATION    [Open][Save][Report]│
├───────────────────────┬──────────────────────────────────────┬────────────────────────┤
│ 1 TYPE  [Deck ▾]       │                                      │  ┌──────────────────┐  │
│ 2 GEOMETRY        ▸   │      PLAN VIEW (SVG, to scale)       │  │  FAIL            │  │
│   Lx [6000] Ly [4000] │   ┌──────────────────────────────┐   │  │ governing: L2-T3 │  │
│ 3 MATERIAL        ▸   │   │ ║   ║   ║   ║   ║   ║   ║    │   │  │ flange σ  U=1.12 │  │
│ 4 LOADS           ▾   │   │═╬═══╬═══╬═══╬═══╬═══╬═══╬═══ │   │  └──────────────────┘  │
│   p [0.10] MPa        │   │ ║  [EQUIP] ║   ║   ║   ║     │   │  Audits  ✔ 9/9         │
│   side (●plate ○stiff)│   │═╬═══╬═══╬═══╬═══╬═══╬═══╬═══ │   │  Warnings ⚠ 2          │
│   + equipment load    │   │ ║   ║   ║   ║   ║   ║   ║    │   │                        │
│ 5 LEVELS          ▾   │   └──────────────────────────────┘   │  Utilisation by check   │
│   L1 longitudinals    │   colour = utilisation  ▢<0.5 ▣<0.9 ■>1│  flange σ   ████████▌1.12│
│     s [600] section ▸ │   [plan][load path][section][member] │  plate-fibre ██████  0.74│
│   L2 transverses      │                                      │  web τ      ███     0.38│
│     s [2000] section ▸│  ────────── member L2-T3 ─────────── │  member δ   █████   0.66│
│   + level             │   SFD / BMD / deflection (SVG)       │  plate σ    ██████▌ 0.81│
│ 6 CRITERIA        ▸   │                                      │  Mass 61.2 kg/m²        │
│ [ RUN  Ctrl+Enter ]   │                                      │  vs baseline −4.1 %     │
└───────────────────────┴──────────────────────────────────────┴────────────────────────┘
```

The left column is a stepped input form. The centre is the drawing area with
tabs (plan, load path, cross-section, member diagrams). The right column holds
the verdict, audits, utilisation bars, mass and the baseline comparison. There
are no spreadsheet grids. Tables of all members appear only in the report and
in an expandable "all members" panel.

## 13. Visualisation approach

All drawings are inline SVG generated from the calculation record. That keeps
them scale-true, crisp when printed, and dependency-free.

- **Plan view.** Boundary (rectangle or circle) and members drawn with line
  weight by level. Spacing dimensions, chord lengths labelled for a circle,
  equipment footprints, support symbols, and the panel used for the plate
  check highlighted. Optional colouring by utilisation uses a sequential,
  colour-blind-safe ramp *plus* numeric labels, so print in grey still works.
  Invalid runs draw no utilisation colours at all.
- **Load path view.** A level ledger: applied load → L1 → L2 → … → boundary,
  each stage a bar with its kN value and a ✔ for closure. On the plan,
  reaction arrows are scaled by magnitude at intersections and boundary
  points, and one representative path is highlighted
  (plate strip → stiffener → girder → hull).
- **Cross-section view.** Composite section to scale, b_e shaded within s, NA
  line, fibre distances, and the fibres used for Z marked.
- **Member diagrams.** Load, V(x), M(x) and δ(x) for the selected member,
  extremes annotated with analytic values.
- **Explore.** Side-by-side current vs baseline; later, a one-at-a-time
  sensitivity bar chart (±10% on span, spacing, web depth, t).

## 14. Calculation and report format

A single **calculation record** (JSON-serialisable) is produced by the
engine. The UI and the report are both pure renderings of it. The report
never recomputes anything, which is what makes V-R1 ("report reproduces
engine numbers exactly") testable.

Each step in the record:

```
{ id: "L1.M3.SEC.I", title: "Second moment of area about NA",
  category: "Referenced" | "Derived" | "Idealisation" | "UserCriterion" | "Numerical",
  ref: "EQ-02",
  symbolic: "I_NA = Σ(I_i + A_i (y_i − ȳ)²)",
  substituted: "I_NA = (5.0e4 + 6000·(5 − 48.29)²) + … ",
  result: { value: 4.9734e7, unit: "mm^4" },
  inputs: ["L1.M3.SEC.A_i", …], warnings: [] }
```

**Report layout (HTML, printed to PDF from the browser):**

1. Header: tool version, engine build hash, input-file hash, date, run ID;
   status banner; a "Preliminary design tool" disclaimer; checked-by fields.
2. Scope and status of the calculation (what it is and is not).
3. Inputs, with each value tagged USER / DEFAULT.
4. Active assumptions (P-xx IDs), idealisation selections (b_e method, BCs,
   load routing, solver), and criteria tagged USER-DEFINED.
5. Section properties: component table and steps.
6. Load routing and load path ledger.
7. Level-by-level member calculations: the representative member in full
   Mathcad style, the others tabulated with the same columns.
8. Plate panel check.
9. Checks and utilisations, with the governing check.
10. Audit checks, each with numerical residual and tolerance.
11. Warnings.
12. Equation register extract: only the EQ rows used in this run, with source
    and location.
13. Appendix: full input file (JSON), so the run can be reproduced.

A step renders like this:

> **4.3 Second moment of area about NA** `REFERENCED · EQ-02 (parallel-axis theorem)`
> I_NA = Σ (I_i + A_i (y_i − ȳ)²)
> I_NA = (5.000×10⁴ + 6000·(5.0 − 48.29)²) + (5.333×10⁶ + 1600·(110.0 − 48.29)²) + (1.152×10⁴ + 960·(216.0 − 48.29)²)
> **I_NA = 4.973×10⁷ mm⁴**

Display precision defaults to 4 significant figures for intermediates and 3
for verdict-level results (configurable). Internal precision is IEEE double.
Equations are rendered with **native MathML** (supported by current Edge,
Chrome and Firefox), so there is no math library and no network access.

## 16. Quick scantling generation

1. The user chooses a section type: **T** (web + flange) or **flat bar**
   (fabricated I/angle later).
2. The **driver** variable is web depth h_w (and plate t, if it is varied).
3. Ratios are user-configurable and stored with the design:
   t_w = r_tw·h_w, b_f = r_bf·h_w, t_f = r_tf·h_w (flat bar: t = r_t·h).
   Invented starting values could be offered as *examples*, clearly labelled
   as not design rules.
4. **Rounding rule (explicit, shown in the report):** thicknesses round *up*
   to the next value in a user list of available plate thicknesses; depths and
   widths round *up* to a user increment (e.g. 5 mm); minimum fabrication
   dimensions are applied after rounding.
5. The generated section becomes an ordinary manual section. The engine never
   knows it came from ratios, and the report records the ratios, the rounding
   applied and the resulting dimensions.
6. **"Find h_w":** for a fixed set of ratios, step h_w up through the rounded
   grid until all checks pass. This is a one-dimensional monotone search, and
   the first feasible depth is shown with its governing check. Monotonicity is
   checked rather than assumed: the search continues for N steps beyond the
   first feasible depth, and any non-monotone behaviour is reported.

## 17. Optimisation: recommendation and method

**Recommendation:** implement it, but late (Stage 6), and as **bounded
discrete enumeration**, not gradient optimisation.

Why:

- Scantlings are discrete (plate stock, increments). Gradients do not exist
  on that space, and a rounded continuous optimum may not be feasible.
- The space is small. With quick-design ratios, a family has 2–4 variables:
  (t_plate, s, h_w, ratio set). With about 10–30 candidates per variable that
  is 10³–10⁵ engine runs, which a fast engine completes in seconds.
- Exhaustive search is **transparent and provably complete within the stated
  grid**. "No feasible design exists in this grid" is a real answer.
  Stochastic or gradient methods cannot give that.
- Monotone pruning reduces cost without losing completeness. If a section
  fails on strength at a given h_w, every smaller h_w with the same ratios
  also fails. This holds only where it is verified for the check concerned;
  otherwise there is no pruning.

What it searches: the user selects variables and grids; constraints are the
engine's own checks plus user geometric and slenderness constraints. The
objective is mass per unit area (default), or mass with a user-defined
complexity penalty, for example on member count, to stop "more, lighter
members" winning on mass alone. This follows Hughes's warning about
degenerate minimum-weight solutions (R-HUGHES, **TO CONFIRM** in the
source).

Output: starting design, best design, mass change, governing constraint,
active constraints (utilisation ≥ 0.95, user-set), number of evaluations,
number feasible, a feasibility statement, and a mass-versus-max-utilisation
scatter of the feasible set (a Pareto view). The best design is then
**re-run as a normal calculation**, producing its own report. The optimiser
never reports utilisations itself (rule 8).

For more than two coupled families, use enumeration within each family in
sequence (lowest level first), then a small enumeration over the coupling
variables. State that this sequential approach can miss a global optimum.

## 18. Software architecture and technology stack

### 18.1 Options considered

| Option | Offline / secure | Testability | Graphics & equations | Packaging | Verdict |
|---|---|---|---|---|---|
| Google Sheets + Apps Script (your default) | ✘ Cloud execution; real design data would leave the secure environment | Weak (no proper unit-test runner; logic split across cells and scripts) | Charts only; no equation rendering | None needed, but needs Google access | **Reject** for the end tool. Fine for personal sketches |
| Excel + VBA | ✔ | Weak | Poor equations | Familiar | Reject: hard to verify, hard to diff |
| Python (Streamlit / PySide) | ✔ if Python is present | Strong (pytest) | Good | Python **not installed** here; secure machines may not allow it; PyInstaller bundles are large | Second choice |
| **Single-file offline web app (TypeScript)** | ✔ Runs from a local `.html` file in Edge/Chrome; no server; Content-Security-Policy forbids network access | Strong (Vitest, plus an in-browser verification page) | SVG + native MathML | **One file** to copy; nothing to install for users | **Recommended** |
| Electron / Tauri desktop | ✔ | Strong | Good | Heavy installers | Unnecessary |

### 18.2 Recommended stack

- **Language:** TypeScript in strict mode. Units are encoded in names and
  types (`_mm`, `_MPa`) with conversion at the boundary only.
- **Engine:** pure, deterministic functions, with no DOM and no I/O. The
  modules map one-to-one to `02_calculation_basis.md` sections:
  ```
  src/engine/  units  section  effectiveBreadth  plate  beam1d (closed form)
               beamGrid (direct stiffness)  geometry (rect/circle, tributary)
               loadRouting  hierarchy  checks  audits  status  record  quickDesign  search
  src/model/   input schema + validation (versioned JSON)
  src/report/  record → HTML/MathML report
  src/ui/      Preact components, SVG drawings
  tests/verification/   one file per module, IDs from 03 (V-xx); tolerance classes central
  validation/           studies & comparisons (no pass/fail); kept apart from tests
  ```
- **UI:** Preact (about 4 kB, React-like, easy for Claude Code), or plain DOM
  if you prefer zero runtime dependencies. No CSS framework is needed.
- **Build:** Vite with a single-file plugin produces
  `dist/grillage-tool.html`, with everything inlined and no CDN.
- **Tests:** Vitest. The same verification cases are also compiled into a
  `verification.html` page that runs in any browser and prints the
  verification matrix with pass/fail. That page is the evidence artefact a
  checker can rerun without Node.
- **Reports:** HTML with print CSS; PDF via the browser's "Save as PDF". No
  PDF library.
- **Persistence:** design files are user-saved JSON (versioned schema, with
  hash). Optional `localStorage` holds only UI conveniences.
- **Version control:** git, initialised before any code. The engine version
  and git hash are stamped into each report.

### 18.3 Environment facts and what they mean

Checked on this machine at Phase 0: **Node.js is not installed** and
**Python is not installed** (only the Microsoft Store stub). Only Git Bash
tools are present. Development therefore needs **Node.js LTS** installed in
your user profile; the portable zip needs no administrator rights. End users
need nothing but a browser. That is decision **D-1**.

## 19. Staged development plan

Each stage ends with: tests green, the verification matrix updated, a sample
report produced, and your review. Nothing in a later stage changes the
verified results of an earlier one without a logged reason.

| Stage | Content | Verification gate | Delivers |
|---|---|---|---|
| **0** | This proposal | Your approval | — |
| **1 Verified core: one-way stiffened panel** | Units; section properties (T, flat bar); effective breadth (5 methods); closed-form single-span beam (SS, FF, fixed–pinned; UDL, patch, point; Roark 8.1 cases 1/2 c, d, e); plate panel (Roark 11.4 1a/8a, interpolation); checks; audits; status logic; calc record; HTML report; minimal UI (type = minor bulkhead, one level) | B1–B8, B13, B14; V-S*, V-B*, V-P*, V-U*, V-R* | A usable minor-bulkhead calculator with a full report |
| **2 Hierarchy (series) + equipment loads** | Levels; reaction transfer; girder level; equipment-load routing; beam-grid solver in 1D (continuous members); Method A vs B comparison | B12a/b; V-H*, V-K1, V-K2, V-L* | Minor bulkhead with girders; deck in series form |
| **3 Circular boundary** | Chords, circular tributary areas, major-bulkhead template, short-member warnings | B11, V-C* | Major bulkhead in series form |
| **4 Same-level crossing grid** | 2D beam-grid solver; η estimate as a comparison; grid visualisation; coupled-vs-series comparison | B9, B10, V-K3…K8, V-E* | Deck grillage; crossing primaries in a major bulkhead |
| **5 Quick design + explore** | Ratio generator, rounding, "find h_w", baseline compare, sensitivity bars | V-Q* | Rapid scantling exploration |
| **6 Design search** | Bounded enumeration, pruning, Pareto view | V-O* | "Lightest practical configuration in my grid" |
| **Future** | Hogging-zone b_e; shear deflection; torsion in the grid; rotational springs; plate compression effective width and buckling checks (Faulkner Part II, MIT Lecture 11); grillage buckling (Faulkner 1973b); large-deflection plate; bulb-flat library | Each with new benchmarks | — |

Validation studies (`03_verification_and_validation.md` §8) run alongside
from Stage 2, and are not gates for software release.

**Order question for you (D-7):** I put the circular boundary (major
bulkhead, series) before the crossing grid (deck grillage), because the series
model is simpler to verify and the circle is central to your problem. Swap
them if deck grillages are the more pressing need.

## 20. Requirements I believe are unnecessary, contradictory or likely to produce a poor tool

1. **"η = K/ΣK … preferred where the physical arrangement warrants it."** It
   is unconservative for central members (§4.1). Keep it as a labelled
   estimate only.
2. **"The simple method … can also provide a conservative or bounding
   comparison."** Not guaranteed for two-way grillages (§4.1). Calling it
   conservative would itself be a false claim.
3. **"Not three skins" vs "cleanest model without duplication."** These pull
   in opposite directions if read literally. They are reconciled by putting
   the difference in *topology data* (§5.3), not in separate code paths.
   Separate code per type would triple the verification burden for no physical
   gain.
4. **"Multiple-of-thickness" effective breadth.** Faulkner calls it a
   confusion. Offer it only as a labelled legacy or user convention, never as
   a default.
5. **Mathcad-style output "for each important calculation."** Repeating it
   for 40 near-identical members would hide the important steps. Show one
   representative member per family in full and table the rest (§14).
6. **Google Sheets as the default platform.** It conflicts with offline and
   secure use, and with testability (§18).
7. **Optimisation to "lowest weight"** without practicality constraints tends
   to produce degenerate designs, such as very thin webs or many tiny
   stiffeners. Hence mandatory slenderness and minimum-dimension constraints
   and an optional complexity penalty (§17).
8. **The check "compatible members have compatible displacement"** is
   circular unless computed independently (§4.6).
9. **(v0)** "Exact interpolation" of Roark tables is not achievable, and 200
   stations is not a sound basis for extremes (`research_notes.md` §5, §7).

## 21. Important requirements that are missing

1. **Pressure side and load reversal.** Which face the pressure acts on
   determines whether the plating is in compression at midspan (Faulkner
   PDF p. 14 exception (b)). Bulkheads usually need checking for pressure from
   either side.
2. **Load cases.** For example test pressure, operating pressure plus
   equipment, and equipment with shock factor, with an envelope of
   utilisations. V1 could support named load cases run one at a time.
3. **Compression and stability warnings** in place of buckling checks: web
   h_w/t_w, flange b_f/t_f, and plate b/t limits (user-defined). Warn when
   plate compressive stress exceeds a user fraction of the elastic plate
   buckling stress.
4. **Net vs gross scantlings** (corrosion or fabrication allowances), even if
   only as a user deduction.
5. **Span definition with brackets** (effective span) as an explicit input.
6. **Connections.** Report end shear and reactions at every level for
   connection design, even though the connections are not checked.
7. **Material per level** (different grades for primaries).
8. **Configuration control.** Input-file versioning, engine version and hash
   in reports, checked-by fields, and a change log of calculation-basis
   amendments.
9. **Transcribed reference data control.** Every table value typed in from
   Roark or T&W-K needs an independent second transcription check, because a
   typo there passes every T0 test (03, V-P0).
10. **Openings** (at least a "no significant openings" assumption stated in
    the report).
11. **Display precision rules** to avoid false precision (§14).
12. **A defined response to out-of-range inputs** (warn vs invalid). See
    `02_calculation_basis.md` §G.
13. **Security:** no network access at runtime (CSP), no telemetry, and
    design files kept under the user's control.

---

## Appendix A: ideas from the superseded v0 spec

| v0 idea | Decision | Reason |
|---|---|---|
| Zero-backend single-file offline HTML app | **Accept** | Matches the security and packaging needs (§18) |
| Engine separate from UI, pure functions, citations | **Accept**, strengthened | Citations live in the equation register (02); code comments carry EQ IDs, not free-text citations that can drift |
| Tailwind CSS | Reject | Unnecessary dependency for a small UI |
| HP bulb-flat library | **Defer** | Needs licensed dimensional data (EN 10067, R-EN10067) and a property model for the bulb; T and flat bar first |
| Inverted angles | Defer to Stage 5+ | Unsymmetric section: bending about non-principal axes needs care |
| "Faulkner's effective width equation" for lateral load | **Reject as stated** | Part II (compression) was conflated with Part I (shear lag); use Part I (§4.3) |
| Exact interpolation of Roark Table 11.4 | Adapt | Interpolate with a stated method and an error estimate; verify against series (03) |
| Clamped–clamped and SS only | Adapt | Add fixed–pinned; later rotational springs |
| Point and patch loads with amplification factors | **Accept** | P-14; routing per target (A-11) |
| 200 stations | Adapt | Plotting only; extremes analytic |
| Checks: plate bending, flange, plate side, web shear, deflection L/250 | **Accept**, with the deflection limit as a user criterion (no default) | A-08 |
| Utilisation cards, cross-section SVG, SFD/BMD | **Accept** | §12–13 |
| Export audit sheet | **Accept**, expanded | §14 |
| 3 benchmarks only, "100% pass" | Reject | Replaced by the verification matrix in 03 |
