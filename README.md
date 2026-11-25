# Grillage tool: project folder

Preliminary structural design and assessment tool for submarine stiffened
plate and grillage structures (major bulkheads, decks, minor bulkheads).
Set up on 2026-11-25, ready for Claude Code to start Phase 0 (design proposal).

## Layout

```
Grillage tool/
├── CLAUDE.md                     ← read automatically by Claude Code every session
├── README.md                     ← this file
├── brief/
│   ├── design_brief.md           ← authoritative brief (your wording)
│   ├── earlier_prescriptive_spec_v0.md   ← superseded draft, ideas only
│   └── claude_code_kickoff_prompt.md     ← prompt to start Claude Code
└── references/
    ├── reference_register.md     ← library status + where to look + equation register template
    ├── core_mechanics/           ← open-access PDFs downloaded; add Roark, Timoshenko etc. here
    ├── ship_structures/          ← Faulkner 1973 reports downloaded; add Hughes, Paik etc. here
    │   └── excerpts/             ← page images of Faulkner's effective-breadth equation and figure
    ├── _index/                   ← searchable text of each PDF, with page markers
    └── project_notes/
        ├── calculation_philosophy.md
        ├── assumptions.md
        ├── verification_cases.md ← 14 seed benchmarks with independently checked values
        ├── terminology.md
        ├── research_notes.md     ← set-up findings (non-binding)
        └── setup_checks/         ← script + output that checked the benchmark values
```

## Before starting Claude Code

1. **Add your licensed textbooks.** Lists and suggested file names are in
   `references/core_mechanics/_ADD_LICENSED_COPIES_HERE.md` and
   `references/ship_structures/_ADD_LICENSED_COPIES_HERE.md`. Roark and
   Timoshenko & Woinowsky-Krieger matter most. Short chapter extracts (e.g.
   Roark Table 8.1 and Table 11.4) are much easier for Claude Code to use than
   whole books.
2. **Optionally fetch the open items that could not be downloaded at set-up**
   (links in the same files): SSC-270, Williams 1969, NCRE R611, NSWCCD 1997.
3. Open a terminal in this folder, start Claude Code, and paste the prompt from
   `brief/claude_code_kickoff_prompt.md`.

## Application (Stage 1)

The tool is a single static HTML file with no server and no network access.

| Task | Command (from this folder, Node LTS on PATH) |
|---|---|
| Install dependencies (once) | `npm install` |
| Run the verification tests | `npm test` |
| Develop with live reload | `npm run dev` |
| Build the deliverable | `npm run build` → `dist/index.html` |

`dist/index.html` can be opened directly from disk (double-click) or published
on GitHub Pages; `.github/workflows/pages.yml` builds, tests and publishes on
each push to `main` once the repository is on GitHub. Project files (`*.json`)
are saved to and opened from your own computer and are never stored in the
repository.

Source layout: `src/engine/` (calculation, pure functions), `src/report/`
(calculation report), `src/ui/` (interface), `tests/verification/`
(benchmarks, IDs from `docs/proposal/03_verification_and_validation.md`).
