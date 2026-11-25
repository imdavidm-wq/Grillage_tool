# Assumptions Log

Every assumption the tool relies on is recorded here with its category, basis
and status. The calculation report should be able to list the active
assumptions for any run.

**Category:** Scope · Engineering idealisation · Default value · User-defined criterion · Software/numerical method
**Status:** Stated by author · Proposed · Accepted · Rejected · Superseded

> At set-up this log holds **only** what the author has stated (in the brief or
> the superseded v0 spec), plus open questions. Proposed assumptions belong in
> the design proposal and come here once agreed.

## A. Stated by the author

| ID | Assumption | Category | Basis | Status |
|---|---|---|---|---|
| A-01 | Preliminary design and exploration tool, not final substantiation and not a replacement for FE analysis | Scope | Brief: Overall Goal; Engineering Status | Stated by author |
| A-02 | One representative grillage or stiffened panel is assessed at a time | Scope | Brief: Overall Goal | Stated by author |
| A-03 | Three structure types: major bulkhead, deck, minor bulkhead, with load paths that can differ (not three skins over one calculation) | Scope | Brief: Overall Goal; Different Structure Types | Stated by author |
| A-04 | Local lateral loads only (pressure and equipment loads); no global hull-girder bending | Scope | v0 spec, line 1 (superseded document; **confirm still intended**) | Stated by author (v0) |
| A-05 | Elastic analysis for V1; ultimate strength / buckling are future capability | Scope | Brief Appendix A notes on Paik & Thayamballi | Stated by author |
| A-06 | Units: SI (mm, N, MPa, kg) | Software/numerical method | v0 spec §1 (**confirm**) | Stated by author (v0) |
| A-07 | Equipment loads may need user-editable dynamic / shock amplification factors | User-defined criterion | v0 spec §5 (**confirm**) | Stated by author (v0) |
| A-08 | Allowable stresses come from a user-defined yield strength and allowable factors; the deflection limit is user-defined (e.g. L/250 in the v0 spec). These are placeholders, not rule values | User-defined criterion | Brief: Engineering Status; v0 spec §6 | Stated by author |
| A-09 | Effective breadth method is explicit and selectable (full tributary, user-defined, multiple-of-thickness rule, elastic formulation were the options named) and is shown in the report | Engineering idealisation | Brief: Plate Behaviour | Stated by author |
| A-10 | Members crossing a circular boundary use the geometric chord length, not the diameter | Engineering idealisation | Brief: Different Structure Types (Major Bulkhead) | Stated by author |
| A-11 | Equipment loads are not all distributed by the same rule; they may load plating, several stiffeners, a stool/foundation, or a primary girder | Engineering idealisation | Brief: Different Structure Types (Deck) | Stated by author |
| A-12 | Members at different hierarchy levels transfer reactions; they do not automatically share one global stiffness fraction | Engineering idealisation | Brief: Analysis Methods; calculation_philosophy.md | Stated by author |

## B. Open questions for the design proposal

To be answered (with reasoning) in the proposal, then moved to section A or C.

1. Boundary conditions of stiffeners and girders at their supports (clamped,
   simply supported, partial fixity) for each structure type, and how the user
   selects them.
2. Plate panel edge conditions between stiffeners, and when a long panel is
   treated as a clamped strip.
3. Load-sharing idealisation between orthogonal members of the same level
   (the brief's η formula or an alternative). See research_notes.md §2.
4. Effective breadth definitions: which options are offered, the default, and
   where "points of zero moment" come from for each boundary condition.
5. Whether plate bending stress and stiffener bending stress at the plate
   fibre are combined, and if so how.
6. Shear area convention and section-property datum.
7. The edge condition of a major bulkhead at the pressure hull, and whether
   in-plane effects at that boundary are out of scope (to be stated as a
   limitation).
8. Material property defaults (E, ν, density), which are Default values and
   must be labelled as such.
9. The small-deflection limit for the plate check, and what the tool does when
   it is exceeded (warning vs CALCULATION INVALID).

## C. Agreed assumptions (after proposal review)

| ID | Assumption | Category | Basis / derivation | Consequence if wrong | Status |
|---|---|---|---|---|---|
| P-01 | Linear elastic, small displacement, static | Engineering idealisation | Scope A-05; plate δ/t warning EQ-W1 | Large-deflection plate response misstated | Accepted 2026-11-25 |
| P-02 | Euler–Bernoulli members; shear deformation neglected in V1 | Engineering idealisation | Roark 7th §8.10 (printed p. 166); warning EQ-W3 | Deflection underestimated for deep, short members | Accepted 2026-11-25 |
| P-03 | Attached plate over b_e; prismatic section per member | Engineering idealisation | Faulkner 1973 Part I | Hogging-zone stresses misstated | Accepted 2026-11-25 |
| P-04 | Pressure to level-1 members by tributary strips; outer strips to boundary | Engineering idealisation | B1, B12 | Two-way plate action near supports ignored | Accepted 2026-11-25 |
| P-05 | In a crossing grid, pressure applied to the closer-spaced family | Engineering idealisation | T&W-K printed p. 120; Roark Table 11.4 ∞ columns | Load split misstated for near-square panels | Accepted 2026-11-25 |
| P-06 | Member torsion and plate twisting neglected in grids (H = 0) | Engineering idealisation | proposal 02 EQ-21 | Central-member moments differ by tens of %; to be validated (VAL-03) | Accepted 2026-11-25 (unvalidated) |
| P-07 | Higher-level members are rigid supports for the level below | Engineering idealisation | Series model; warning EQ-W4 | Moment redistribution missed for flexible girders | Accepted 2026-11-25 |
| P-08 | Reactions transfer as point loads at intersections; NA offsets ignored | Engineering idealisation | Statics | Minor | Accepted 2026-11-25 |
| P-09 | Boundary is a rigid line support; end condition SS or fixed per member | Engineering idealisation | — | Partial fixity not represented; sensitivity shown | Accepted 2026-11-25 |
| P-10 | Interior plate panels clamped at stiffener lines (default); SS selectable | Engineering idealisation | Symmetry; MIT 2.080J L7 PDF p. 110 | End panels less restrained; SS value reported | Accepted 2026-11-25 |
| P-11 | Span = centre-to-centre of supports; brackets not modelled in V1 | Engineering idealisation | — | Conservative for bracketed members | Accepted 2026-11-25 |
| P-12 | Effective breadth by the selected method (default Faulkner Eq. (1)), **capped at b_e ≤ s** | Engineering idealisation | Faulkner PDF p. 11; R-003 decision | Deflection / plate-side stress misstated; s/2 sensitivity shown | Accepted 2026-11-25 (cap decided by engineering lead) |
| P-13 | σ = M/Z at named fibres; τ = V/(h_w t_w) | Engineering idealisation | proposal 02 EQ-40/41 | Peak shear underestimated slightly | Accepted 2026-11-25 |
| P-14 | Equipment amplification factor user-defined, applied once | User-defined criterion | A-07 | — | Accepted 2026-11-25 |
| P-15 | Allowables user-defined (f·σy; τ via σy/√3); no defaults | User-defined criterion | A-08 | — | Accepted 2026-11-25 |
| P-16 | No material defaults | Default value | D-9 | — | Accepted 2026-11-25 |
| P-17 | Internal units N, mm, MPa, kg; conversion at the boundary only | Software/numerical method | A-06 | — | Accepted 2026-11-25 |
| V-ACC | Validation acceptance band ±5% at this stage; unvalidated idealisations reported as such | User-defined criterion | D-8 | — | Accepted 2026-11-25 |
