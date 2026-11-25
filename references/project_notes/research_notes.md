# Set-up Research Notes (non-binding)

> **What this is:** findings from the reference research done while setting up
> the folder (2026-11-25). It is **input to the design proposal, not a
> decision.** Claude Code should check these points against the sources, form
> its own view, and disagree where the evidence supports it.
>
> Each point carries its evidence: a source and location from
> `../reference_register.md`, or "derived" / "set-up calculation" where it comes
> from algebra or the check script in `setup_checks/`.

---

## 1. Effective *breadth* (bending) is not effective *width* (compression)

**Evidence:** Faulkner 1973 (R-FAULK73), Part I, PDF pp. 11–14; Part II from
~PDF p. 15; recommendations ~PDF p. 37.

- Faulkner separates two effects: **effective breadth**, the shear lag that
  accompanies stiffener bending (Part I), and **effective width**, the reduced
  effectiveness of plating in **compression** from buckling, distortion and
  residual stress (Part II). He notes that in real structures the two can occur
  together and are neither separable nor additive.
- The well-known "Faulkner formula" σ_m/σ_0 = 2/β − 1/β² is the **Part II
  compression** result (β = plate slenderness). The superseded v0 spec asked
  for "Faulkner's effective width equation" to set b_eff for stiffeners under
  **lateral pressure**. On this evidence that mixes the two concepts. For
  elastic bending under lateral load, Part I (shear lag) is the relevant
  material. Compression effective width becomes relevant only if in-plane
  compression or ultimate strength comes into scope.
- Part I, as summarised by Faulkner from Schade (R-SCHADE51): effective breadth
  increases with the span between points of zero moment, depends on the load
  pattern (lowest where shear is high, i.e. at supports and under concentrated
  loads) and on the edge conditions, and **does not depend on plate
  thickness**. Faulkner's footnote calls thickness-based rules "the old 30t
  confusion". The brief lists a "multiple-of-thickness rule" as a candidate
  method; if it is offered, it should probably be labelled as a historical or
  user-defined convention rather than mechanics.
- For uniform load on multiple stiffeners Faulkner gives b_e/b ≥ 0.9 when the
  span/spacing ratio exceeds about 3–4, and the approximation
  **b_e/b = 1.1/(1 + 2(b/C_L)²)** (Eq. 1; C_L = distance between zero-moment
  points). It exceeds 1.0 above C_L/b ≈ 4.47, so any use needs a declared cap
  (see `verification_cases.md` B13, R-003).
- For a fixed-ended stiffener the sagging region has C_L = L/√3 (derived, B3),
  so b_e at midspan is smaller than for a simply supported member of the same
  length. What C_L to use in the **hogging** regions over supports, where the
  plate is in tension, is an idealisation decision.
- Faulkner reports that **Clarkson**, citing insufficient data and the effect of
  welding distortion, recommended taking **half the stiffener spacing** as
  effective for single-skin structures, arguing that design stress is fairly
  insensitive to the choice (PDF pp. 13–14).
- **Set-up calculation** on the B6 section: halving b_e from 600 to 300 mm
  reduces Z at the flange by only **4.6%** but reduces I by **17%**
  (deflection up by about 21%) and Z at the plate by **44%**. So the choice
  matters more for deflection and plate-side stress than for the usually
  governing flange stress.

## 2. The brief's η = K/ΣK load-sharing formula

**Evidence:** derivation below; Rankine–Grashof slab method (R-RG); force
method (R-UDOEYO Ch. 10); grillage texts (R-CLARK65, R-TWK anisotropic plates /
gridworks, R-SSC270).

- **Derivation.** If two crossing member families each carry a *uniform*
  fraction η_i of the pressure along their whole length, and their deflections
  are equated at one point (the centre), then δ_i = C_i η_i p s_i L_i⁴/(E_i I_i)
  with δ₁ = δ₂ and Ση = 1 gives exactly η_i = K_i/ΣK with
  K_i = E_i I_i/(C_i s_i L_i⁴). This is the **Rankine–Grashof** method used for
  two-way concrete slabs, with C_i carrying the boundary condition
  (e.g. 5/384 simply supported, 1/384 fixed). The cited Brno lecture note
  derives the same split, including mixed boundary conditions.
- **What it assumes:**
  1. each family carries a uniform share along its entire length, whereas the
     real share varies along the span and across the panel (near a member's
     supports the crossing members carry more);
  2. compatibility at a single point only;
  3. no torsional stiffness or twisting moments in plate or members (in slab
     practice, simple strip splits are known to misstate moments when torsion
     is restrained);
  4. "smeared" families of many similar members, which fits poorly with one or
     two discrete heavy members;
  5. both families are at the same structural level and loaded directly by the
     plate.
- **Consequences visible in numbers:** η depends on L⁻⁴, so the split becomes
  strongly one-way quickly (B10a: a 2:3 span ratio already gives 0.835/0.165).
  Boundary conditions matter as much as section size (B10b: making the longer
  member clamped moves the split to about 0.50/0.50).
- **Transparent analytical alternatives** to evaluate in the proposal (not
  recommendations):
  - **(a) Discrete crossing-beam compatibility.** Equate deflections at each
    intersection (force / flexibility method). n intersections give an n×n
    linear system; one or two intersections can be checked by hand (B9).
    Classical basis: Clarkson 1965; Udoeyo Ch. 10.
  - **(b) Beam-grid direct stiffness.** Nodes at intersections, out-of-plane
    displacement and two rotations per node, torsion optional. Still small and
    inspectable, and verifiable against (a) and B9.
  - **(c) Orthotropic-plate (Huber) idealisation** with smeared rigidities.
    T&W-K's anisotropic-plate chapter (gridworks) and Schade's design curves;
    SSC-270 compares orthotropic, grillage/intersecting-beam and other methods
    against tests.
  - **(d) Keep η = K/ΣK** as the quick independent comparison. Any claim that it
    is *conservative* or *bounding* needs evidence; it is not obvious that it
    always is.

## 3. Hierarchy: series load paths versus parallel sharing

**Evidence:** the brief; `verification_cases.md` B12.

- Primary → secondary → tertiary is a *series* path: the lower member's
  reactions become the upper member's loads. This is distinct from *parallel*
  sharing between same-level crossing members. The brief already says not to
  put all levels into one stiffness fraction.
- B12 shows two idealisations that both satisfy equilibrium exactly but transfer
  **25% different** load into the girder (stiffeners simply supported at the
  girder vs continuous over it). Equilibrium audits cannot detect this, so the
  choice must be explicit and reported.
- Treating each supporting level as **rigid** for the level below is itself an
  idealisation. If a girder is not much stiffer than the stiffeners it supports,
  the stiffener supports are effectively elastic, which redistributes moments.
  Whether and how to flag this (e.g. a stiffness-ratio warning) is a proposal
  question.

## 4. Plate panel check

**Evidence:** Roark Table 11.4 (R-ROARK, TO CONFIRM); T&W-K tables (R-TWK, TO
CONFIRM); set-up series / FD calculations (B7, B8).

- **Notation trap:** Roark uses *a* = **long** side and *b* = **short** side;
  T&W-K tabulates against b/a ≥ 1 with *a* the **short** side and coefficients
  on qa⁴/D and qa². Conversions: α_Roark = 12(1−ν²) × (T&W-K w coefficient);
  β = 6 × (moment coefficient). All tables assume ν = 0.3.
- **Long-panel limit** (derived): as a/b → ∞ the clamped panel tends to a fixed
  strip (edge moment qb²/12, β → 0.5) and the simply supported panel to a
  pinned strip (qb²/8, β → 0.75). Panels with a/b above roughly 2–3 are already
  close to the strip values (compare B8 a/b = 2: β₁ = 0.497).
- **Edge restraint at stiffener lines:** for continuous plating over equally
  spaced, equally loaded panels, symmetry suggests zero slope (clamped) at
  stiffener lines. End panels, unequal spacing and torsionally weak supports
  give less restraint. This is an idealisation; make it explicit.
- **Small-deflection validity:** linear plate theory assumes deflection small
  compared with thickness. The B7 concrete case reaches δ/t ≈ 0.7. Beyond the
  linear range membrane action changes the stress and deflection response; Roark
  covers large deflections separately (TO CONFIRM where). The tool needs a
  defined response: warning, or limit of applicability.
- **Combined stresses:** at a clamped panel edge on a stiffener line, local plate
  bending stress coexists with the stiffener's bending stress in the plating. Is
  it combined, checked separately, or both? Criterion decision; state it.

## 5. One-way beam solver

- Roark Table 8.1 case 2 (partial distributed load from *a* to the right end)
  means a patch x₁–x₂ can be formed as the difference of two case-2 loads
  (superposition; TO CONFIRM case definitions in the edition held). Direct
  integration of the load is an equally valid route; either way, B2–B5 plus
  patch-load cases verify it.
- A fixed number of plotting stations (the v0 spec said 200) is a
  **Software/numerical method** choice. Maxima can fall between stations, so
  reported extremes are better evaluated analytically at load points,
  zero-shear points and supports.
- Shear deflection is negligible for slender stiffeners but can matter for deep
  members on short spans, such as girders or members with short chords near a
  circular boundary. A span/depth warning is one option.

## 6. Circular boundary (major bulkhead)

- Chord c = 2√(R² − d²) (B11). Members near the edge become short and deep, so
  the beam-theory and effective-breadth assumptions weaken there.
- Panels next to a curved boundary are not rectangular, which affects the
  tributary-area and plate-panel idealisations.
- The real boundary is the pressure hull and its framing. Rotational restraint,
  and any in-plane effects from hull deformation under pressure, sit outside a
  local lateral-load model. They should be stated as limitations rather than
  silently assumed away.

## 7. Accuracy of tabulated coefficients

- The commonly quoted clamped square plate centre moment (0.0231·qa²) is about
  0.8% above a converged numerical solution (0.02291·qa²); the governing edge
  moment agrees within 0.1% (`verification_cases.md` R-001). Tabulated
  coefficients are 3–4 significant figures and sometimes approximate, so
  tolerances against tables need to allow for this. Interpolating between table
  rows adds further error; the v0 spec's "exact interpolation" wording is not
  achievable from tables alone. Series solutions or finer tables
  remove that issue.

## 8. Validation evidence (distinct from verification)

Physical tests usable to judge the *idealisations* (not the code):

- **Clarkson 1963**, *Tests of flat plated grillages under uniform pressure*
  (R-CLARK63): directly on topic.
- **Williams 1969** thesis (R-WILLIAMS69): double-bottom model tests with
  plating-effectiveness analysis.
- **NCRE R611** and **USNA/NSWCCD 1997** (R-NCRE611, R-USNA97): grillages under
  compression ± lateral pressure. Mainly future (buckling / ULS) scope.

Comparison with an FE model or an existing spreadsheet is useful evidence, but
as the brief says, agreement does not show that either is physically right.

## 9. Facts bearing on the technology choice (observed, not decided)

- David's machine is Windows. Node.js/Python availability on the Windows host
  was **not** verified at set-up.
- The v0 spec targeted offline use in secure engineering environments. That
  rules out runtime dependence on internet services or CDNs, and is a
  consideration against cloud-hosted options for the deployed tool.
- The brief's ranking criteria are ease of development with Claude Code,
  interactive engineering graphics, equation rendering, PDF/HTML reporting,
  testability, maintainability, future expansion and easy local packaging. The
  author's habitual default is Google Sheets + Apps Script; the brief asks for
  the choice to be made after considering the whole problem.

## 10. What set-up could not do or verify

- **Not available:** Roark, T&W-K, Timoshenko SoM, Megson, Hughes, Hughes & Paik,
  Paik (licensed; David to add). Every table, case and page reference to them
  in these notes is marked **TO CONFIRM**.
- **Not downloaded:** SSC-270 (TU Delft link withdrawn; shipstructure.org
  unreachable), NCRE R611 and USNA 1997 (DTIC under maintenance), Williams 1969
  (browser check on core.ac.uk), DNV rules (login required). Links are in the
  register.
- **Scanned text:** the Faulkner PDFs are scans; their `_index` text extraction
  is imperfect. Read the page images before quoting equations.
