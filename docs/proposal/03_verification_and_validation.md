# 03 Verification and Validation Strategy

> **Revised 2026-11-25:** see `04_revisions_after_review.md` (Addendum B delivery and save/load, status qualifier D-A, coupled Method B from Stage 2 D-B, thinned Stage 1 D-C, review corrections). Where they differ, 04 governs.

**Phase 0 · for approval · 2026-11-25.** This covers brief item 15 and the
brief's seven V&V tasks:

1. review the seed cases (§3);
2. identify gaps and weak benchmarks (§4);
3. propose a verification matrix (§5);
4. identify the independent basis for each test (§5, column "Independent basis");
5. separate mechanics tests from idealisation tests (§7);
6. identify the evidence validation needs (§8);
7. propose tolerances per class (§6).

---

## 1. Definitions as applied in this project

| | Verification | Validation |
|---|---|---|
| Question | Have we solved the chosen equations correctly? | Are the equations and idealisations right for the physical structure? |
| Evidence | Closed forms, independent numerical routes, invariants, controlled errors | Physical tests, higher-fidelity models (shell FE), published comparisons, engineering judgement on applicability |
| Outcome | Pass/fail against a tolerance | A **measured difference with its sign**, and a statement of fitness for concept design over a stated range. No pass/fail on accuracy unless you set an acceptance band |
| Lives in | `tests/verification/` (automated, every build) and the runtime audits | `validation/` (studies and reports, versioned); not part of the build gate |
| Report wording | "Verified: implementation matches EQ-xx within T0" | "Idealisation P-xx compared with … differs by +x% over …" |

Runtime **audits** (02 §F) are a third, separate layer. They check every
individual calculation for internal consistency, and can make a single
result `CALCULATION INVALID`. They are not tests of the software, and passing
them is not validation.

## 2. Evidence chain

```mermaid
flowchart BT
  U[Units & input validation<br/>V-N*, B14] --> S
  S[Section properties<br/>B6, V-S*] --> CB
  EB[Effective breadth<br/>B13, V-EB*] --> CB
  B[Single-span beam closed form<br/>B2–B5, V-B*] --> CB[Composite stiffened beam]
  P[Plate panel<br/>B7, B8, V-P*] --> PANEL
  CB --> ONE[One-way stiffened panel<br/>V-E2E1]
  L[Load routing & tributary<br/>B1, V-L*] --> ONE
  ONE --> PANEL[Panel + plate check]
  K1[Stiffness solver = closed form<br/>V-K1] --> CONT[Continuous member<br/>B12b, V-K2]
  B --> K1
  CONT --> H[Two-level series path<br/>B12a/b, V-H*]
  PANEL --> H
  G[Circle geometry<br/>B11, V-C*] --> MB[Major bulkhead series path<br/>V-E2E3]
  H --> MB
  K1 --> X2[Two crossing members<br/>B9]
  X2 --> GRID[Representative grid<br/>V-K4, V-K5]
  GRID --> DECK[Deck grillage path<br/>V-E2E2]
  H --> DECK
  ETA[η estimate<br/>B10, V-E*] -.comparison only.-> GRID
  DECK & MB --> QD[Quick design<br/>V-Q*] --> OPT[Search<br/>V-O*]
  REC[Calc record & report<br/>V-R*] --- ONE & H & DECK & MB
  ST[Status logic<br/>V-U*] --- ONE & H & DECK & MB
```

Each higher block is only tested after the blocks beneath it pass. End-to-end
cases (V-E2E*) are then *hand-checkable at one representative member per
level* rather than black-box comparisons.

## 3. Review of the seed verification cases

Overall the seed set is good. The values are independently computed by a
second numerical route, and invariants and controlled errors are already
included. I found **no seed expected value that I believe is wrong**, so no
entry has been added to the resolution log. I checked B1–B13 by hand or by
re-derivation against the textbook pages listed in 02 §L.

| Case | Assessment | Weakness | Action |
|---|---|---|---|
| B1 | Correct; trivially simple | Tests arithmetic only | Keep; strengthen through V-L2 (area closure) |
| B2 | Correct. Roark 7th 2e confirmed (printed p. 193) | Symmetric, so it cannot detect mirrored-position or sign errors | Keep; add V-B5/B6 asymmetric patches |
| B3 | Correct. Roark 7th 2d confirmed (printed p. 193); C_L = L/√3 derived correctly | As B2 | Keep |
| B4 | Correct, including max deflection 0.1125 mm at x = 800 (Roark 7th 1d, printed p. 190, with a mirrored a) | — | Keep; strong case (tests the case-selection logic for a < l/2) |
| B5 | Correct; Roark 7th 1e confirmed | — | Keep |
| B6 | Correct (A, ȳ, I, Z, mass re-derived) | Only one section; NA well inside the web; no flat bar; no NA-in-plate case | Add V-S2 (flat bar), V-S3 (plate-only limit), V-S4 (NA in plate → EQ-W9) |
| B7 | Correct; Roark 7th 1a β 0.2874, α 0.0444 at a/b = 1 and β 0.6102, α 0.1110 at a/b = 2 confirmed (printed p. 502); T&W-K Table 8 confirmed (printed p. 120) | Tests only tabulated rows, so **interpolation is never exercised**. Also, if the tool *uses* Roark's table, comparing it to Roark's table is a transcription check (T0), not an accuracy test | Split into V-P0 (transcription, T0) and B7 (vs series, T1); add V-P5 at a/b = 1.5, which is not a Roark row |
| B8 | Correct; Roark 7th 8a confirmed (printed p. 508); T&W-K Table 35 confirmed (printed p. 202), including centre moment 0.0231 at b/a = 1 (R-001 premise confirmed) | As B7 | As B7 |
| B9 | Correct (27/35 split re-derived) | Single intersection; SS only | Keep; add V-K3b fixed-end variant and V-K4 multi-intersection |
| B10 | Correct (re-derived, including 0.503106) | Tests only that the idealisation is implemented; has no physical comparator, so it says nothing about suitability | Keep as Class I; add V-E2 (identity with the Navier fundamental) and validation comparison VAL-03 |
| B11 | Correct | d = R gives c = 0: is that "member exists with zero length" or "excluded"? | Define: \|d\| ≥ R → excluded with a message; \|d\| < R but c < c_min → excluded with a message (user c_min) |
| B12 | Correct; the most valuable seed case (exposes idealisation sensitivity) | Assumes side strips go straight to the boundary (stated) | Keep both variants; the report must show which applies |
| B13 | Formula and values correct (Faulkner PDF p. 11 confirmed) | Roark §8.12 gives lower b′/b for an apparently similar case (02 EQ-12); C_L for point loads unspecified | Keep; R-003 cap needs your decision (D-3) |
| B14 | Good list | Missing: mechanism (unsupported member), NA in plate, zero pressure (valid input; must give zeros, not 0/0 in fractions), overlapping members, loads outside the boundary | Extend (V-X*) |
| Tolerances T0–T3 | Sensible | T1 mixes "table vs table" and "implementation vs table"; no class for solver-vs-closed-form or series truncation | Refine (§6) |

**Status updates you may wish to record** (I have not edited
`verification_cases.md`, because no value is wrong): B2–B5 Roark case labels
are confirmed in the **7th edition** held. The B7/B8 "commonly tabulated"
columns are confirmed against Roark 7th and T&W-K 2nd ed. R-001's premise is
confirmed: T&W-K Table 35 gives 0.0231 qa² at the centre, printed p. 202.

## 4. Gaps and weak benchmarks

1. **No asymmetric or partial distributed load**, so the superposition and
   patch logic is untested. *Add V-B5, V-B6.*
2. **No interpolation test for plate coefficients.** *Add V-P5.*
3. **Transcription of table data is not tested independently.** *Add V-P0:
   a second person or a second transcription, compared cell by cell.*
4. **No multi-intersection grid with an independent answer.** *Add V-K4,
   whose Phase 0 values were computed by the force method.*
5. **No test that two independent implementations agree** (closed form vs
   stiffness). *Add V-K1.*
6. **No test of the status logic.** In particular, nothing shows that a
   failed audit *cannot* yield PASS/FAIL. *Add V-U2 (fault injection).*
7. **No report-consistency test.** *Add V-R1.*
8. **No end-to-end representative cases per structure type.** *Add V-E2E1–3.*
9. **No tests of quick design, rounding or search.** *Add V-Q*, V-O*.*
10. **No unit-boundary tests.** *Add V-N*.*
11. **Nothing distinguishes a verified idealisation from a validated one in
    the outputs.** Addressed by labelling: Class I tests are reported as
    "implemented as defined".

## 5. Verification matrix

**Classes:** M mechanics closed form · G geometry · I idealisation as defined
· Q invariant / limiting behaviour · X controlled error · N numerical method
(solver vs closed form, convergence) · S software behaviour (status, report,
search). **Tolerances:** see §6.

### 5.1 Units, sections, effective breadth

| ID | Test | Class | Independent basis | Expected | Tol. |
|---|---|---|---|---|---|
| V-N1 | Pressure 100 kPa entered → 0.1 MPa internally; w = 60 N/mm at s = 600 | M | Arithmetic | 0.1 MPa; 60 N/mm | T0 |
| V-N2 | Missing or contradictory unit → INPUT ERROR | X | Spec | Error | exact |
| B6 | Composite T section | M | Parallel axis; strip integration (set-up) | Seed values | T0 |
| V-S2 | Flat bar 150×10 on plate 500×8 (invented): A, ȳ, I, Z | M | Hand calc (to be produced with the stage, independently of the code) | Hand values | T0 |
| V-S3 | Web and flange → 0: I → b t³/12 of the plate alone; ȳ → t/2 | Q | Limit | Plate values | T0 |
| V-S4 | Heavy plate, small stiffener, so the NA lies in the plate: warning EQ-W9, no infinite Z | X/Q | Spec | Warning; σ by Mc/I | exact |
| V-S5 | I computed from the flange datum = I from the plate datum (AUD-09) | Q | Invariance | Equal | T0 |
| V-S6 | Mass per metre (B6) | M | ρ·A | 67.20 / 20.10 kg/m | T0 |
| B13 | Faulkner b_e/b at 4 C_L values | M | Faulkner Eq. (1) | Seed values | T0 |
| V-EB2 | C_L/b > √20: b_e capped at s; warning EQ-W5 | I | R-003 decision | b_e = s | T0 |
| V-EB3 | Faulkner method: b_e independent of t (vary t from 6 to 20 mm) | Q | Faulkner PDF p. 11 | Constant | T0 |
| V-EB4 | b_e from C_L(SS, L = 2000) = 559.32; C_L(FF) = 1154.70 → 428.57 | M | B3 + B13 | Seed values | T0 |
| V-EB5 | All 5 methods selectable; the selected one appears in the report | S | Spec | Present | exact |

### 5.2 Beams (closed form) and loads

| ID | Test | Class | Independent basis | Expected | Tol. |
|---|---|---|---|---|---|
| B1 | w = p·s | I/M | Arithmetic | 60 N/mm | T0 |
| B2, B3, B4, B5 | SS/FF, UDL and point load | M | Roark 7th T8.1 (✔), AWC DA6, set-up FE | Seed values | T0 |
| V-B5 | SS, L = 2000, w = 60 N/mm on 500–1500 | M | Three routes agree (Phase 0): Roark 2e superposition, the closed form wc(8L³ − 4Lc² + c³)/(384EI), and numerical double integration | R_A = R_B = 30 000 N; M_mid = 2.25×10⁷ N·mm; δ_mid = 4.453125 mm (EI = 2×10¹²) | T0 |
| V-B6 | SS, L = 2000, w = 60 on 0–800 | M | Roark 2e superposition and numerical integration (Phase 0) | R_A = 38 400, R_B = 9 600 N; M_max = 1.2288×10⁷ at x = 640; δ(1000) = 2.144000 mm | T0 |
| V-B7 | FF, L = 2000, w = 60 on 0–1000 | M | Roark 2d superposition = textbook 13/32, 3/32, 11/192, 5/192 wL² (Phase 0) | R_A = 48 750, R_B = 11 250 N; M_A = −1.375×10⁷, M_B = −6.25×10⁶ N·mm | T0 |
| V-B8 | Fixed–SS (Roark 1c/2c), UDL: R_fixed = 5wL/8, M_fixed = −wL²/8 | M | Roark 7th 2c (✔ text), AWC | 75 000 N; −3.0×10⁷ N·mm (L = 2000, w = 60) | T0 |
| V-B9 | Superposition: results(load A + B) = results(A) + results(B) | Q | Linearity | Equal | T0 |
| V-B10 | Mirror symmetry: load at a ↔ L − a swaps R_A/R_B and M_A/M_B | Q | Symmetry | Swapped | T0 |
| V-B11 | Point load a → 0: R_A → P, M → 0 | Q | Limit | — | T0 |
| V-B12 | Analytic extremes ≥ every plotted station value; location of max δ (B4: x = 800) | N | EQ-N1 | — | T2 |
| V-L2 | Rectangle: Σ tributary areas + edge strips = L_x L_y (AUD-04) | Q | Geometry | Equal | T3 |
| V-L3 | Equipment patch spanning 3 stiffeners: Σ distributed = P × factor | Q | Conservation | Equal | T3 |
| V-L4 | Amplification factor applied exactly once (×1.5 → all loads ×1.5; ×1 → unchanged) | S/Q | Spec | — | T0 |

### 5.3 Plate panel

| ID | Test | Class | Independent basis | Expected | Tol. |
|---|---|---|---|---|---|
| V-P0 | Transcribed coefficient tables = source tables, cell by cell | S | Second independent transcription, plus the page images (02 §L) | Identical | exact |
| B7 | SS plate vs Navier series | M | Series (set-up), T&W-K Table 8 | α 0.0444/0.1106; β 0.2873/0.6101 | T1 |
| B8 | Clamped plate vs FD + Richardson | M | Set-up FD; T&W-K Table 35 | Seed values | T1 |
| V-P3 | a/b → ∞ limits: β → 0.75 (SS), 0.50 (clamped edge) | M/Q | Strip theory; ∞ columns (✔) | — | T0 vs table |
| V-P4 | Panel entered as a < b is reoriented; results identical | Q | Notation | Equal | T0 |
| V-P5 | a/b = 1.5 (not a Roark row): interpolated β vs series value | N | Navier series (SS); FD (clamped) | Error reported; must be ≤ 1% | T1 |
| V-P6 | B7 concrete case δ/t = 0.72 → EQ-W1 warning, status unchanged | Q/S | Roark §11.11 | Warning | exact |

### 5.4 Stiffness solver, crossing members and η

| ID | Test | Class | Independent basis | Expected | Tol. |
|---|---|---|---|---|---|
| V-K1 | Stiffness solver reproduces B2–B5, V-B5–B8 (reactions, M, δ at all breakpoints) | N | Closed form (separate code path) | Equal | T0′ |
| V-K2 | Two-span continuous, B12b stiffener: end 18 750 N, middle 62 500 N | M | Three-moment / AWC continuous beam | Seed | T0′ |
| B9 | Two crossing SS beams | M | Force method (Udoeyo Ch. 10) | 7714.286 / 2285.714 N; 0.642857 mm | T0′ |
| V-K3 | B9 invariants: identical beams → P/2; ↑I₁ → ↑P₁; ↓L₁ → ↑P₁ | Q | Physics | — | T0 |
| V-K3b | B9 with beam 2 fixed–fixed: P₁/P₂ = (L₂³/192) / (L₁³/48) → P₁ = 10000·(27/192)/(27/192 + 8/48) | M | Force method | P₁ = 4576.27 N, P₂ = 5423.73 N | T0′ |
| V-K4 | **Discrete grid G-1:** x-beams span 2000 at y = 300, 900, 1500, 2100, 2700; y-beams span 3000 at x = 400, 1000, 1600; all SS; EI = 2×10¹² N·mm²; w = 60 N/mm on the x-beams only | M (for the idealisation as defined) | Force method with 15 unknowns (Phase 0, throwaway script) | Centre x-beam M(x = 1000) = 3.1707×10⁷ N·mm; δ = 6.5737 mm; Σ to y-beams = 146 018 N; node forces on the y = 1500 beam = −1397.6, −2296.6, −1397.6 N | T0′. **Re-derive independently before adoption** (e.g. hand reduction using symmetry, or a separate FE beam model) |
| V-K5 | Dense regular grid → orthotropic plate limit (T&W-K §88 Eq. (c), H = 0) | N/Q | Series | Centre δ converges toward the series value as spacing → 0 with EI/s fixed | Report trend; ≤ 2% at the finest grid (to be confirmed by trial) |
| V-K6 | Mechanism (member with one support only) → INPUT ERROR naming the member | X | Spec | Error | exact |
| V-K7 | AUD-05 independent compatibility on G-1 | Q | Closed form per member | Residual ≤ 1e-6 | T0′ |
| B10 | η implemented as defined | I/Q | Algebra | Seed | T0 |
| V-E2 | For C₁ = C₂, η₁ equals r₁₁ of the Navier series term | M (identity) | 02 EQ-21 derivation | Equal | T0 |
| V-E3 | η with C₁ ≠ C₂ raises EQ-W7 | S | Spec | Warning | exact |

### 5.5 Hierarchy and circular geometry

| ID | Test | Class | Independent basis | Expected | Tol. |
|---|---|---|---|---|---|
| B12a/b | Two-level path | I/Q | Statics; continuous-beam reactions | Seed | T3 & T0 |
| V-H3 | Three-level invented major-bulkhead-like path on a rectangle (to separate the hierarchy from the circle): Σ at each level and at the boundary | Q | Statics | Σ = applied | T3 |
| V-H4 | Support-flexibility ratio computed and EQ-W4 raised for a deliberately weak girder | S | Spec | Warning | exact |
| B11 | Chord | G/Q/X | Pythagoras | Seed | T0 |
| V-C2 | Σ strip areas (EQ-31) over all members + edge segments = πR² | G/Q | Analytic | πR² | T3 |
| V-C3 | Strip area between d₁ and d₂ vs numerical integration of c(d) | G | Independent integration | Equal | T0′ |
| V-C4 | c(d) = c(−d); monotone decreasing in \|d\| | Q | Symmetry | — | T0 |

### 5.6 Checks, status, report, quick design, search, end-to-end

| ID | Test | Class | Independent basis | Expected | Tol. |
|---|---|---|---|---|---|
| V-U1 | Utilisation arithmetic and governing selection (hand-computed for V-E2E1) | M | Hand | — | T0 |
| V-U2 | **Fault injection:** force each AUD to fail → status CALCULATION INVALID, never PASS/FAIL, and no utilisation colours drawn | S | Spec | Invalid | exact |
| V-U3 | Applicability warnings add the qualifier OUTSIDE VALIDATED RANGE without flipping PASS/FAIL; informational warnings change nothing (D-A) | S | Spec | — | exact |
| V-R1 | Every number in the report HTML = record value at stated precision (parse and compare) | S | Record | Identical | exact |
| V-R2 | Report contains: b_e method, BCs, routing rule, solver, criteria tagged USER-DEFINED, active P-xx list, EQ rows used | S | Spec | Present | exact |
| V-R3 | Save → load JSON → rerun gives an identical record (hash) | S | — | Identical | exact |
| V-Q1 | Ratios → dimensions before rounding | M | Arithmetic | — | T0 |
| V-Q2 | Rounding up to stock list and increment; minimum dimensions applied after | S | Spec | — | exact |
| V-Q3 | Generated section = manual entry of the same dimensions (identical record) | Q | — | Identical | exact |
| V-O1 | Enumeration result = brute force on a small grid (e.g. 4×4×4) | S | Brute force | Same design | exact |
| V-O2 | Infeasible grid → "no feasible design in grid" (no best design shown) | S/X | — | Message | exact |
| V-O3 | Best design re-run in the engine gives identical utilisations | S | Engine | Identical | exact |
| V-O4 | Tightening a constraint never decreases optimal mass | Q | Monotonicity | — | exact |
| V-O5 | Pruning on/off gives the same optimum | S | — | Same | exact |
| V-E2E1 | Minor bulkhead = B12a geometry with sections (invented): full run; hand calc of 1 stiffener, the girder and 1 plate panel | M/Q | Hand calc produced independently | Hand values | T0 / T1 (plate) |
| V-E2E2 | Deck 3-level invented case with one equipment load per routing type | Q + hand check of 1 member per level | Statics + hand | Σ | T3 |
| V-E2E3 | Major bulkhead invented case, R = 3500 | Q + hand check | Statics + chords | Σ | T3 |

## 6. Tolerance classes

| Class | Use | Tolerance | Rationale |
|---|---|---|---|
| T0 | Implementation vs the same closed form, evaluated independently | rel 1e-9 (abs 1e-9·scale for zeros) | Only floating-point round-off differs |
| T0′ | Two different exact algorithms (stiffness vs closed form; solver vs force method; numerical integration of an analytic integrand) | rel 1e-6 | Different operation order and conditioning; still effectively exact |
| T1 | Engine table-based value vs higher-accuracy series / FD | 1.5% (table rows), 1.0% after interpolation at intermediate a/b | Tables are 3–4 s.f.; documented 0.8% table error (R-001); Roark vs T&W-K differ by 0.36% (02 EQ-35) |
| T2 | Plotted stations vs analytic extremes | Analytic value must be ≥ all station values; location within one station spacing | Stations are for drawing only |
| T3 | Equilibrium / conservation | rel 1e-9 of total load | Exact in exact arithmetic |
| T-series | Truncated series used as a reference | State N and an estimated truncation error; require truncation error < T/10 of the tolerance used | e.g. B7 used 299 terms |
| exact | Software behaviour, status logic, rounding | Exact equality | Deterministic |
| — | Validation comparisons | No tolerance; report difference and sign | See §8 |

Runtime audit tolerances (02 §F) are the T3 and T0′ values above, applied
per calculation.

## 7. Mechanics tests vs idealisation tests

| Mechanics (class M, G): "is the equation right?" | Idealisation (class I): "is our simplification implemented *as defined*?" |
|---|---|
| B2–B9, B11, B13 (formula), V-B5–B8, V-S*, V-P3, V-K1–K3b, V-E2, V-C* | B1 (tributary), B10 (η), B12 (rigid-support series and the strip rule), V-EB2 (cap), V-K4 (torsion-free point-connected grid with pressure on one family), P-10 (clamped panel edges), EQ-26 routing |

In test output and the verification report, Class I passes are worded
"implemented as defined (not a statement of physical accuracy)". Each Class I
idealisation has a matching validation item in §8.

## 8. Validation plan: what evidence is needed

Each row is a **study**, run outside the build gate, with a written result
(difference and sign over a stated range) and a conclusion on fitness for
concept design. **Acceptance band (D-8, decided 2026-11-25): ±5%** on the
compared quantity at this stage, with the bias documented. Until FE or test
references are available, idealisations are best estimates and are reported
as *unvalidated*.

| ID | Idealisation tested | Reference evidence needed | Status of evidence |
|---|---|---|---|
| VAL-01 | One-way stiffened panel: tributary load + composite beam + b_e method | Shell FE of a plated stiffener panel (several span/spacing ratios, SS and clamped ends); Clarkson 1963 tests | FE: you or a colleague (outside this repository if it uses real data). Clarkson 1963: **not held** |
| VAL-02 | Effective breadth: Faulkner Eq. (1) vs s/2 vs full s | Schade 1951/53; Clarkson tests; shell FE strain distributions | Schade **not held**; Faulkner held (secondary source) |
| VAL-03 | Same-level load sharing: discrete torsion-free grid vs η vs orthotropic vs shell FE (plate twisting included) | Shell FE; SSC-270 comparisons; Clarkson 1965 | **Not held.** The Phase 0 comparison (02 EQ-21) is a *verification-level* comparison between idealisations, not validation |
| VAL-04 | Rigid-support series hierarchy vs coupled grid vs FE | Coupled grid (Stage 4) and shell FE of a two-level panel | Derived within the project |
| VAL-05 | Plate panel edge condition (clamped at stiffener lines) | FE of continuous plating over flexible stiffeners; end-panel effect | Derived within the project |
| VAL-06 | Circular boundary: short members near the hull, rigid boundary assumption | FE of a bulkhead sector including the hull ring | Requires FE; in-plane effects out of scope (stated limitation) |
| VAL-07 | Plate linear check at δ/t up to the warning threshold | Roark §11.11 large-deflection table (printed p. ~450, **TO CONFIRM**); Levy (Roark refs 30–34) | Roark held |
| VAL-08 | Equipment-load routing rules | FE of a foundation/stool on a stiffened panel | Derived within the project |
| VAL-09 | Overall: tool results vs an existing approved design method or spreadsheet | Your existing calculations | Useful evidence, but per the brief **not proof** of physical correctness; disagreements are investigated, not averaged away |

Validation evidence that would materially change the design of the tool:
VAL-03 (whether torsion-free grids are acceptably conservative or need a
torsion/plate-twist term) and VAL-02 (the default b_e).

## 9. Discrepancy procedure

When a test disagrees with a benchmark:

1. Reproduce it, and check units and sign convention (CV-1, CV-3).
2. Check that the assumptions match: boundary condition, load position,
   which side is "a" (Roark a = long side; T&W-K a = short side).
3. Re-derive the benchmark by its independent route.
4. Classify the cause: implementation / benchmark / units / assumptions /
   idealisation.
5. Record the outcome in the resolution log in `verification_cases.md` (ID,
   date, case, discrepancy, investigation, resolution). Expected values change
   **only** when the benchmark itself is shown to be wrong, with the evidence
   recorded.

## 10. Proposed new benchmarks: provenance

V-B5–B8, V-K3b and V-K4 values were computed in Phase 0 with short
throwaway scripts (awk), which were not saved in the project. Each was cross-
checked by at least two routes, except V-K4 (force method only). Before any
of them enters `verification_cases.md`, I propose that its expected values are
regenerated by an independent route and committed with the derivation, as
was done for the seed set. Nothing has been added to the seed file in this
phase.
