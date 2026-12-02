# Project: Preliminary Stiffened-Panel / Grillage Assessment Tool

A local engineering calculator for preliminary structural design of stiffened
plate and grillage structures in submarines (major bulkheads, decks, minor
bulkheads) under local lateral loads. It is a concept-design exploration tool,
not a substitute for FE analysis or detailed design substantiation.

**The authoritative requirements are in `brief/design_brief.md`. Read it in full
before doing anything else.** `brief/earlier_prescriptive_spec_v0.md` is an
older, superseded draft, kept for context only.

## Current status

- Phase 0 proposal approved 2026-11-25 (`docs/proposal/`, with
  `04_revisions_after_review.md` governing where documents differ). Decisions
  are in the `00_summary.md` decision log. **Stage 1** (one-level panel, 04 §5)
  and **Stage 2** (girders: Method A series + Method B coupled grid, equipment on
  plating/girders, schema v2 with v1 migration) and **Stage 3** (circular
  boundary / major-bulkhead template: chords, EQ-31 strip areas, EQ-33 routing,
  schema v3 with v2 migration; `src/engine/geometry.ts`) plus **transverse
  stiffeners** as a third family on either boundary (D-D; P-21/P-22; schema v4;
  generic multi-level path `multiLevel` in `run.ts`) and **auto-run** (D-E)
  implemented; all awaiting the engineering lead's review. **Feedback round 1**
  (plan approved 2026-11-30): step 1 done (schema v5: Method A order by stiffness
  P-24, plateSpansTo auto P-23, sliver-bay input error P-25; regression and
  Parsanejad SG-1 validation suite in `tests/validation/`, run by `npm test`);
  step 2 done (input rail + dialogs, one-screen layout, panelPlane bulkhead/deck
  member names, plan labels VS/TS/HG and line width by relative I); step 3 done (Deflection tab: contour + 3D with
  true-scale magnification, field EQ-N5 in `engine/field.ts`; Load path tab:
  flow diagram + ledger meanings; Cross-section & b_e check, EQ-W19); step 4 done (Word .docx
  export: report body HTML converted to WordprocessingML with native OMML
  equations and PNG figures; own stored-ZIP writer, no new dependency); step 5 done (learning mode:
  (i) explanations from `src/ui/learn/content.ts`, guided tour, warning
  explanations); all awaiting review;
  3D export, CSV batch and axial/buckling are in `docs/ideas_backlog.md`.
  **Stage 4** implemented 2026-11-30 (vertical girders crossing the
  horizontal girders, P-26 joint primary level in Method A, deck structure
  type, schema v6, η = K/ΣK comparison with AUD-07/EQ-W7, B10/V-E2/V-E3/V-K5
  verification, R-007); awaiting review. **Stage 5** implemented
  2026-11-30 (Explore tab: quick design from user ratios with stock/increment/
  minimum rounding EQ-Q1/Q2, find h_w scan with monotonicity check,
  ±10 % sensitivity, baseline stored in the project file; schema v7;
  `src/engine/quick.ts`; R-008); awaiting review. SG-1 (Parsanejad 1972) is an app example and is
  validated against thesis Fig. 20 (R-009; scanned pages read by rendering
  them to images). **Method C** (tributary-area hand check, P-27/EQ-28,
  `src/engine/methodC.ts`) shown beside A and B with a "Method check"
  example (R-010). **Stage 6** implemented 2026-12-01 (Design search tab:
  exhaustive grid search with exact early stop on the inner depth, mass or
  mass + member penalty, Pareto scatter, apply best as an ordinary design;
  `src/engine/search.ts`; R-011); awaiting review. All proposal stages are now
  implemented. **Feedback round 2** (2026-12-02): position lists tolerate commas and the
  last valid plan stays under input errors (EQ-W21 for bays without transverses); design-search
  proof `docs/review/optimiser_proof.md` + V-O6/V-O7 + "Verify by full enumeration" (R-012);
  report section 2 "Method" (formulas of Methods C/A/B, worked Method C span; sections renumbered);
  Post-processing tab (was Deflection): M, V, member σ, von Mises (plot only, EQ-P1/P2,
  `src/engine/stress.ts`) with click-to-pin probes; awaiting review. Next items are in
  `docs/ideas_backlog.md`.
  `npm test` (verification + validation/regression), `npm run build` (single file `dist/index.html`).
  Repository: https://github.com/imdavidm-wq/Grillage_tool (public hosting
  rules apply). Reference PDFs, page excerpts and `references/_index/*.txt` are
  local only and git-ignored (decided 2026-11-26); never add them back. Node v26.13.1 LTS is in
  `%LOCALAPPDATA%\Programs\node-v26.13.1-win-x64` (on the user PATH; a fresh
  shell may need that folder added to PATH explicitly). Update this line when
  the phase changes.

## Folder map

| Path | What it is |
|---|---|
| `brief/` | Design brief (authoritative), superseded v0 spec, kickoff prompt |
| `references/reference_register.md` | Library of sources: what is present, what is missing, where to look (tables, PDF pages) |
| `references/core_mechanics/`, `references/ship_structures/` | Reference PDFs. Open-access items were downloaded at set-up. Licensed textbooks (Roark, Timoshenko & Woinowsky-Krieger, Hughes, etc.) are added by David and **may not be present**; check before relying on them |
| `references/_index/*.txt` | Machine-extracted text of the PDFs with `=== PDF page N ===` markers. Use it to **search**, then read the actual PDF pages before citing. Extraction quality on scanned documents is imperfect |
| `references/project_notes/` | Calculation philosophy, assumptions log, seed verification cases, terminology, set-up research notes |
| `references/project_notes/setup_checks/` | Set-up evidence: the script and output that independently checked the seed benchmark values. Not application code; never import it |

## Standing rules (from the brief, condensed; the brief governs)

1. **Evidence categories.** Every equation is one of: *Referenced equation*,
   *Derived equation* (show the derivation), *Engineering idealisation*,
   *User-defined criterion*, or *Software/numerical method*. Never present an
   idealisation as if a reference states it.
2. **Citations must be checked.** Do not quote a table, equation or page number
   from memory as if it were verified. If the source PDF is not in the folder,
   mark the citation `TO CONFIRM` and say which document and edition is needed.
   Say whether a page number is the *PDF page* or the *printed page*.
3. **Equilibrium is a hard gate.** A calculation that fails an equilibrium,
   compatibility or numerical audit is reported as **CALCULATION INVALID**,
   never PASS or FAIL.
4. **Verification ≠ validation.** Passing tests shows the equations are solved
   correctly. It does not show the idealisation fits the physical structure.
   Keep the two separate in code, tests and reports.
5. **Benchmarks are not adjusted to fit the code.** If results disagree with a
   benchmark, find out whether the implementation, the benchmark, the units, the
   assumptions or the idealisation is at fault, and record the resolution in
   `references/project_notes/verification_cases.md`.
6. **No silent choices.** Effective breadth method, boundary conditions, shear
   area convention, section datum, etc. are explicit, selectable where
   sensible, and shown in the calculation report.
7. **No invented compliance.** Do not claim conformity with any design standard.
   Generic placeholders (allowable factors, deflection limits) are labelled as
   placeholders or user-defined criteria.
8. **Optimisation never changes the acceptance calculation.** It only searches
   the design space; the verified engine decides feasibility.

## Data handling

- This repository must stay **generic and unclassified**. Do not add real vessel
  data: scantlings, design pressures, drawings or programme information. Example
  and test inputs must be invented, round-number cases.
- Do not add personal contact details to any file.
- Licensed textbook PDFs are for local reference only. Do not reproduce long
  passages from them in project files; cite location and paraphrase.

## Environment notes (observed at set-up)

- David's machine is Windows; the folder sits under `Documents\Grillage tool`.
  Node.js is installed (see Current status); Python is not.
- The intended end use includes offline, secure engineering environments: no
  runtime dependence on internet services or CDNs.
- Git is initialised; each stage is committed separately for review.
- Windows PowerShell 5.1 reads UTF-8 files without a BOM as ANSI and corrupts
  non-ASCII characters (→, ≤, §). Edit source files with the editor tools or
  Git Bash `sed`, not `Get-Content`/`Set-Content`.
