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
  plating/girders, schema v2 with v1 migration) implemented; both awaiting the
  engineering lead's review. Next: Stage 3 (circular boundary, major bulkhead).
  `npm test` (verification), `npm run build` (single file `dist/index.html`).
  Not yet pushed to GitHub. Node v26.13.1 LTS is in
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
  Whether Node.js or Python is installed on the Windows host was **not**
  verified at set-up. Check before committing to a stack.
- The intended end use includes offline, secure engineering environments: no
  runtime dependence on internet services or CDNs.
- No git repository has been initialised yet. Initialising one before writing
  code is recommended so every stage is reviewable.
