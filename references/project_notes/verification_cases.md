# Verification Cases (seed set)

> **Status:** seed set drafted at project set-up (2026-11-25). It is a
> *starting* verification basis, **not** a complete or immutable test
> specification. The brief asks Claude Code to review it, identify gaps and weak
> benchmarks, and propose a full verification matrix.
>
> **How these values were checked:** each expected value was computed from the
> closed form or tabulated source named, and then checked by a *different*
> numerical route (cubic beam finite elements, Navier double series,
> finite-difference plate solution, strip integration). Script and output:
> `setup_checks/seed_benchmark_checks.py` and `setup_checks/seed_benchmark_checks_output.txt`.
> Agreement was to within rounding in every case; differences from tabulated
> textbook values are recorded in the resolution log at the end.
>
> **Rule (from the brief):** never change an expected value because the
> application disagrees. Investigate whether the implementation, benchmark,
> units, assumptions or idealisation is at fault, and record the outcome in the
> resolution log.

## Conventions used in these cases

- Units: N, mm, MPa (N/mm²). Mass: kg.
- Benchmark material values: **E = 200 000 MPa, ν = 0.3, ρ = 7850 kg/m³**. These
  are benchmark values chosen for round numbers, **not** application defaults.
- Loads act downward / toward the stiffener side. Reactions are reported as
  positive magnitudes. Sagging moment is positive; hogging (fixed-end) moment
  is negative.
- Textbook table and case numbers marked **TO CONFIRM** still need checking
  against the edition held (see `../reference_register.md`).

### Test class key

| Class | Meaning | What a pass shows |
|---|---|---|
| **M** | Established mechanics (closed form from a recognised text) | The equation is implemented and solved correctly |
| **G** | Geometry | The geometric derivation is implemented correctly |
| **I** | Engineering idealisation (our chosen simplification) | The idealisation is implemented *as defined*. **Not** that it is physically right; that is a validation question |
| **Q** | Physical invariant or limiting behaviour | Conservation and monotonic or symmetric behaviour hold |
| **X** | Controlled error | Invalid input produces a controlled error, not a number |

### Suggested tolerance classes (for the proposal to confirm or replace)

| Tol. | Use | Suggested tolerance |
|---|---|---|
| T0 | Implementation vs the same closed form (exact arithmetic) | relative 1e-9 |
| T1 | Implementation vs **tabulated** coefficients (3–4 significant figures; some tables carry ~1% approximation error) | 1–1.5% (see B8) |
| T2 | Discretised quantity (e.g. stations along a span) vs analytic extremum | Depends on station spacing. Preferably evaluate extrema analytically at load points / zero-shear points; otherwise state the tolerance explicitly |
| T3 | Equilibrium / conservation audit | \|ΣR − ΣP\| ≤ 1e-9 · ΣP (exact in exact arithmetic) |
| — | Idealisation vs a higher-fidelity reference (validation-type comparison) | No pass/fail on accuracy: report the difference and its sign |

---

## B1: Pressure to line load (tributary width) · Class I / M

- Inputs: p = 0.1 MPa, stiffener spacing s = 600 mm.
- Expected: w = p·s = **60 N/mm**.
- Independent basis: definition of tributary width (arithmetic). The *assumption*
  that each member carries its tributary strip is an idealisation (Class I).
- Invariant: w·L summed over all members plus edge strips = p × panel area (see B12).

## B2: Simply supported beam, full uniform load · Class M

- Inputs: w = 60 N/mm, L = 2000 mm, I = 1.0×10⁷ mm⁴, E = 200 000 MPa.
- Expected: R_A = R_B = **60 000 N**; V_max = **60 000 N** at the supports;
  M_max = wL²/8 = **3.0×10⁷ N·mm** at midspan; δ_max = 5wL⁴/(384EI) = **6.25 mm** at midspan.
- Sources: Roark Table 8.1 (simply supported, uniform load; TO CONFIRM case
  no.); AWC DA6 (simple beam, uniformly distributed load); MIT 2.080J Lecture 5.
- Set-up check: cubic beam FE, 200 elements: δ_max = 6.250000 mm; reactions sum to wL.

## B3: Fixed–fixed beam, full uniform load · Class M

- Inputs: as B2.
- Expected: R = **60 000 N** each end; M_end = −wL²/12 = **−2.0×10⁷ N·mm**;
  M_mid = +wL²/24 = **+1.0×10⁷ N·mm**; δ_max = wL⁴/(384EI) = **1.25 mm**.
- Derived (useful for effective breadth): points of contraflexure at
  x = L/2 ± L/(2√3) = **422.65 mm and 1577.35 mm**, so the distance between
  zero-moment points is C_L = L/√3 = **1154.70 mm**.
- Sources: Roark Table 8.1 (both ends fixed, uniform load; TO CONFIRM);
  AWC DA6 (beam fixed at both ends, uniform load); MIT 2.080J PDF p. 81.
- Set-up check: FE δ_max = 1.250000 mm; fixed-end moment 2.0×10⁷ N·mm.

## B4: Fixed–fixed beam, off-centre point load · Class M

- Inputs: P = 10 000 N at a = 500 mm from the left end; L = 2000 mm (b = 1500 mm); EI as B2.
- Expected:
  - R_A = Pb²(3a+b)/L³ = **8437.5 N**; R_B = Pa²(a+3b)/L³ = **1562.5 N** (sum = P)
  - M_A = −Pab²/L² = **−2 812 500 N·mm**; M_B = −Pa²b/L² = **−937 500 N·mm**
  - Moment under load = 2Pa²b²/L³ = **+1 406 250 N·mm**
  - Deflection under load = Pa³b³/(3EIL³) = **0.0878906 mm**
  - Maximum deflection (in the longer segment) = **0.1125 mm at x = 800 mm** from the left
- Sources: Roark Table 8.1 case **1d** (concentrated intermediate load, both ends
  fixed; TO CONFIRM case label in the edition held); AWC DA6 (beam fixed at both
  ends, concentrated load at any point).
- Set-up check: FE, 400 elements: identical to 6 significant figures, including
  the location of maximum deflection.

## B5: Simply supported beam, off-centre point load · Class M

- Inputs: as B4 but simply supported.
- Expected: R_A = Pb/L = **7500 N**; R_B = Pa/L = **2500 N**; M under load =
  Pab/L = **3.75×10⁶ N·mm**; deflection under load = Pa²b²/(3EIL) = **0.46875 mm**.
- Sources: Roark Table 8.1 case **1e** (TO CONFIRM); AWC DA6.
- Set-up check: FE identical.

## B6: Composite plate + T-stiffener section properties · Class M (+ conventions)

- Inputs (datum = outer face of the plate; web height excludes plate and flange):
  attached plate 600 × 10 mm; web 200 × 8 mm; flange 80 × 12 mm. Overall depth 222 mm.
- Expected:
  - A = **8560 mm²** (plate 6000, web 1600, flange 960)
  - Neutral axis ȳ = 413 360/8560 = **48.2897 mm** from the plate outer face
  - I_NA = **4.97336×10⁷ mm⁴** (Σ own I = 5 394 853; Σ A·d² = 44 338 722)
  - Z at plate outer fibre = I/ȳ = **1.02990×10⁶ mm³**
  - Z at plate mid-thickness = I/(ȳ − 5) = **1.14885×10⁶ mm³** (shown because the
    fibre choice must be stated)
  - Z at flange outer fibre = I/(222 − ȳ) = **2.86302×10⁵ mm³**
  - Web shear area (h_w·t_w convention) = **1600 mm²**. Other conventions exist
    (e.g. including half the plate and flange thickness in the depth); the
    chosen one must be displayed.
  - Mass per metre: **67.20 kg/m** including attached plate; **20.10 kg/m**
    stiffener only.
- Sources: parallel-axis theorem (any mechanics text).
- Set-up check: strip integration over 2.2 million strips: A, ȳ and I agree to
  better than 1 part in 10⁶.

## B7: Simply supported rectangular plate, uniform pressure · Class M

Notation as Roark: a = long side, b = short side, σ_max = β·q·b²/t²,
δ_max = α·q·b⁴/(E·t³), ν = 0.3. (Timoshenko & W-K uses the *shorter* side as *a*
with coefficients on qa⁴/D and qa²; conversion: α = 12(1−ν²)·(w coefficient),
β = 6·(moment coefficient).)

| a/b | Series w coeff. (×qb⁴/D) | α | Series M (×qb², short direction, centre) | β | Commonly tabulated (TO CONFIRM) |
|---|---|---|---|---|---|
| 1.0 | 0.004062 | **0.0444** | 0.04789 | **0.2873** | T&W-K: 0.00406 / 0.0479; Roark 1a: α 0.0444, β 0.2874 |
| 2.0 | 0.010129 | **0.1106** | 0.10168 | **0.6101** | T&W-K: 0.01013 / 0.1017; Roark 1a: β ≈ 0.610, α ≈ 0.111 |

- Concrete case: b = 600, a = 1200, t = 10 mm, q = 0.1 MPa → σ_max = **219.6 MPa**,
  δ_max = **7.17 mm**.
- **Note:** δ/t = 0.72 for this concrete case, beyond the usual small-deflection
  range of linear plate theory. It remains a valid benchmark for the *linear
  formula*, and is also a natural test that the tool **warns** when the
  small-deflection assumption is exceeded.
- Set-up check: Navier double series (m, n odd, up to 299 terms).

## B8: Clamped rectangular plate, uniform pressure · Class M

| a/b | w coeff. (×qb⁴/D) | α | M centre (×qb²) | β₂ (centre) | M at mid long edge (×qb²) | β₁ (edge) | Commonly tabulated (TO CONFIRM) |
|---|---|---|---|---|---|---|---|
| 1.0 | 0.001265 | **0.0138** | 0.02291 | **0.1374** | −0.05133 | **0.3080** | T&W-K Table 35: 0.00126, centre 0.0231, edge −0.0513; Roark 8a: β₁ 0.3078, β₂ 0.1386, α 0.0138 |
| 2.0 | 0.002533 | **0.0277** | 0.04116 | **0.2469** | −0.08287 | **0.4972** | T&W-K: 0.00254, 0.0412, −0.0829; Roark 8a: β₁ 0.4974, α 0.0277 |

- Concrete case: b = 600, a = 1200, t = 10 mm, q = 0.1 MPa → edge stress
  σ = **179.0 MPa**; δ_max = **1.79 mm**.
- Set-up check: finite-difference biharmonic solution (13-point stencil,
  clamped ghost-node mirror) on 40- and 80-interval grids with Richardson
  extrapolation.
- **See resolution log R-001**: the commonly tabulated *centre* moment for the
  square plate (0.0231) is ~0.8% above the numerical value (0.02291). The
  governing *edge* moment agrees within 0.1%.

## B9: Two crossing simply supported beams, point load at the intersection · Class M + Q

- Inputs: beam 1 L₁ = 2000 mm, beam 2 L₂ = 3000 mm, both I = 1.0×10⁷ mm⁴,
  crossing at both midspans; P = 10 000 N at the intersection.
- Compatibility: P₁L₁³/(48EI₁) = P₂L₂³/(48EI₂), P₁ + P₂ = P.
- Expected: P₁ = 27/35·P = **7714.286 N**; P₂ = 8/35·P = **2285.714 N**; common
  deflection **0.642857 mm**.
- Invariants: P₁ + P₂ = P (T3); δ₁ = δ₂ (T0); identical beams → P/2 each;
  increasing I₁ or reducing L₁ increases P₁.
- Sources: force method / consistent deformation (Udoeyo Ch. 10); midspan
  point-load deflection PL³/48EI (Roark 8.1, AWC DA6).
- Set-up check: FE flexibilities of each beam → identical split.

## B10: The brief's pressure-sharing formula (η = K/ΣK), implementation test · Class I + Q

This tests that the **idealisation proposed in the brief** is implemented as
defined. It is **not** evidence that the idealisation is physically correct.
See `research_notes.md` §2.

- Definition: K_i = E_i I_i / (C_i s_i L_i⁴), η_i = K_i/ΣK, w_i = η_i p s_i,
  δ_i = C_i w_i L_i⁴/(E_i I_i).
- Inputs: p = 0.1 MPa; s₁ = s₂ = 600 mm; I₁ = I₂ = 1.0×10⁷ mm⁴; L₁ = 2000, L₂ = 3000 mm.
- Case (a), both simply supported (C = 5/384): η₁ = L₂⁴/(L₁⁴+L₂⁴) = 81/97 =
  **0.835052**, η₂ = **0.164948**; δ₁ = δ₂ = **5.21907 mm**.
- Case (b), member 1 SS (5/384), member 2 clamped (1/384): η₁ = **0.503106**,
  η₂ = **0.496894**; δ₁ = δ₂ = **3.14441 mm**.
- Invariants: Ση = 1; δ₁ = δ₂ at the compatibility point; identical members →
  0.5/0.5; increasing I₁ increases η₁; reducing L₁ increases η₁ in proportion to L⁻⁴.
- Validation question (separate): how close is this split to a crossing-beam
  grillage solution or an orthotropic-plate solution for the same panel? (No
  expected value is set here; that is for the proposal and validation plan.)

## B11: Chord length of members crossing a circular boundary · Class G + Q + X

- c(d) = 2√(R² − d²), R = 3500 mm, d = offset of the member line from the centre.
- Expected: d = 0 → **7000.000**; d = 1500 → **6324.555**; d = 3000 → **3605.551**;
  d = 3500 → **0** (degenerate: the member does not exist; handle explicitly).
- Q: c decreases monotonically as |d| increases; c(d) = c(−d).
- X: d > R must give a controlled error or exclusion, not NaN.

## B12: Two-level load path and conservation (minor bulkhead with one girder) · Class I + Q

Panel 3000 wide × 2000 high, p = 0.1 MPa (applied load **600 000 N**). Vertical
stiffeners at s = 500 mm at x = 500, 1000, 1500, 2000, 2500. One horizontal
girder at mid-height (y = 1000) spanning 3000 mm between the side boundaries.
Plate strips outboard of the outer stiffeners (250 mm each side) go directly to
the side boundaries. That is itself an idealisation; state it.

**B12a: stiffeners simply supported at boundary and girder (two separate 1000 mm spans)**
- Stiffener w = 50 N/mm; each span end reaction = **25 000 N**.
- Girder receives **50 000 N** per stiffener (5 point loads); girder (SS, 3000 mm)
  end reactions **125 000 N** each; girder midspan moment **1.125×10⁸ N·mm**.
- Bottom boundary **125 000 N**; top boundary **125 000 N**; side strips **100 000 N**.
- Σ boundary reactions = **600 000 N** = applied (T3).

**B12b: stiffeners continuous over the girder (two equal spans)**
- Continuous-beam reactions: ends 3/8·wℓ = **18 750 N**; at the girder 10/8·wℓ = **62 500 N**.
- Girder receives 5 × 62 500 = **312 500 N**; end reactions **156 250 N** each;
  girder midspan moment **1.40625×10⁸ N·mm**.
- Bottom and top boundaries **93 750 N** each; side strips **100 000 N**.
- Σ = **600 000 N** (T3).

**Point of the pair:** both satisfy equilibrium exactly, yet the load
transferred into the girder differs by **25%** (250 kN vs 312.5 kN) depending
on the stiffener idealisation. An equilibrium audit cannot detect this, so the
idealisation must be explicit and reported. Sources: statics; two-span
continuous beam reactions (AWC DA6 continuous beam figures; Udoeyo Ch. 11–12).

## B13: Effective breadth by Faulkner (1973) Part I, Eq. (1) · Class M (formula) + I (capping, C_L choice)

- b_e/b = 1.1 / (1 + 2(b/C_L)²), C_L = distance between points of zero bending
  moment (Faulkner 1973, PDF p. 11, Eq. (1); Fig. 2 on PDF p. 12. See
  `../ship_structures/excerpts/`).
- Expected for b = 600 mm:

| C_L (mm) | b_e/b | b_e (mm) | Note |
|---|---|---|---|
| 2000 | **0.93220** | 559.32 | e.g. SS stiffener, L = 2000 |
| 1800 | **0.90000** | 540.00 | |
| 1154.70 | **0.71429** | 428.57 | FF stiffener L = 2000, sagging region (C_L = L/√3 from B3) |
| 1000 | **0.63953** | 383.72 | |

- The formula exceeds 1.0 for C_L/b > √20 = **4.472**. Capping at 1.0 is an
  engineering idealisation and must be declared (see R-003).
- Which C_L applies to the hogging regions of a fixed or continuous member is an
  idealisation decision (see `research_notes.md` §1).

## B14: Controlled-error inputs · Class X (list to be extended)

Each must return a controlled, explained error and never a numerical result:
zero or negative span, thickness, spacing or modulus; point-load position
outside the span; patch with x₂ ≤ x₁ or outside the span; effective breadth
greater than the available plate width (unless explicitly allowed); chord
offset d ≥ R; a member with no supports; NaN or blank inputs.

---

## Known gaps in this seed set (to be addressed in the verification matrix)

Partial patch (skid) loads; multiple superposed loads; unequal-span and
multi-span continuous members; plate-panel results in a full hierarchy; a
crossing-beam grillage with more than one intersection; quick scantling
generation from ratios (including rounding to fabrication increments);
optimisation (feasibility, monotonic mass behaviour, reproducibility); report
regeneration (the report reproduces the engine's numbers exactly); the
small-deflection warning; unit handling at the input boundary.

## Resolution log

| ID | Date | Case | Discrepancy | Investigation | Resolution | Status |
|---|---|---|---|---|---|---|
| R-001 | 2026-11-25 | B8 | Clamped square plate centre moment: commonly tabulated 0.0231·qa² vs numerical 0.02291·qa² (−0.8%). Edge moment 0.0513 vs 0.05133 (0.1%) | Finite-difference biharmonic, two grids + Richardson extrapolation; consistent with high-accuracy series solutions in the literature (Taylor & Govindjee 2004, TO CONFIRM) | Expected values set from the numerical solution; tabulated values shown alongside. Tolerance vs tables must allow ~1% | Resolved at set-up, subject to confirming the table values in the edition held |
| R-002 | 2026-11-25 | B13 | Faulkner Eq. (1) is printed as "b_e = 1.1/(1+2(B/CL)²)" but Fig. 2 plots b_e/b against CL/b | Inspected both pages (images in `../ship_structures/excerpts/`) | Interpreted as the ratio b_e/b with B = b (stiffener spacing): the curve values match (e.g. CL/b = 2 → 0.733) | Resolved at set-up |
| R-003 | 2026-11-25 | B13 | Eq. (1) gives b_e/b > 1 for CL/b > 4.47 | Fig. 2 curve rises above 1.0 | Decided by the engineering lead at Phase 0 review: b_e is capped at the full spacing (b_e ≤ s), declared as an engineering idealisation (EQ-12) with warning EQ-W5. Test V-EB2 | Resolved 2026-11-25 |
| R-004 | 2026-11-26 | B11, V-C2–C4 | None. Implemented at Stage 3 (`src/engine/geometry.ts`; tests `tests/verification/circle.test.ts`) | B11 seed values reproduced to 7 s.f.; d = R and d > R raise a controlled GeometryError (the degenerate "0" is not returned as a member). V-C3: EQ-31 strip areas agree with an independent Simpson integration in θ to 1e-6 (T0′); V-C2 closure to πR² at 1e-9 (T3) for three layouts | No benchmark changed | Adopted 2026-11-26 |
| R-005 | 2026-11-26 | V-H3 (new), B12a/b | None. Three-level path (transverses → stiffeners → girders) on an invented rectangle checked by hand: four-span continuous transverse reactions 11/28, 32/28, 26/28 wl; propped two-span stiffener end reactions 14/27 + 4/27 = 2/3 P; girder load 8/3 ΣP (`tests/verification/threeLevel.test.ts`). B12a/b unchanged through the generalised engine | Two test set-ups of my own were corrected, not the engine: (i) a hand sum that counted each stiffener's two ends twice; (ii) a "rigid girder" limit that made the girder only ~5× stiffer than the stiffeners, so Method B could not approach Method A. Replaced by a convergence check (gap shrinks with the stiffness ratio; < 0.5% at the stiffest case). A third comparison (very flexible transverses vs none) differed by 12% because transverses halve the girder's attached plating (a real effect); it now fixes the girder b_e to isolate load sharing | No benchmark changed | Adopted 2026-11-26 |
| R-006 | 2026-11-30 | V-SG1 (new): Parsanejad 1972 SG-1, `tests/validation/` | The engineering lead's SG-1 run (tool 0.3.0, report in `references/validation/`) showed (i) five stiffeners, the fifth at x = 3045.8 mm with a 2.2 mm plate bay (a/b = 554, EQ-W10), against four longitudinals in the thesis; (ii) Method A stiffener U = 3.99 against Method B U ≈ 0.18 | (i) Input: spacing entered as 609.16 mm; the thesis gives 24 in = 609.6 mm. 3048 / 609.16 = 5.004, so `stiffenerPositions` (x < width) placed a fifth stiffener. (ii) Idealisation: Method A used the fixed order by member type, so with the plating spanning to the stiffeners the transverses (k about 43× the stiffeners') were left out and each stiffener was a 6096 mm simple span | (i) New blocking input error P-25: an edge bay below 10% of the spacing is rejected and the equal-bay spacing is suggested; no silent snapping. (ii) Method A order by stiffness (P-24, EQ-27), now the default; the fixed order stays as "declared" (pre-v5 files) with warning EQ-W18. SG-1 at 609.6 mm: Method A stiffener U = 0.173 vs Method B 0.160–0.175; governing check unchanged (plate, U = 0.679). Comparison with the thesis load–deflection curves (Fig. 20) is TO CONFIRM: the tables and figures are scanned and could not be read; the SG-1 section sizes are the engineering lead's entries, also TO CONFIRM against Table 1 | No benchmark changed. Regression snapshots of all examples and SG-1, both orders, added (`tests/validation/regression.test.ts`) | Adopted 2026-11-30, awaiting review |
| R-007 | 2026-11-30 | B10, V-E2, V-E3, V-K5, V-K7 (Stage 4) | None | B10a/b reproduced by `etaEstimate` (η₁ = 0.835052 / 0.503106, δ = 5.21907 / 3.14441 mm, E = 200 000 MPa). V-E2: η₁ equals the (1,1) Navier split r₁₁ for C₁ = C₂ (identity, three cases). V-E3: mixed ends raise EQ-W7. V-K5: square 3000 mm panel, equal-pitch stiffeners and transverses (SS, fixed b_e = 100 mm), pressure on one family, centre deflection vs T&W-K §88 Eq. (c) H = 0 series (m, n ≤ 199): −2.19% (pitch 500), −0.79% (300), −0.20% (150); error ratios 2.77 and 3.95 against (pitch ratio)² = 2.78 and 4.00, i.e. second-order convergence. The 2% target of 03 was set before the trial and is met. V-K7: AUD-05 ≤ 1e-6 on the major bulkhead with vertical webs and the deck grillage (all audits). Crossing primaries: replacement invariant (T0) and B9-form split through the full engine (T0′), `tests/verification/stage4.test.ts` | No benchmark changed. V-K5 tolerance not adjusted | Adopted 2026-11-30, awaiting review |
| R-008 | 2026-11-30 | V-Q1, V-Q2, V-Q3 (Stage 5) | None | V-Q1 raw dimensions = ratio × h (T0). V-Q2 rounding order with a worked case (h_w 173 → T 175 × 12 + 80 × 15 from stock [6…20], 5 mm increment) and minimums applied after rounding (h_w 60 → 100, t_w 3.6 → 6 → 8, b_f 27 → 30 → 60); out-of-stock thickness flagged. V-Q3 generated section and manual entry give identical check and record JSON. Find h_w: first feasible depth with the depth below failing, 5 further steps checked, re-run gives the same U (rule 8); a forced non-monotone evaluator is reported (`tests/verification/quick.test.ts`) | Expected values set from the arithmetic of EQ-Q1/Q2 (03 gave none) | Adopted 2026-11-30, awaiting review |
| R-009 | 2026-12-01 | V-SG1 (closes the TO CONFIRM items of R-006) | Tool, linear, lateral pressure only, vs Parsanejad (1972) Fig. 20 (nonlinear, with axial compression) | Scanned pages rendered locally to images with the Windows PDF renderer and read: Table 1 (PDF p. 76) confirms the SG-1 sections used (longitudinal web 5.88 × 0.28 in, flange 3.00 × 0.56 in; transverse web 9.80 × 0.36 in, flange 5.00 × 0.72 in; t = 0.315 in; σ_yp = 37 ksi); Fig. 19 (PDF p. 92) confirms 240 × 120 in, longitudinals at 24 in, transverses at 48 in, all edges SS. Fig. 20 (PDF p. 93): the first plastic hinge (inner transverse) at Δ̄ ≈ 0.175, q̄ = 4.45, with Δ̄ = Δ/r and q̄ = q b r/(σ0 A)·10³ (nomenclature PDF pp. 71–74). Tool at the pressure that brings the inner transverse to its plastic moment (a_e = 30t, Z_p = 42.36 in³ by hand): Δ̄ = 0.162 (−7 %, independent of σ0); q̄ = 5.08 with σ0 = σ_cr (+14 %) or 2.48 with σ0 = σ_y (−44 %), so σ0 = σ_cr (SG-1 is the thesis's "large b/t" case). The tool is stiffer, as expected: the thesis curves include axial compression (p/σyp ≥ 0.10), plate post-buckling and residual stress, which the tool does not model. E is not stated in the thesis (200 000 MPa assumed). | Bands ±15 % (Δ̄) and ±25 % (q̄) are regression guards set after the comparison, not acceptance criteria; the found values are what is reported. SG-1 is also an example in the app (exampleParsanejadSG1) | Adopted 2026-12-01, awaiting review |
| R-010 | 2026-12-01 | Method C (P-27, EQ-28) vs A and B | None | One family, SS and FF: U_C = U_A = U_B (T0); M = p s L²/8 by hand (SS). Stiffeners hinged at one girder: stiffener U_C = U_A (T0, both simple spans on a rigid girder); girder load in C (spread) = Method A point-load total (T0); very stiff girder: B → A within 1 %, C within 5 % of A on the girder. SG-1: longitudinals in five 48 in simple spans; an inner transverse receives p × 4 × 24 in × 48 in (T0). AUD-10 closes on SG-1, the deck grillage, both major bulkheads and the minor bulkhead. Seen in the girder example: C 0.302, A 0.453, B 0.283 on the girder (continuity sends 5/4 of the stiffener reaction to the girder in A) (`tests/verification/methodC.test.ts`) | Snapshots gained the C column only (916 lines added, none removed) | Adopted 2026-12-01, awaiting review |
| R-011 | 2026-12-01 | V-O1 … V-O5 (Stage 6) | None | On a 2 × 2 × 4 × 6 grid (plate, spacing, girder and stiffener depths) of the minor bulkhead with girder at 120 kPa: pruned search = brute force (same best design and objective; 96 brute-force calculations, fewer pruned); every inner line's lightest feasible point is its first feasible one; generated section area non-decreasing in h_w (50–600 mm). V-O2 infeasible grid → no best design. V-O3 best design re-run gives the identical governing U. V-O4 tighter bending factor → same or heavier optimum. Penalty per member never increases the member count of the optimum (`tests/verification/search.test.ts`). In the browser, the default grid on the same example (2256 calculations, 34 s) found 70.2 kg/m² against 109 kg/m² at the start, governed by plate bending U = 0.986, reproduced exactly when applied | Expected values from brute force (03 V-O1) | Adopted 2026-12-01, awaiting review |
| R-012 | 2026-12-02 | V-O6, V-O7 (design search, feedback round 2) | None | Proof that the inner-depth early stop is exact (`docs/review/optimiser_proof.md`: objective non-decreasing along each scan, equal objective ⇒ identical design). V-O6: pruned = brute force (same design sections and objective) on six examples, two with a 150 kg/member penalty. V-O7: the same with feasibility replaced by a pseudo-random pattern that has separate feasible islands along a scan (several local minima), asserted present; the result still matches, as the proof uses mass monotonicity only (`tests/verification/searchProof.test.ts`). App: "Verify by full enumeration" | Brute-force enumeration of the same grid | Adopted 2026-12-02, awaiting review |
