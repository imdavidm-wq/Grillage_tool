# Red-Team Review: Phase 0 Proposal

**Reviewed:** `docs/proposal/01_design_proposal.md`, `02_calculation_basis.md`,
`03_verification_and_validation.md` (as of 18:20, 2026-11-25).
`00_summary.md` was not present at review time.
**Reviewer role:** independent check. This review did not write the proposal.
**Method:** read all three documents in full; independently re-implemented the
headline calculations and all new proposed benchmarks; spot-checked Roark 7th
§8.12 against the PDF. Check scripts: `docs/review/checks/`.

## Verdict

**Strong proposal. Approve Stage 0 conditionally. Do not approve "build it
all".** The engineering reasoning is sound and well evidenced, and the
headline finding on η = K/ΣK is correct (independently reproduced). Five
issues should be fixed in the proposal before Stage 1 starts (R1–R5), and the
decisions listed at the end need the engineering lead's answers.

---

## What I independently confirmed

| Claim in proposal | My check | Result |
|---|---|---|
| Torsion-free orthotropic grid (T&W-K §88, H = 0): centre-member M = 3.12×10⁷ N·mm, δ = 6.50 mm, long-span share ≈ 0.27 (2000×3000) | Own Navier series, m, n ≤ 401 | **3.124×10⁷; 6.501 mm; 0.271** ✔ |
| Square 2000×2000: 1.85×10⁷ N·mm, 3.94 mm | Same | **1.852×10⁷; 3.938 mm** ✔ |
| V-K4 discrete 5×3 grid: M = 3.1707×10⁷, δ = 6.5737 mm, Σ to long beams 146 018 N; node forces −1397.6 / −2296.6 / −1397.6 N | Own force-method code, written separately (same method, independent implementation) | **3.1707×10⁷; 6.5737; 146 018; −1398 / −2297 / −1398** ✔ |
| V-B5, V-B6, V-B7, V-B8 (patch and fixed–SS cases) | Own beam FE (2000 elements) + direct integration | All agree within discretisation (≤ 1e-5 relative) ✔ |
| V-K3b: P₁ = 4576.27 N | Hand | ✔ |
| Roark 7th §8.12, case 2e: b′/b = 0.830 (l/b = 3), 0.897 (l/b = 4), printed p. 174 | Read from the PDF | ✔ values correct (but see M5 on the comparison) |

No error found in any seed or proposed benchmark value.

---

## Required changes before Stage 1 (R1–R5)

**R1. The proposal does not reflect Addendum B (GitHub Pages + save/load).**
§18 recommends a single-file offline app, which is compatible, but GitHub
Pages, the public-repository implications and the save/load design are not
addressed. Update §18 and the stage plan to cover:
(a) the build is served from GitHub Pages **and** works when opened from a
local file (test both: `https://` and `file://`);
(b) CSP and no-network rules still hold on Pages;
(c) the JSON project file: schema version, validation on load, a clear error
for bad or old files, a migration rule for old versions, and a round-trip
test (V-R3 exists; extend it to invalid and old-version files);
(d) deployment, e.g. a GitHub Actions build. Node is still needed locally for
tests (D-1).

**R2. Validity warnings must not sit beside a plain PASS.** 02 §F says
"warnings never change the status". That lets a result outside the method's
validity (plate δ/t > 0.5, plating compressive stress approaching buckling,
very short or deep members) display a clean **PASS**. The brief's intent is
that PASS/FAIL means a trustworthy calculation. Split warnings into:
- **applicability warnings** (EQ-W1, W2, W3, W6, possibly W4), which qualify
  the status, e.g. `PASS – OUTSIDE VALIDATED RANGE` (or block the verdict;
  your call, D-A);
- **informational** (W5, W7, W9, W10), which are listed only.
Update V-U3 accordingly.

**R3. The rigid-support series model is probably the largest real error, and
its fix is deferred too late.** P-07 treats every girder as rigid for the
members it supports. In real bulkheads and decks, girders are sized for
strength and are often *not* much stiffer than the stiffeners they carry, so
moments redistribute. The proposal flags this (EQ-W4) but defers the coupled
comparison to Stage 4. The beam-grid stiffness solver exists from Stage 2, and
a **coupled multi-level model uses the same machinery**: all members in one
stiffness model, compatible at intersections, still reporting reactions level
by level. That is *not* the "single stiffness fraction" the brief warns
against; it is the physical load path. Recommend: coupled solve becomes
**Method B for multi-level structures from Stage 2**, with the rigid-support
series model kept as the hand-checkable **Method A**, and the difference
reported. VAL-04 then becomes cheap.

**R4. State the η finding relative to its reference.** "η = K/ΣK is
unconservative by 20–27% for central members" is correct **relative to a
torsion-free, point-connected grid with all pressure on one family**. That is
an idealisation compared with an idealisation. Plate twisting stiffness (H > 0)
lowers central moments substantially; an isotropic plate is the extreme case.
The direction of the real error is therefore a validation question (VAL-03),
as the proposal partly says. Two further points:
- **The one-way "not a bound" result is real but small and layout-dependent.**
  The grid exceeds one-way by 5.7% for the V-K4 layout but only by **2.1%**
  with members on a 500 mm grid (3.064×10⁷ vs 3.0×10⁷; my check). Report it as
  "can slightly exceed".
- **Cheap bracketing evidence is available now:** run the existing T&W-K §88
  series with a nominal H > 0 (e.g. plate-only twisting rigidity) to show
  sensitivity. Add as V-K5b (comparison, no pass/fail).
Recommendation unchanged: discrete grid as the acceptance basis, η as a
labelled estimate. Only the wording changes.

**R5. Thin Stage 1 to a true minimum, and write `00_summary.md`.** Stage 1
currently holds five b_e methods, three end conditions, plate interpolation,
the full Mathcad report, status logic and a UI. §21 then adds 13 more
requirements (load cases, net/gross, material per level, etc.). That conflicts
with the brief's "simplicity rather than maximum functionality". Ask for an
explicit **Stage 1 minimum** list (suggested: full / user / Faulkner b_e with
the Clarkson s/2 sensitivity line; SS and FF only; uniform + point + patch;
plate 1a/8a; status + audits; report; save/load) and a **deferred list**. The
decisions D-1 … D-9 are scattered across the documents; `00_summary.md` should
collect them in one table before approval.

---

## Moderate issues

**M1. Method A vs B are not fully independent.** EQ-23 recovers internal
M/V/δ within elements from the same closed-form element-load solutions as
Method A. A shared error in EQ-17/18 would pass both. V-K1 should compare
stiffness-only quantities (nodal displacements, reactions) and rely on the
external seed values (set-up FE / series), not A-vs-B agreement alone.

**M2. Effective breadth under point and patch loads (EQ-13).** Using the
uniform-load C_L for equipment-loaded members contradicts the same source:
Schade/Faulkner say effective breadth is *lowest* under concentrated loads.
Members dominated by equipment loads are where this bites (plate-side stress
and deflection). Minimum: a warning when point loads dominate; better, default
those members to the Clarkson s/2 line.

**M3. No local plate check under equipment on plating.** Routing (a) turns a
footprint into pressure on the plate, but the plate check only covers uniform
load over the whole panel (Roark 11.4 1a/8a). A patch on a panel needs its
own case (Roark 11.4 has partial-load cases, TO CONFIRM which), or the tool
must say that it is not checked.

**M4. Equipment routing (b) duplicates (a) and ignores stiffness.** Splitting
a patch "by overlap area" over several stiffeners is essentially route (a).
For a stiff foundation spanning several stiffeners, the split depends on
relative stiffness, not area. Clarify (a)/(b)/(c), or let (c) use the grid
solver.

**M5. The Roark vs Faulkner b_e comparison is not like-for-like.** It quotes
Roark at l/b = 3 and 4 against Faulkner at 3.33. At equal ratios: l/b = 3:
Roark **0.830** vs Faulkner **0.900**; l/b = 4: **0.897** vs **0.978**. Roark is
consistently about 8% lower. The conclusion stands; correct the numbers.

**M6. Audit tolerances on ill-conditioned grids.** Heavy girders with light
stiffeners give stiffness ratios of 10³–10⁵. AUD-05 (1e-6·max δ) and AUD-06
(1e-9) could then flag `CALCULATION INVALID` spuriously, or pass an inaccurate
solve. Add a condition-number estimate and a test case with an extreme
stiffness ratio.

**M7. Provenance of Phase 0 numbers.** The EQ-21 table and V-B5–B8 / V-K4 came
from throwaway scripts that were not saved, yet they drive the main
recommendation. They are now independently reproduced (`docs/review/checks/`);
commit derivations with any benchmark adopted, as 03 §10 proposes.

## Minor

- P-05 ("pressure to the closer-spaced family") is undefined when spacings
  are equal (as in B10). Define a tie rule or require a user choice.
- V-K4 labels mix "x-beams" and "y-beams" with spans in a confusing way;
  restate with a sketch.
- EQ-W4 threshold ρ_s = 0.2 needs justification, or becomes moot under R3.

## What the proposal does particularly well (keep)

Topology-not-code for the three structure types; the independent
compatibility audit (AUD-05); the calculation record as the single source of
truth for UI and report; Faulkner exception (b) and the pressure-side input;
the transcription check V-P0; fault-injection testing of the status logic;
bounded enumeration for optimisation with a "no feasible design" answer;
honest TO CONFIRM marking.

## Decisions needed from the engineering lead

| ID | Decision | Reviewer suggestion |
|---|---|---|
| D-1 | Install Node.js LTS (portable zip, no admin) for development | Yes |
| D-3 | Faulkner b_e capped at s | Yes, with a warning |
| D-5 | Combine plate local and stiffener plate-fibre stress? | Report separately; offer the sum as an option |
| D-7 | Circle (major bulkhead) before crossing grid (deck)? | Your priority |
| D-8 | Validation acceptance band | Set after the first VAL study |
| D-9 | Material defaults | Approve explicit values, or none |
| D-A (new, R2) | Applicability warnings: qualify PASS, or block the verdict? | Qualify: `PASS – OUTSIDE VALIDATED RANGE` |
| D-B (new, R3) | Coupled multi-level solve as Method B from Stage 2? | Yes |
| D-C (new, R5) | Approve a thinned Stage 1 scope | Yes |
