# 00 Summary: Phase 0 Design Proposal

**Preliminary stiffened-panel / grillage assessment tool · 2026-11-25 · for
review.** Details: `01_design_proposal.md` (approach), `02_calculation_basis.md`
(every equation, classified and sourced), `03_verification_and_validation.md`
(V&V).

## Recommended approach

- **One hierarchical engine, three templates.** A structure is plate →
  ordered levels of member families → boundary. Major bulkhead, deck and
  minor bulkhead differ in *topology data* (levels, same-level crossing or
  series support, rectangular or circular boundary, load routing), not in
  separate code paths. That avoids "three skins" without tripling the
  verification work.
- **Two independent methods in every level.** Method A is one-way tributary
  with Roark closed forms, hand-checkable. Method B is a small
  direct-stiffness beam grid for continuous and crossing members. For
  single-span members they must agree, which gives built-in cross-verification.
- **Series between levels, compatibility within a level.** Reactions pass
  up as point loads at real intersections. The rigid-support assumption is
  flagged by a support-flexibility ratio.
- **Hard audit gate.** Status order: `INPUT ERROR` → `CALCULATION INVALID` →
  `PASS`/`FAIL` + warnings. The compatibility audit recomputes each member
  independently instead of trusting the solver.
- **Report = rendering of one calculation record.** Symbolic → substituted →
  result, every step tagged REF / DER / IDL / USR / NUM with its source.
  HTML with native MathML, printed to PDF from the browser.
- **Stack:** a single-file offline web app (TypeScript, Preact, SVG) built
  to one `grillage-tool.html`. It has no server, no network access and no
  installation for users; tests run in Vitest plus an in-browser verification
  page. **Node.js and Python are not installed on this machine**, so
  development needs Node LTS (user-level install).
- **Staged:** (1) verified one-way core with report → (2) series hierarchy
  and equipment loads → (3) circular boundary → (4) same-level crossing grid
  → (5) quick design → (6) enumeration search. Each stage is gated by its
  verification cases.

## Main changes to your approach

1. **η = K/ΣK is demoted from "preferred" to a labelled quick estimate.** I
   show (02 EQ-21) that it is exactly the split of the *fundamental Fourier
   harmonic* of T&W-K's torsion-free orthotropic gridwork (§87–88). For real
   uniform pressure it **underestimates the central member's moment by about
   20–27%** in the cases checked: 2.51 vs 3.12–3.17 ×10⁷ N·mm for B10a,
   confirmed by an independent discrete force-method model. Same-level
   crossing members are therefore solved by discrete compatibility at the real
   intersections.
2. **The one-way method is an independent check, not a bound.** In the same
   torsion-free grid the central member exceeds even its full one-way
   tributary moment (3.17 vs 3.0 ×10⁷ N·mm). Whether real plating twist
   removes this is a validation question (VAL-03).
3. **Effective breadth** uses Faulkner Part I (shear lag), never Part II
   (compression), with an s/2 (Clarkson) sensitivity. Roark §8.12 disagrees
   with Faulkner for a similar case, and the reason is explained rather than
   picked silently. "k·t" is offered only as a labelled legacy convention.
4. **Pressure side is a required input.** With pressure on the plated side,
   the plating is in compression at midspan, and Faulkner's own exception
   (PDF p. 14) then calls for compression effective width. The tool warns.
5. **Google Sheets / Apps Script is not recommended** for this tool
   (offline/secure use, testability, equations and reports).
6. The Mathcad-style detail is shown for one representative member per
   family, with the rest tabled, so that the report stays checkable.

## Top risks

| Risk | Mitigation |
|---|---|
| Idealisation error (torsion-free grid, rigid supports, b_e) exceeds the precision that verification implies | Idealisation-sensitivity outputs; validation studies VAL-02/03/04 early (needs FE or test data you have) |
| Table transcription errors pass every self-consistency test | Independent second transcription (V-P0); series/FD cross-checks |
| Scope creep into buckling/ULS before the elastic core is verified | Stage gates; compression and slenderness *warnings* only in V1 |
| Over-trust of "PASS" | Persistent "preliminary tool" labelling; criteria tagged USER-DEFINED; no standard claimed |
| Tool environment on secure machines | Single HTML file, no runtime dependencies; to be confirmed with your IT |

## Decisions I need from you

| ID | Decision | My recommendation |
|---|---|---|
| D-1 | Stack: offline single-file TypeScript web app; install Node LTS (user-level) for development | Approve |
| D-2 | η demoted to a comparison; discrete crossing-beam grid as the same-level method | Approve |
| D-3 | Default effective-breadth method and the cap (R-003) | Faulkner Eq. (1), capped at s, with an automatic s/2 sensitivity line |
| D-4 | Default plate panel edge condition | Clamped at stiffener lines, with an SS sensitivity value |
| D-5 | Combined plate stress at stiffener lines | Report separately; algebraic sum as an optional user criterion |
| D-6 | Criteria format: σ_allow = f·σy per check, τ via σy/√3, deflection L/n: all user-entered, no defaults | Approve |
| D-7 | Stage order: circle (major bulkhead, series) before crossing grid (deck) | As proposed, unless decks are more urgent |
| D-8 | Validation acceptance band | e.g. ±15% on governing utilisation with documented bias, to be set by you |
| D-9 | Material defaults (E, ν, ρ, σy) | None; or your approved values, tagged DEFAULT |
| D-10 | Confirm v0-derived scope: local lateral loads only (A-04), SI units (A-06), amplification factors (A-07) | Confirm |
| D-11 | Initialise git before Stage 1 | Yes |
| D-12 | Bulb flats and angles deferred until after Stage 5 | Yes |
| D-13 | Warning thresholds (δ/t 0.5; L/h 10; support-flexibility 0.2; 0.75σ_cr) as placeholders | Approve as placeholders |

## Decision log (Phase 0 review, 2026-11-25)

The engineering lead decided D-3 (cap) and D-8. For every other decision the
instruction was "use best guesses", so the recommendation above is adopted.

| ID | Outcome |
|---|---|
| D-1 | Adopted: offline single-file TypeScript app. Installing Node LTS is still to be confirmed before it happens |
| D-2 | Adopted: η is a comparison only; discrete crossing-beam grid is the same-level method |
| D-3 | **Decided:** b_e capped at full spacing (b_e ≤ s); R-003 resolved. Default method: Faulkner Eq. (1), with an s/2 sensitivity line |
| D-4 | Adopted: clamped panel edges at stiffener lines, with an SS sensitivity value |
| D-5 | Adopted: report separately; algebraic sum is an optional user criterion |
| D-6 | Adopted: all criteria user-entered, no defaults |
| D-7 | Adopted: circular boundary (Stage 3) before the crossing grid (Stage 4) |
| D-8 | **Decided:** validation acceptance band **±5%** at this stage, pending FE results from the engineering lead. Where no reference data exist, best-estimate idealisations are used and reported as unvalidated |
| D-9 | Adopted: no material defaults |
| D-10 | Adopted: A-04, A-06, A-07 confirmed |
| D-11 | Adopted: git initialised before Stage 1 |
| D-12 | Adopted: bulb flats and angles deferred |
| D-13 | Adopted: warning thresholds as placeholders |
| D-A | **Decided:** applicability warnings qualify the verdict (`PASS – OUTSIDE VALIDATED RANGE`) |
| D-B | **Decided:** coupled multi-level solve is Method B from Stage 2; rigid-support series is Method A |
| D-C | **Decided:** thinned Stage 1 scope (04 §5) |
| Addendum B | GitHub Pages and local `file://` delivery from one build; versioned JSON project files; generic material only. **Decided 2026-11-26 before the first push:** the open-access reference PDFs, their page excerpts and extracted text stay local only (git-ignored and removed from history); only citations and paraphrase are published |
| D-D | **Decided 2026-11-26:** transverse stiffeners added as a third member family, for both templates (the rectangular template also serves decks). The plating spans to either family (P-21/P-22) |
| D-E | **Decided 2026-11-26:** results recalculate automatically 250 ms after the last edit (a run takes up to ~80 ms for the largest example). This replaces "run on demand" in 01 §11; an Auto switch restores the Run button. Each displayed result still corresponds to one input state, and nothing is exported while an update is pending |
| D-F | **Decided 2026-11-30 (answers Q5):** deck default topology: longitudinals and transverses both continuous and connected at every crossing (a true grillage, Method B), with intercostal transverses selectable. Crossing primaries (vertical + horizontal girders) are one Method A level solved as a grid (P-26). The deck is a structure type (schema v6) |

Node.js v26.13.1 LTS installed at user level (D-1). Git initialised (D-11).
Full revision record: `04_revisions_after_review.md`.

## Questions for you

1. Can you add, even as short extracts: **Hughes & Paik** (stiffened panels,
   effective breadth, grillages), **Clarkson 1965** and the **Clarkson 1963**
   tests, **SSC-270**, and a searchable *Strength of Materials*? (02 §L lists
   exactly what is needed.)
2. Do you have shell-FE capability, or approved previous calculations, for
   validation studies? Real data would stay outside this repository.
3. Are bulkheads assessed for pressure from **both** sides, and are there
   named load cases (e.g. test vs operating)?
4. Do end brackets need to be modelled in the span definition at concept
   stage, or is centre-to-centre span acceptable for V1?
5. ~~For decks: are longitudinals usually continuous over transverses (series)
   or genuinely crossing at the same level?~~ Answered: D-F.
6. Can secure target machines open a local HTML file in Edge or Chrome?
7. Should the tool display results in kN and kN·m (with N/mm internally)?

## Housekeeping

- Only `docs/proposal/*.md` were created. No seed benchmark value is wrong, so
  `verification_cases.md` is unchanged. Suggested status updates (Roark **7th**
  edition confirmations) are in 03 §3.
- The register assumes Roark 8th ed.; the copy held is the **7th (2002)**.
  Table and case numbers used here are confirmed in the 7th.
- New benchmark values computed in Phase 0 (03 V-B5–B8, V-K3b, V-K4) need
  independent regeneration before they become seed cases.
