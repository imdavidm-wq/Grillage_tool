# Calculation Philosophy

> **Status:** written by the author (David Morris) and carried over verbatim from the
> brief's attachments. Claude Code may propose amendments in the design
> proposal, but must not edit this file silently. Record agreed changes with a
> date and reason in the change log below.

- **Purpose:** preliminary sizing and design exploration, not final substantiation.
- **Structural philosophy:** follow the physical load path and maintain equilibrium.
- **Primary method:** simplified elastic load sharing/compatibility where justified.
- **Secondary method:** independent tributary-width beam check for transparency and verification.
- **Hierarchy:** members at different structural levels should transfer reactions rather than automatically participate in one global stiffness fraction.
- **Plate:** both carries lateral load and contributes to composite stiffener properties.
- **Scantling generation:** sizing heuristics generate candidates; the structural calculation determines acceptability.
- **Optimisation:** optimisation searches the design space but never changes the acceptance calculation.
- **Evidence:** sourced theory, derived relationships, engineering assumptions and user criteria must remain distinguishable.
- **Verification:** every major calculation module requires at least one independently calculable benchmark.

## Change log

| Date | Change | Reason | Agreed by |
|---|---|---|---|
| 2026-11-25 | Created at project set-up from the brief | — | — |
| 2026-11-25 | "Primary method" for crossing members at the same level = discrete compatibility at the actual intersections. η = K/ΣK kept only as a labelled Rankine–Grashof comparison. The one-way method is an independent check, not a bound, for two-way grillages | Proposal 02 EQ-21: η is the exact split of the fundamental harmonic only, and underestimates central-member moments by about 20–27% in the cases checked | Engineering lead, Phase 0 review ("use best guesses") |
