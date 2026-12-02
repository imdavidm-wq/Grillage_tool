# 02 Calculation Basis (proposed)

> **Revised 2026-11-25:** see `04_revisions_after_review.md` (Addendum B delivery and save/load, status qualifier D-A, coupled Method B from Stage 2 D-B, thinned Stage 1 D-C, review corrections). Where they differ, 04 governs.

**Phase 0 · for approval · 2026-11-25.** Once approved, the rows in §K become
Part B of `references/reference_register.md`. The "implementation" and "test"
columns are filled in during the build.

## How to read this document

Each equation or method has an ID (`EQ-xx`, audits `AUD-xx`, warnings
`EQ-Wx`, numerical `EQ-Nx`) and exactly one category:

| Tag | Category | Meaning |
|---|---|---|
| **REF** | Referenced equation | Directly supported by a supplied source, at the location given |
| **DER** | Derived equation | Algebraically derived from referenced theory; derivation shown here |
| **IDL** | Engineering idealisation | A simplification adopted for this tool; no source "states" it |
| **USR** | User-defined criterion | An allowable, limit or sizing rule the user supplies |
| **NUM** | Software / numerical method | An implementation choice, not a physical law |

**Location key.** "✔ image" means the page was rendered and read as an image
in Phase 0. "✔ text" means it was read via the PDF text layer only. **TO
CONFIRM** means the source was not read. Page offsets in the files held:
**Roark (7th ed., 2002): PDF p. = printed p. + 6. T&W-K (2nd ed., 1959): PDF
p. = printed p. + 12. Udoeyo: PDF p. = printed p. − 1.**

> **Edition note.** The Roark copy in `references/core_mechanics/` is the
> **7th edition** (Young & Budynas, McGraw-Hill, 2002, ISBN 0-07-072542-X),
> not the 8th assumed in the register. In the 7th edition, Table 8.1 case
> suffixes are as the register states (d = both ends fixed, e = both simply
> supported), and Table 11.4 cases 1a and 8a are as stated.

---

## A. Conventions

| ID | Item | Proposal | Cat. |
|---|---|---|---|
| CV-1 | Units | Internal N, mm, MPa, kg. Inputs can be entered in kPa (pressure) and are converted once at the boundary | NUM |
| CV-2 | Coordinates | Member local x from end A (left/bottom); plan X, Y from the boundary origin (rectangle corner or circle centre) | NUM |
| CV-3 | Sign convention | Load positive toward the stiffener side when "pressure on plate side" is selected; sagging moment positive (plate-side fibre in compression for plate-side pressure); reactions reported as positive magnitudes. Same convention as the seed cases. Roark's own convention (upward deflection and reactions positive; Table 8.1 notation, printed p. 189) is mapped explicitly in code and tests | NUM |
| CV-4 | Section datum | Plate outer face (the face away from the stiffener), as in B6 | NUM |
| CV-5 | Display | 4 s.f. intermediates, 3 s.f. verdict values; internal IEEE double | NUM |

## B. Section properties and effective breadth

| ID | Equation | Cat. | Source & location | Notes |
|---|---|---|---|---|
| EQ-01 | Component areas A_i = b_i t_i; centroids y_i from datum; ȳ = ΣA_i y_i / ΣA_i | REF | Elementary statics; first moment of area. MIT 2.080J Lecture 7, Eq. (7.66) (Q = ∫z dA = 0 defines the bending axis), PDF p. 111 ✔ text. Roark 7th Ch. 2 / Table A.1 **TO CONFIRM** | Rectangular components only in V1 (plate, web, flange) |
| EQ-02 | I_NA = Σ(I_i,own + A_i (y_i − ȳ)²), with I_i,own = b_i t_i³/12 | REF | Parallel-axis theorem. Roark 7th Appendix A / Table A.1 **TO CONFIRM**; any mechanics text | B6 verified by strip integration at set-up |
| EQ-03 | Z_fibre = I_NA / \|y_fibre − ȳ\| for fibres: plate outer face, plate mid-thickness, flange outer face | REF | Beam bending σ = Mc/I. Roark 7th §8.1 **TO CONFIRM** printed page | The fibre is always named in the report. If the NA lies within the plate thickness, the plate-face Z becomes very large or undefined: handled by EQ-W9 |
| EQ-04 | Shear area A_v = h_w · t_w (clear web depth) | IDL | Convention choice; alternatives (depth including half the flange and plate thicknesses; VQ/It peak) listed in the report | Megson thin-walled shear **TO CONFIRM** |
| EQ-05 | Mass per length m = ρ ΣA_i (with and without attached plate); plate mass = ρ t A_panel (not double-counted) | DER | Definition | Report says which mass is used in totals: plate once + stiffeners only |
| EQ-06 | Plate flexural rigidity D = E t³ / (12(1 − ν²)) | REF | T&W-K Notation (printed p. xiii, PDF p. 11 ✔ image) and Ch. 1; MIT Recitation 5 | Used for plate checks and EQ-21 |
| EQ-10 | b_e = s (full tributary breadth) | IDL | — | Upper bound on attached plate |
| EQ-11 | b_e = user value (≤ s unless explicitly allowed) | USR | — | |
| EQ-12 | **Faulkner shear-lag breadth:** b_e/s = 1.1 / (1 + 2 (s/C_L)²), then b_e = min(b_e, s) | REF (formula) + IDL (cap, C_L choice) | Faulkner 1973, Part I, **Eq. (1), PDF p. 11 ✔ image** (printed as b_e = 1.1/(1+2(B/CL)²); read as the ratio b_e/b, resolution R-002); Fig. 2, PDF p. 12. Described there as an algebraic approximation for **uniform loading on multiple stiffeners**; effective breadth "does not depend upon thickness" | Cap at 1.0 is an idealisation (R-003). **Reference disagreement:** Roark 7th §8.12 table (printed p. 174, PDF p. 180 ✔ image), case 2e (SS, uniform), gives b′/b = 0.830 at l/b = 3 and 0.897 at l/b = 4; Faulkner Eq. (1) at the same ratios gives 0.900 and 0.978 (Roark about 8% lower; corrected after review M5). Roark's b is "actual net width of the flange (or clear distance between webs…)" (printed p. 173 ✔ text), with values from Hildebrand & Reissner for G/E = 0.375 and a stated web/cover inertia ratio (printed p. 175 ✔ text). The two describe different idealised configurations, and the tool must not mix them silently. Proposal: Faulkner for multi-stiffener plating; Roark not offered in V1 |
| EQ-13 | C_L from the boundary condition: SS uniform load → C_L = L; fixed–fixed uniform load, sagging region → C_L = L/√3 | DER | From the moment diagram M(x) = w(6Lx − 6x² − L²)/12 for the FF beam (Roark 7th Table 8.1 case 2d, printed p. 193 ✔ image, M_A = −wl²/12, max +M = wl²/24). Zeros at x = L/2 ± L/(2√3), so C_L = L/√3 (B3) | Point loads and patches: C_L is taken from the uniform-load case (idealisation, following Schade's argument summarised by Faulkner PDF p. 13 ✔ text that concentrated loads spread). Hogging regions: Roark printed p. 175 ✔ text says end-section shear lag in fixed beams is "the same as for a cantilever of span equal to the distance from the point of inflection to the adjacent end". Deferred to a later stage |
| EQ-14 | b_e = s/2 (Clarkson, single skins) | REF (as a recommendation) | Faulkner 1973 **PDF p. 14 ✔ image**: Clarkson recommended half the stiffener spacing for single-skin structures; design stress fairly insensitive to b_e; "10–20 percent accuracy is probably the best that can be achieved" | Faulkner's exception (b) on the same page drives EQ-W2 |
| EQ-15 | b_e = k · t (legacy) | USR | Labelled "legacy convention". Faulkner PDF p. 11 footnote ("the old 30t confusion") ✔ image | Never a default |

## C. Load sharing between crossing members at the same level

### EQ-20: brief's pressure-sharing fraction (Rankine–Grashof) · DER from IDL

**Idealisation:** family *i* carries a *uniform* fraction η_i of p over its
whole length, as a single beam with end-condition coefficient C_i
(δ = C w L⁴/EI; C = 5/384 SS, 1/384 FF from Roark 7th Table 8.1 case 2e and
2d, printed p. 193 ✔ image).

**Derivation:**
δ_i = C_i (η_i p s_i) L_i⁴ / (E_i I_i) = η_i p / K_i, with K_i = E_i I_i / (C_i s_i L_i⁴).
Compatibility at one point: δ_1 = δ_2 = δ, so η_i = K_i δ / p. Equilibrium:
Σ η_i = 1, so δ = p / ΣK and **η_i = K_i / ΣK**. ∎

**Status in the tool:** "Rankine–Grashof quick estimate" (IDL). It is shown as a
comparison beside the grid solution, never as the acceptance basis, and never
labelled conservative. Benchmark: B10.

### EQ-21: what η = K/ΣK actually represents · DER

**Referenced basis.** T&W-K §87 (printed p. 369, PDF p. 381 ✔ image): a grid
of two systems of parallel beams, spacing a₁ and b₁, rigidly connected, is
treated as an orthotropic plate with D_x = B₁/b₁, D_y = B₂/a₁ (Eq. (a)), and,
including beam torsion C₁, C₂, obeys Eq. (215) (printed p. 370, PDF p. 382 ✔
image):

  (B₁/b₁) ∂⁴w/∂x⁴ + (C₁/b₁ + C₂/a₁) ∂⁴w/∂x²∂y² + (B₂/a₁) ∂⁴w/∂y⁴ = q.

For simply supported edges, §88 gives the Navier solution (printed p. 372,
PDF p. 384 ✔ image, Eq. (c)):

  w = (16q₀/π⁶) Σ Σ sin(mπx/a) sin(nπy/b) / [mn (m⁴D_x/a⁴ + 2m²n²H/(a²b²) + n⁴D_y/b⁴)],  m, n odd.

**Derivation (this proposal), torsion neglected (H = 0).** Expand the uniform
load as q = Σ q_mn sin sin with q_mn = 16q₀/(π² mn). The portion carried by
the x-family in harmonic (m, n) is D_x ∂⁴w/∂x⁴ = q_mn · r_mn, where

  r_mn = (m⁴D_x/a⁴) / (m⁴D_x/a⁴ + n⁴D_y/b⁴).

For m = n = 1, with D_x/a⁴ = E I₁/(s₁ L₁⁴):

  r₁₁ = [E I₁/(s₁L₁⁴)] / [E I₁/(s₁L₁⁴) + E I₂/(s₂L₂⁴)] = η₁ (EQ-20 with C₁ = C₂). ∎

The **global** fraction of the total load carried by the x-family is the
area integral of the harmonic loads:

  f_x = Σ_m Σ_n [64/(π⁴ m² n²)] · r_mn,  m, n odd,

where the weights sum to 1 (since Σ_odd 1/m² = π²/8), and the fundamental
weight is 64/π⁴ = 0.657.

**Interpretation.** η = K/ΣK is the exact split of the *fundamental
harmonic* of a torsion-free, simply supported orthotropic grid, and only of
that harmonic. It carries no information about *where* in the panel a member
sits. With C₁ ≠ C₂ (mixed boundary conditions) the formula has no
corresponding orthotropic-plate result and is heuristic.

**Phase 0 numerical evidence** (E = 200 000 MPa, I = 1×10⁷ mm⁴ both
families, s = 600 mm both, p = 0.1 MPa, all SS; series to m, n ≤ 401;
code checked against T&W-K Table 8, isotropic square 0.004062 vs tabulated
0.00406):

| Case (a × b) | Quantity | η method (EQ-20) | Orthotropic, H = 0 (EQ-21) | Discrete grid (EQ-22) |
|---|---|---|---|---|
| 2000 × 2000 | centre-member moment | 1.50×10⁷ N·mm | 1.85×10⁷ | — |
| 2000 × 2000 | centre deflection | 3.13 mm | 3.94 mm | — |
| 2000 × 3000 (B10a) | short-span member moment at panel centre | 2.51×10⁷ N·mm | 3.12×10⁷ | 3.17×10⁷ |
| 2000 × 3000 | global share to long-span family | 0.165 | ≈ 0.27 | 0.24 |
| 2000 × 3000 | centre deflection | 5.22 mm | 6.50 mm | 6.57 mm |

For comparison, the one-way value with the short-span family carrying 100%
is 3.0×10⁷ N·mm, and its deflection 6.25 mm. **Both the η method and the
one-way method underestimate the central member in a torsion-free grid.**
The mean deflection over the panel *does* fall monotonically as D_y
increases (computed: 4.00 → 2.73 mm for D_y/D_x 0 → 1), as the energy
theorem requires. Only the *local* centre values rise. These Phase 0 numbers
come from throwaway calculations (not saved in the project). They are
proposed as benchmarks only after independent re-derivation (see
03_verification_and_validation.md, V-K4/V-K5).

### EQ-22: discrete crossing-beam compatibility (recommended same-level method) · REF (method) + IDL (model)

**Method (REF):** force method / consistent deformations: unknown
intersection forces X_ij are found from equal deflection of the two members
at every intersection (Udoeyo 2020 Ch. 10, printed p. 284 on, PDF p. 283 ✔
text, especially §10.3). The member flexibility terms are standard single-span
influence coefficients (Roark 7th Table 8.1 case 1e, printed p. 190, PDF
p. 196 ✔ image, for SS; case 1d for FF). Classical grillage application:
Clarkson 1965 **TO CONFIRM** (book not held).

**Idealisations (IDL):** members are Euler–Bernoulli beams connected at
points; torsion is neglected (P-06); pressure goes to the closer-spaced family
by tributary strips (P-05); member ends are SS or fixed at rigid supports.

**Implementation (NUM):** the same system is assembled by the direct
stiffness method (EQ-23), which handles any boundary condition, continuous
members and point loads uniformly. The force method is kept as an
independent verification route (V-K3, V-K4).

### EQ-23: beam element stiffness, 2 DOF per node (w, θ); grid 3 DOF (w, θx, θy) · DER

Member end actions follow from the slope-deflection equations (Udoeyo
§11.3, printed p. 320 on ✔ text in contents; derivation pages **TO
CONFIRM**): M_AB = (2EI/L)(2θ_A + θ_B − 3ψ) + FEM_AB, with chord rotation
ψ = Δ/L. Writing the shears from member equilibrium gives the standard 4×4
Euler–Bernoulli stiffness matrix [12, 6L, −12, 6L; 6L, 4L², −6L, 2L²; …]·EI/L³.
Distributed loads enter as fixed-end actions (Roark 7th Table 8.1 case 2d,
printed p. 193 ✔ image). Internal M(x), V(x), δ(x) within an element are
recovered by superposing the end actions and the closed-form element load
solution, so results are **exact** for Euler–Bernoulli beams (no
discretisation error at or between nodes). A matrix structural analysis text
is not in the folder; suggested addition: McGuire, Gallagher & Ziemian,
*Matrix Structural Analysis*, 2nd ed. (2000), **TO CONFIRM** availability and
licence.

Torsion (GJ, 3rd DOF) is assembled but set to zero in V1, which keeps a later
upgrade open.

## D. One-way members, loads and transfer between levels

| ID | Equation | Cat. | Source & location | Notes |
|---|---|---|---|---|
| EQ-16 | Line load w = p · s_trib; edge strips (half-spacing beyond the outer members) go directly to the boundary | IDL | Tributary-width idealisation (B1, B12) | Ignores two-way plate action near supports |
| EQ-17 | Point load W at a on span l: R, M, θ, y for end conditions **1c** (SS–fixed), **1d** (fixed–fixed), **1e** (SS–SS) | REF | **Roark 7th Table 8.1, cases 1c/1d/1e, printed p. 190, PDF p. 196 ✔ image.** E.g. 1d: R_A = (W/l³)(l−a)²(l+2a), M_A = −(Wa/l²)(l−a)², max y = −2W(l−a)²a³/(3EI(l+2a)²) at x = 2al/(l+2a) for a > l/2. Second source: AWC DA6 figures (register) | Fixed–SS: the tool orients the member so that 1c applies, i.e. SS left, fixed right. B4 max deflection (0.1125 mm at x = 800) reproduces case 1d with a mirrored a |
| EQ-18 | Distributed load (uniform or linearly varying) from a to the right end: cases **2c, 2d, 2e** | REF | **Roark 7th Table 8.1 cases 2d/2e, printed p. 193, PDF p. 199 ✔ image**; case 2c printed p. 192, PDF p. 198 ✔ text | 2e with a = 0, w_l = w_a: R = wl/2, max M = wl²/8, max y = 5wl⁴/(384EI) (B2). 2d: M_end = −wl²/12, max +M = wl²/24, max y = wl⁴/(384EI) (B3) |
| EQ-19 | Patch x₁–x₂ = case 2(a = x₁) − case 2(a = x₂); multiple loads by superposition | DER | Linear superposition of EQ-18 | Second, independent route: direct integration (V-B6) |
| EQ-24 | Two-span and multi-span continuous members | REF (method) | Solved by EQ-23. Reference values: three-moment equation (Roark 7th §8.3, **TO CONFIRM** page); moment distribution (Udoeyo Ch. 12, printed p. 352); continuous-beam figures in AWC DA6 | B12b: 3/8 wℓ, 10/8 wℓ |
| EQ-25 | Reaction transfer: the reaction of a level-k member at an intersection with a level-(k+1) member is applied to that member as an equal and opposite point load at the same plan position | REF (statics) + IDL (rigid support P-07, no offset P-08) | Newton's third law | AUD-02/03 |
| EQ-26 | Equipment-load routing. Targets: (a) plate: patch converted to pressure on the plate under the footprint, then routed as pressure; (b) members under footprint: the load is split between the members whose tributary strips the footprint overlaps, in proportion to overlap area; (c) stool/foundation: the user names the members and the split (default equal); (d) named girder: applied directly as a point or patch load. Amplification factor applied once at input | IDL + USR (factor) | — | Every route is audited for conservation (AUD-04) |

## E. Plate panel between stiffeners

| ID | Equation | Cat. | Source & location | Notes |
|---|---|---|---|---|
| EQ-35 | All edges SS, uniform q: σ_max = β q b²/t² (at centre), y_max = α q b⁴/(E t³), R_max = γ q b. a = long side, b = short side, ν = 0.3 | REF | **Roark 7th Table 11.4 case 1a, printed p. 502, PDF p. 508 ✔ image.** Tabulated a/b = 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 3.0, 4.0, 5.0, ∞; e.g. a/b = 1: β = 0.2874, α = 0.0444; a/b = 2: β = 0.6102, α = 0.1110; ∞: β = 0.7500, α = 0.1421 | Cross-check: T&W-K Table 8 (printed p. 120, PDF p. 132 ✔ image): b/a = 2.0 → w = 0.01013 qa⁴/D, which converts to α = 12(1−ν²)·0.01013 = 0.1106. **Roark's 0.1110 is 0.36% higher**: a table-to-table difference, within T1 |
| EQ-36 | All edges fixed, uniform q: σ = −β₁ q b²/t² at the centre of the long edge; σ = β₂ q b²/t² at the centre; y_max = α q b⁴/(E t³) | REF | **Roark 7th Table 11.4 case 8a, printed p. 508, PDF p. 514 ✔ image.** a/b = 1.0 … 2.0, ∞: β₁ = 0.3078 … 0.4974, 0.5000; β₂ = 0.1386 … 0.2472, 0.2500; α = 0.0138 … 0.0277, 0.0284 | Cross-check: T&W-K Table 35 (printed p. 202, PDF p. 214 ✔ image): b/a = 1.0: 0.00126, −0.0513, 0.0231; b/a = 2.0: 0.00254, −0.0829, 0.0412, the values the seed set quotes |
| EQ-37 | Coefficients between tabulated a/b rows: linear interpolation in a/b; a/b > 5 (1a) or > 2 (8a) uses a documented rule (linear toward ∞ in the variable b/a). The report states that interpolation was used and the bracketing rows | NUM | — | Interpolation error is verified against series / FD values at intermediate a/b (V-P5) |
| EQ-38 | Long-panel limit: strip with SS edges (M = qb²/8, β = 0.75) or fixed edges (M = qb²/12, β = 0.5) | DER | Beam strip; consistent with the ∞ columns of Roark 1a/8a ✔ image; T&W-K printed p. 120 ✔ image: "for b/a > 3 the calculations for a plate can be replaced by those for a strip without substantial error" | |
| EQ-39 | Navier double series for the SS plate (verification only, not in the engine) | REF | T&W-K Ch. 5 §28 (printed p. 108 on; contents ✔ image); §88 Eq. (c) with D_x = D_y = H = D | Used in tests only |
| P-10 | Interior panel edge condition at stiffener lines = clamped (default); SS selectable | IDL | Symmetry of continuous, equally loaded panels (`research_notes.md` §4); MIT 2.080J Lecture 7 PDF p. 110 ✔ text: heavy, sparse stiffeners act as "an almost rigid clamped support to the plate" | End panels and unequal spacing get less restraint, so an SS sensitivity value is reported |

## F. Audits (run on every calculation) and status logic

Any audit failure gives **CALCULATION INVALID**. All tolerances are relative
to the stated reference quantity. Their values are NUM choices, justified in
03 §6.

| ID | Audit | Tolerance |
|---|---|---|
| AUD-01 | Global: Σ applied (pressure × area + equipment) = Σ boundary reactions + Σ direct-to-boundary strips | 1e-9 · ΣP |
| AUD-02 | Per level: Σ load received = Σ reactions delivered (up + boundary) | 1e-9 · Σ level load |
| AUD-03 | Per member: ΣF = 0 and ΣM about end A = 0 | 1e-9 · (ΣP, ΣP·L) |
| AUD-04 | Load routing: Σ tributary areas = boundary area (rectangle: L_x L_y; circle: πR²); each equipment load fully distributed | 1e-9 · area |
| AUD-05 | **Independent compatibility:** at every grid intersection, the deflection of each member is recomputed from that member's own loads and end actions with EQ-17/18 (closed form, not the solver) and compared | 1e-6 · max \|δ\| |
| AUD-06 | Solver residual ‖K d − F‖ / ‖F‖ | 1e-9 |
| AUD-07 | Load fractions (when η is shown): Σ η = 1 | 1e-12 |
| AUD-08 | Finite and physical: no NaN/∞; A, I, Z > 0; spans > 0 | exact |
| AUD-09 | Section properties by two routes: datum at plate face and datum at flange face give the same I_NA | 1e-9 |
| AUD-10 | Report/record consistency: every number in the report is read from the record (enforced by construction; tested by V-R1) | exact |

**Status logic (NUM):**
`INPUT ERROR` (validation, §G) → else `CALCULATION INVALID` (any AUD fails;
the failing audits are listed with residuals) → else `PASS` if every check
has U ≤ 1.0, `FAIL` otherwise. Applicability warnings add the qualifier "OUTSIDE VALIDATED RANGE" (D-A, 04 §3); informational warnings are
listed beside it.

## G. Input validation and warnings

**Input errors (controlled, no numbers produced):** the B14 list, plus:
unsupported member (mechanism, detected as a singular stiffness matrix with a
named member); NA-dependent fibre undefined; load outside the boundary;
duplicate member positions; levels that do not connect to a boundary;
non-numeric or blank values.

| ID | Warning | Trigger (default thresholds are **placeholders** for your approval) | Cat. | Basis |
|---|---|---|---|---|
| EQ-W1 | Plate outside small-deflection range | δ_plate / t > 0.5 | IDL (threshold) | Roark 7th §11.11, printed p. 448, PDF p. 454 ✔ text: "When the deflection becomes larger than about one-half the thickness … the middle surface becomes appreciably strained" |
| EQ-W2 | Plating in compression may need effective-width treatment | plate-fibre compressive σ > 0.75 · σ_cr, with σ_cr = k π² E (t/b)² / (12(1−ν²)), k = 4 (SS long plate) | REF (0.75 rule; formula) | Faulkner PDF p. 14 ✔ image, exception (b); σ_cr: MIT 2.080J Lecture 11 (PDF p. 165 on), equation location **TO CONFIRM**; T&W-K is a plates-in-bending text and does not cover buckling (Timoshenko & Gere, *Theory of Elastic Stability*, not held) |
| EQ-W3 | Shear deformation may matter | L/h < 10 (placeholder) | IDL | Roark 7th §8.10, printed p. 166, PDF p. 172 ✔ text: "deflection due to shear may not be negligible" for small span/depth; gives a unit-load formula with form factor F, valid for span/depth ≥ 3 |
| EQ-W4 | Supporting level not effectively rigid | Support-flexibility ratio ρ_s = δ_support at intersection / δ_member,max (own span) > 0.2 (placeholder) | IDL | P-07 |
| EQ-W5 | Effective breadth capped | Faulkner value > s | IDL | R-003 |
| EQ-W6 | Short chord / deep member near the circular boundary | c / h < 10 or c < 2 s (placeholders) | IDL | §I |
| EQ-W7 | η estimate with mixed boundary conditions | C₁ ≠ C₂ | DER | EQ-21 interpretation |
| EQ-W8 | User slenderness limits exceeded (h_w/t_w, b_f/t_f, b/t) | user values | USR | Instead of buckling checks |
| EQ-W9 | NA within the plate thickness | ȳ < t | NUM | Plate-face Z is meaningless; σ is reported from M·c/I directly |
| EQ-W10 | Interpolated plate coefficient | a/b between table rows | NUM | Informational |

## H. Checks and criteria

| ID | Check | Cat. | Notes |
|---|---|---|---|
| EQ-40 | σ_fibre = M / Z_fibre at plate fibre and flange fibre, at every critical section (supports, load points, zero-shear points) | REF (beam theory, EQ-03) | Signed: tension or compression shown |
| EQ-41 | τ_web = V / A_v | IDL (average shear, EQ-04) | |
| EQ-42 | Allowables: σ_allow = f_b · σy; τ_allow = f_s · σy/√3; σ_plate,allow = f_p · σy | USR | f_b, f_s, f_p are **user placeholders** with no default. √3 is the von Mises shear-yield relation, source **TO CONFIRM** (Roark 7th Ch. 3 or any mechanics text) |
| EQ-43 | Deflection: δ_max ≤ L / n_member; δ_plate ≤ b / n_plate (or ≤ k·t) | USR | v0's L/250 is an example only |
| EQ-44 | U = demand / capacity; governing = max U, ties broken by a fixed check order | NUM | |
| EQ-45 | Combined plate stress at a stiffener line: report (i) plate local edge bending σ (EQ-36, β₁) and (ii) stiffener plate-fibre σ separately; optionally (iii) their algebraic sum as a user-selected conservative combination | IDL / USR | They act in perpendicular directions; a simple sum is a conservative idealisation, not mechanics. Decision D-5 |

## I. Geometry (circular boundary)

| ID | Equation | Cat. | Notes |
|---|---|---|---|
| EQ-30 | Chord c(d) = 2√(R² − d²), \|d\| < R | DER (Pythagoras) | B11; d ≥ R → member excluded with a message (not NaN) |
| EQ-31 | Area of a strip of the circle between offsets d₁ < d₂: A = F(d₂) − F(d₁), with F(d) = d√(R²−d²) + R² arcsin(d/R) | DER (∫ c(d) dd) | Gives the exact tributary area per member, and AUD-04 closure = πR² |
| EQ-32 | Members of a family supported between higher-level members or the boundary: span segments from line–line and line–circle intersections | DER | |
| IDL | The hull is a rigid line support; each member's end at the hull is SS or fixed (user) | IDL | Limitation 1 in 01 §8 |
| EQ-33 | Line load on a stiffener: the pressure on its strip (EQ-31) spread uniformly along its chord, w = p·A/c = p·b̄. For a rectangle b̄ = s (EQ-16) | IDL | Added at Stage 3. Chosen so that Σ member loads + outer segments = p·πR² exactly (AUD-01/AUD-04 close against the real plating load). Strip = half-way to the neighbouring stiffener, or half-way to the circle at \|x\| = R for the outer stiffeners; plating outboard of that goes straight to the hull. Nominal b (not b̄) is used for effective breadth. Alternative considered: w = p·s over the chord (not conservative or unconservative consistently; up to ~1% load error per strip and does not close against p·πR²) |
| P-18 | Members on a circular boundary are straight chords ending at the hull (rigid line support, P-09) | IDL | Stage 3 |
| P-19 | Load routing EQ-33 | IDL | Stage 3 |
| P-20 | Plate panels next to the hull are checked as rectangles: bay width on the centre line (the widest point) × segment of the longer bounding stiffener | IDL | Stage 3; informational warning EQ-W14 |

Warnings added at Stage 3: **EQ-W6** implemented as specified (applicability; for girders the
"spacing" is the girder plate breadth); **EQ-W14** (informational) non-rectangular panels idealised
(P-20); **EQ-W15** (informational) a girder crossed by no stiffener. Geometry refused with a
controlled INPUT ERROR: \|y\| ≥ R for a girder; a girder within 1 mm (NUM) of a stiffener end;
footprints outside the circle or beyond the ends of a stiffener they load.

**Transverse stiffeners (added 2026-11-26 at the engineering lead's request).** A third member
family, parallel to the girders and crossing the (vertical) stiffeners, available for both
boundaries. Each bay between girders, or a girder and the boundary, is divided equally at a spacing
no larger than the input value. Continuous over the stiffeners, or intercostal (hinged at each).

| ID | Idealisation | Cat. | Notes |
|---|---|---|---|
| P-21 | Plating spans to the transverses (normally when they are the closer-spaced family, P-05). Pressure strips run across y between all parallel plate supports, so the girders take the pressure on their own strips too. Method A: plating → transverses → stiffeners → girders → boundary, each level on rigid supports at the next (EQ-25) | IDL | Three-level series path (V-H3) |
| P-22 | Plating spans to the stiffeners. Transverses carry no pressure; they share load only in Method B (coupled grid). Method A ignores them, i.e. it is the one-way independent check of the brief | IDL | Informational warning EQ-W17 |
| — | Attached-plate breadth of a horizontal member = half-way to the neighbouring parallel members (girders and transverses) or the boundary. Adding transverses therefore reduces a girder's attached breadth | IDL | Plating is not counted twice |
| — | Plate-compression warning EQ-W2 uses the short side of the plate panels, min(stiffener spacing, transverse spacing) | IDL | Unchanged when there are no transverses |

Method B couples all families in one torsion-free grid (EQ-22/23). AUD-05 now re-solves every
member without hinges in closed form with its solved intersection forces; AUD-02 checks each family
(own loads = to boundary + to other members) and node equilibrium at every intersection.
**EQ-W16** (informational): a crossing within 1 mm (NUM) of a member end at the boundary is treated
as both members ending at the boundary there, rather than refused, because transverse positions are
generated and cannot be nudged by the user.

**Load path by stiffness (added 2026-11-30 at the engineering lead's request, schema v5).** Method A
no longer assumes a hierarchy by member type. The type-fixed order is kept as "declared" so that
pre-v5 projects reproduce their results.

| ID | Idealisation | Cat. | Notes |
|---|---|---|---|
| P-23 | plateSpansTo = auto: the plating spans to the closer-spaced family (the short side of the plate bay, which carries most of the load of a long panel); a tie goes to the stiffeners. Transverse pitch = the largest actual bay after equal division | IDL | Default for new projects |
| P-24 | Method A order by stiffness: where families cross, the softer is supported by the stiffer, each level on rigid supports (P-07). Family stiffness EQ-27. A stiffener hinged at the girders, or an intercostal transverse, must be supported at that crossing, which can override the ranking (closest order to it that satisfies the connections) | IDL | Default; EQ-W18 (informational) when the order departs from the ranking, or the declared order disagrees with it |
| P-25 | A stiffener spacing that leaves an edge bay below 10% of the spacing (rectangle) is an input error, with the equal-bay spacing suggested. Not snapped silently (standing rule 6) | USR (threshold) | Found by V-SG1 (R-006). Circle: short outer chords are covered by EQ-W6 |

| ID | Equation | Cat. | Source | Notes |
|---|---|---|---|---|
| EQ-27 | Family stiffness k = c·EI/L³ of the family's longest member, c = 48 (simply supported ends) or 192 (fixed ends); I with b_e from the uniform-load C_L (EQ-13) | DER from IDL | Mid-span point-load deflections PL³/48EI, PL³/192EI (Roark 7th Table 8.1 point-load cases, EQ-17) | A proxy for which family attracts the load at a crossing; Method B needs no order |

Warning added in feedback round 1: **EQ-W19** (applicability) a member's effective breadth exceeds the
plating available to it (half-way to its parallel neighbours), so neighbouring plating would be counted
twice. Only a user b_e on a girder or transverse can do this (Faulkner is capped, EQ-12; stiffener user
values are validated). The cross-section tab draws b_e against the neighbours to make this visible.

**Stage 4: crossing primaries (implemented 2026-11-30).** A fourth member family, vertical primary
girders (bulkhead web frames; deck longitudinal girders), at user x positions, crossing the horizontal
girders and the transverses. Schema v6 (`vgirders`, v5 migration adds none).

| ID | Idealisation | Cat. | Notes |
|---|---|---|---|
| P-26 | Method A: series down to the primaries, then horizontal and vertical girders crossing at the same level are solved together as one grid (direct stiffness, EQ-22/23) on the boundary, with the loads received from the level below; lower levels sit on rigid supports (P-07). The joint level is placed at the stiffer of the two primary families in the stiffness order (P-24). Crossings between primaries are continuous (both connected); no hinge option | IDL | 01:328–332 "Series L1→L2; CrossingGrid at L3"; decided by the engineering lead 2026-11-30 |
| — | A vertical girder on a stiffener line (within 1 mm, NUM) replaces that stiffener; stiffeners are renumbered. A vertical girder between 1 mm and 10% of the spacing from a stiffener is an input error (narrow bay, as P-25) | IDL / USR | Warning **EQ-W20** (informational) |
| — | Transverse stiffeners are placed bay by bay: n = ⌈bay/spacing⌉ − 1 at equal pitch; a bay no longer than the maximum spacing gets none | IDL | Warning **EQ-W21** (informational, feedback round 2) |
| — | Plate panels: bays between all adjacent vertical members (stiffeners and vertical girders) | IDL | Generalises P-20 bay rule |

Verification: replacement invariant (a vertical girder with the stiffener's section at a stiffener
position reproduces the run without it, T0); B9 form through the full engine (point load at the
crossing of a horizontal and a vertical girder, no pressure: Method A split ∝ I/L³, T0′); all audits
on a major bulkhead with two vertical webs (`tests/verification/stage4.test.ts`).

**η comparison (implemented 2026-11-30).** EQ-20 is computed (`src/engine/eta.ts`) when exactly two
member families cross, with K_i from each family's longest member (I with its b_e), pitch s_i = mean
attached breadth, and shown beside the Method B share of the boundary reactions of the two families;
labelled "comparison only, not conservative" with the R4 wording. AUD-07 (Σ η = 1) and EQ-W7
(C₁ ≠ C₂, informational) run with it. Verification B10, V-E2, V-E3 and V-K5 (second-order convergence of
the discrete grid to the H = 0 orthotropic series; R-007).

**Method C, the tributary-area hand check (added 2026-12-01 at the engineering lead's request).**
Shown beside Methods A and B so a user can reproduce it on a calculation pad; never the verdict.

| ID | Idealisation / equation | Cat. | Notes |
|---|---|---|---|
| P-27 | Each member on its own, in the Method A level order; its internal supports are the crossings with members of a higher level (rigid). Every span between supports is simply supported (no continuity); a member with no intermediate support keeps its own end condition | IDL | Decided 2026-12-01: "between its supports" rather than full length. Members of the joint primary level (P-26) do not support each other |
| EQ-28 | w = p·b̄ + ΣR/L: own strip pressure plus the reactions of the supported members spread uniformly over the span, i.e. the pressure on the area the member supports. Spans solved by the Roark 7th Table 8.1 closed forms (beam1d) | IDL (DER for the spreading) | Spreading the received reactions (rather than p × half-way width) keeps equilibrium exact and avoids recounting the outboard strips; the two are equal for regular layouts. **AUD-10**: applied = Σ boundary reactions + outboard strips |

`src/engine/methodC.ts`; table "Methods C, A and B" in the Load path tab and report §5b; example
"Method check" where all three coincide (R-010).

**Stage 6, design search (implemented 2026-12-01, `src/engine/search.ts`).** EQ-O1 as bounded
discrete enumeration over user grids: plate thickness, stiffener spacing and the web depth of each
chosen family (sections from the quick-design ratios with EQ-Q2 rounding). Objective: mass per unit
area, or (mass + user penalty × member count) / area. Pruning: the inner family's depth is scanned
upwards and each scan stops at its first feasible depth. This is exact without any strength
monotonicity assumption, because the generated section never gets lighter as h_w rises (every
dimension is a ratio × h_w rounded up) and the member count does not change along the scan; all
other variables are enumerated in full, so the result is complete within the grid (V-O1/V-O5 compare
with brute force). Each candidate is an ordinary runCalculation; the best design is applied and
re-run as a normal design (rule 8, V-O3). The proposal's sequential-by-family fallback is not
needed at the grid sizes allowed (≤ 20 000 calculations).

**Stage 3 scope note.** Same-level crossing of primary girders (vertical and horizontal primaries)
and the η comparison remain Stage 4.

## J. Numerical, quick design and search

| ID | Method | Cat. | Notes |
|---|---|---|---|
| EQ-N1 | Extremes of M, V, δ evaluated analytically at supports, load points, patch ends and zero-shear points (roots of V(x) piecewise polynomial) | NUM | No reliance on stations |
| EQ-N2 | Plot stations: ≥ 200 per member plus all breakpoints | NUM | Plotting only |
| EQ-N3 | Linear solve: dense LU with partial pivoting; singularity tolerance relative to the matrix norm; AUD-06 residual | NUM | Systems are < 1000 DOF |
| EQ-N4 | Unit conversion only at the input/output boundary | NUM | |
| EQ-N5 | Deflection plot (feedback round 1): solved member deflections on member lines, zero on the boundary, transfinite (Coons) blend inside each bay, optionally plus each bay's Roark plate deflection (EQ-35/36) × sin πu sin πv (SS) or ¼(1−cos 2πu)(1−cos 2πv) (clamped). Plotting only; no check uses it. On a circle, bays cut by the hull are approximate | NUM | `src/engine/field.ts`; tests reproduce v(s) on every member line |
| EQ-P1 | Post-processing (feedback round 2), member stresses: σ(y) = M(y − ȳ)/I; τ(y) = V·Q(y)/(I·t_w) (shear flow); σ_vm = √(σ² + 3τ²) at flange tip, web–flange junction, web foot, plate face. Plot and report table only; no acceptance criterion (user decision 2026-12-02) | DER (beam theory, von Mises plane stress) | `src/engine/stress.ts`; `tests/verification/stress.test.ts` |
| EQ-P2 | Post-processing, plating per bay: Roark local stress σ_s across the short side (EQ-35/36), ν·σ_s along the long side (exact at a clamped edge, cylindrical-bending approximation at the centre), plus the bounding members' plate-fibre σ in their direction (largest along the bay); worst face and sign combination; τ = 0 at the evaluated points, σ₁,₂ = σ_x, σ_y; σ_vm = √(σ₁² − σ₁σ₂ + σ₂²). Plot only | IDL (upper bound: peaks assumed to coincide) | `src/engine/stress.ts` |
| EQ-Q1 | t_w = r_tw h_w; b_f = r_bf h_w; t_f = r_tf h_w; flat bar t = r_t h | USR (ratios) | Heuristic generator, not a rule |
| EQ-Q2 | Rounding: thicknesses up to the next available stock value; depths and widths up to the increment; then apply minimum dimensions | USR | Order stated in the report |
| EQ-O1 | Bounded enumeration over user grids; the inner depth scan stops at its first feasible depth, exact because the objective is non-decreasing along the scan (no strength monotonicity assumed) | NUM / DER | 01 §17; proof in `docs/review/optimiser_proof.md` (feedback round 2), V-O6/V-O7 |

**Stage 5 (implemented 2026-11-30, `src/engine/quick.ts`).** EQ-Q1/Q2 as above, in the order: raw
dimensions → thicknesses up to the next stock value → depths and widths up to the increment →
minimum dimensions. A thickness above the largest stock value is flagged (never silently capped).
Ratio sets, stock list, increment and minimums are user inputs stored with the design (schema v7,
`quickDesign`); new projects start from an invented example set labelled "example only, not a
design rule" (decided by the engineering lead 2026-11-30). "Find h_w" steps one family's depth up the
increment grid until the ordinary engine returns PASS, then 5 more steps; any later failure is
reported as non-monotone. Sensitivity: ±10 % one at a time on span (or R), spacing, plate thickness
and each family's web depth, output = governing U from ordinary runs. Baseline: a second design
stored in the project file and validated on load. Rule 8: every candidate and every bar is a normal
`runCalculation`; the scan never reports a utilisation of its own.

## K. Draft equation register (Part B rows, to be completed at implementation)

| Eq. ID | Name | Category | Source (ID) | Edition | Location | Application | Key assumptions | Limitations | Impl. | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| EQ-01/02 | Composite centroid & I | REF | Parallel axis (R-MIT, R-ROARK) | 7th | Roark App. A TO CONFIRM; MIT L7 Eq. 7.66 | Section | Rectangular components, plane sections | No thin-wall shear flow | section.ts | B6, V-S* |
| EQ-03 | Z at fibre | REF | R-ROARK | 7th | §8.1 TO CONFIRM | Stresses | Elastic | NA in plate → W9 | section.ts | B6 |
| EQ-04 | A_v = h_w t_w | IDL | — | — | — | Shear | Web carries shear | Convention | section.ts | B6 |
| EQ-06 | D = Et³/12(1−ν²) | REF | R-TWK | 2nd | Notation p. xiii | Plate | Thin plate | — | plate.ts | B7 |
| EQ-12 | Faulkner b_e | REF+IDL | R-FAULK73 | 1973 | Eq. (1), PDF p. 11 | b_e | Uniform load, multiple stiffeners | Ignores distortion, residual stress, buckling; disagrees with Roark §8.12 | effectiveBreadth.ts | B13 |
| EQ-13 | C_L from BC | DER | R-ROARK | 7th | T8.1 2d p. 193 | b_e | UDL moment shape | Point loads → UDL C_L | effectiveBreadth.ts | B3, B13 |
| EQ-14 | b_e = s/2 | REF | R-FAULK73 (Clarkson) | 1973 | PDF p. 14 | b_e | Single skin | Empirical | effectiveBreadth.ts | V-EB* |
| EQ-16 | w = p s | IDL | — | — | — | Loads | Tributary strips | Two-way plate action ignored | loadRouting.ts | B1 |
| EQ-17 | Point-load beam cases | REF | R-ROARK, R-AWC | 7th | T8.1 1c/1d/1e p. 190 | One-way | E–B beam | No shear deflection | beam1d.ts | B4, B5 |
| EQ-18 | Distributed-load cases | REF | R-ROARK, R-AWC | 7th | T8.1 2c p. 192; 2d/2e p. 193 | One-way | E–B beam | — | beam1d.ts | B2, B3 |
| EQ-20 | η = K/ΣK | DER from IDL | R-RG | — | Derivation §C | Comparison only | Uniform share, single-point compatibility | Unconservative for central members | grid.ts | B10 |
| EQ-21 | Orthotropic gridwork | REF+DER | R-TWK | 2nd | §87 pp. 369–370; §88 p. 372 | Verification limit | Smeared, H = 0 | Dense regular grids only | tests only | V-K5 |
| EQ-22/23 | Crossing-beam compatibility; beam stiffness | REF (method)+IDL | R-UDOEYO, R-ROARK | 2020; 7th | Ch. 10 p. 284; §11.3 p. 320 | Same-level grid; continuous | E–B, no torsion | Torsion ignored | beamGrid.ts | B9, V-K* |
| EQ-25 | Reaction transfer | REF+IDL | statics | — | — | Hierarchy | Rigid supports | W4 | hierarchy.ts | B12 |
| EQ-30/31 | Chord; strip area | DER | — | — | — | Circle | Straight members | Short members → W6 | geometry.ts | B11, V-C* |
| EQ-35/36 | Plate coefficients | REF | R-ROARK, R-TWK | 7th; 2nd | T11.4 1a p. 502, 8a p. 508; T&W-K T8 p. 120, T35 p. 202 | Plate check | Small deflection, ν = 0.3 | δ/t > 0.5 → W1 | plate.ts | B7, B8 |
| EQ-42/43 | Allowables, deflection limits | USR | — | — | — | Checks | — | Placeholders | checks.ts | V-U* |

## L. Citation status: what is confirmed and what is still needed

**Confirmed in Phase 0 (page images read):** Roark 7th Table 8.1 cases
1c–1f (printed p. 190), 2d–2e (printed p. 193); Roark §8.12 shear-lag table
(printed p. 174); Roark Table 11.4 cases 1a (printed p. 502) and 8a (printed
p. 508); T&W-K Table 8 (printed p. 120), Table 35 (printed p. 202), §87
(printed pp. 369–370), §88 Eq. (c)–(e) (printed p. 372); Faulkner 1973 Eq. (1)
(PDF p. 11) and Clarkson's recommendation with exceptions (PDF p. 14).

**Text layer only (image not viewed):** Roark Table 8.1 start and case 2c
(printed pp. 189, 192); Roark §8.10 (printed p. 166); §8.12 text (printed
pp. 173, 175); §11.11 (printed p. 448); MIT 2.080J PDF pp. 110–111; Udoeyo
contents.

**Still TO CONFIRM; what I need from you:**

| Need | Why |
|---|---|
| Hughes & Paik, *Ship Structural Analysis and Design*: chapters on stiffened-panel idealisation, effective breadth and grillages (e.g. a short extract) | Second ship-structures source for EQ-12/14 conventions; grillage idealisation |
| Hughes, *Ship Structural Design* (1983/88): the chapter on optimisation formulation | EQ-O1 claims about degenerate minimum-weight solutions |
| Clarkson 1965 *The Elastic Analysis of Flat Grillages*, and Clarkson 1963 test paper | EQ-22 classical basis; **validation** data (03 §8) |
| SSC-270 (Mansour 1977) | Comparison of orthotropic vs grillage vs test; validation |
| Timoshenko *Strength of Materials* in a searchable form (the folder copy is an image-only scan of 34 MB) | Beam theory citations EQ-03/EQ-41; shear-lag basics (Part II) |
| A matrix structural analysis text (open option suggested in EQ-23) | Reference for the direct stiffness implementation |
| A plate buckling reference page (MIT 2.080J Lecture 11 equation number, or Timoshenko & Gere) | EQ-W2 σ_cr |
| Roark 7th Appendix A / §8.1 page numbers for parallel-axis and σ = Mc/I | EQ-02/03 (low risk) |
