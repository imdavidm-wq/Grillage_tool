# 04 Revisions after review (2026-11-25)

This records how the proposal changed in response to (1) brief **Addendum B**
(GitHub Pages delivery, save/load, public hosting caution) and (2) the
red-team review `docs/review/red_team_review_2026-11-25.md`. The engineering
lead approved decisions D-A, D-B and D-C. Where this document and 01–03
differ, **this document governs**. The main points have also been edited into
01–03 directly.

## 1. Decisions

| ID | Decision | Effect |
|---|---|---|
| D-A | Applicability warnings **qualify** the verdict: `PASS – OUTSIDE VALIDATED RANGE` / `FAIL – OUTSIDE VALIDATED RANGE` | §3 below; 02 §F/§G; V-U3 |
| D-B | **Coupled multi-level solve is Method B from Stage 2.** The rigid-support series model is kept as the hand-checkable Method A; the difference is reported | §4 below; 01 §2, §19 |
| D-C | **Thinned Stage 1** (list in §5) | 01 §19 |

## 2. Addendum B: delivery, save/load, public hosting (review R1)

**Delivery.** A single static build `grillage-tool.html`, with all JS, CSS
and fonts inlined. The same file is:

- published on **GitHub Pages** (opened by link), and
- downloadable and opened locally via `file://` with no network.

Rules: no backend, no login, no CDN, no fetch of any external resource. A
Content-Security-Policy meta tag restricts the page to inline script and
style, and `connect-src 'none'`. Both delivery modes are tested: an automated
smoke test loads the built file from `file://`, and the Pages URL is checked
manually at each release.

**Deployment.** A GitHub Actions workflow builds and runs the tests on every
push; on the main branch it publishes `dist/` to Pages. Node is still needed
locally for development (installed: v26.13.1 LTS).

**Project file (save/load).** Human-readable JSON:

```json
{ "format": "grillage-tool-project", "schemaVersion": 1,
  "savedWith": "0.1.0", "savedAt": "2026-11-25T18:00:00Z",
  "inputs": { … }, "notes": "free text" }
```

- Saved via a browser download; loaded via a file picker. Nothing is stored
  server-side, and project files are never committed to the repository.
- Validation on load: format tag, schema version, required fields, types,
  units, ranges. Errors are listed per field, and **nothing is loaded
  partially**.
- Versioning: older schema versions are migrated by explicit, tested
  migration functions (v1→v2…), and the report notes the migration. Newer
  versions than the app understands are refused with a clear message.
- Tests: round-trip (V-R3), invalid file, wrong format, newer version,
  migration of a frozen old-version fixture.

**Public hosting caution.** The repository and site contain only generic,
invented, unclassified material. A checklist item in every stage review is
"no real vessel data in code, defaults, examples or tests". Licensed PDFs are
already excluded by `.gitignore`. **Before the first push**, the engineering
lead decides whether the open-access reference PDFs and their extracted text
(`references/_index/`) are published (their licences appear to permit
unmodified redistribution, to be confirmed) or kept local only.

## 3. Status logic (review R2, decision D-A)

Warnings are split into two kinds:

| Kind | Warnings | Effect on status |
|---|---|---|
| **Applicability** (the method is being used outside its range) | EQ-W1 plate δ/t > 0.5; EQ-W2 plating compression > 0.75σ_cr; EQ-W3 span/depth below threshold; EQ-W6 short/deep member near the circle; EQ-W11 point-load-dominated member using shear-lag b_e (new, §6); EQ-W4 support flexibility (series model only) | Verdict becomes `PASS – OUTSIDE VALIDATED RANGE` or `FAIL – OUTSIDE VALIDATED RANGE`, listing the triggering warnings |
| **Informational** | EQ-W5 b_e capped; EQ-W7 η with mixed BC; EQ-W8 user slenderness; EQ-W9 NA in plate; EQ-W10 interpolated coefficient | Listed only |

EQ-W8 (user slenderness limits) is a **user criterion**, so exceeding it is
treated as a FAIL check with its own utilisation, not as a warning.

Status order: `INPUT ERROR` → `CALCULATION INVALID` → `PASS`/`FAIL`, then the
qualifier "OUTSIDE VALIDATED RANGE" if any applicability warning is active.

## 4. Coupled multi-level solve as Method B (review R3, decision D-B)

- **Method A (hand-checkable):** the rigid-support series model. Each level is
  solved on rigid supports, and reactions are passed up as point loads.
- **Method B (preferred):** all members of all levels go into one beam-grid
  stiffness model, connected at intersections (P-08 still applies: no offset
  between neutral axes). Reactions are still reported **level by level**: the
  force each member delivers to each supporting member, then the boundary
  reactions. This is the physical load path, not a single stiffness fraction
  across levels.
- The report shows A and B side by side for each member, with the
  difference. The support-flexibility ratio (EQ-W4) remains as an explanation
  of that difference.
- VAL-04 becomes a direct comparison available from Stage 2.

## 5. Thinned Stage 1 (review R5, decision D-C)

**Stage 1 contains only:**

- units at the input boundary (mm, N, MPa; pressure in MPa or kPa);
- sections: T (web + flange) and flat bar, each with attached plate;
- effective breadth: full spacing, user value, Faulkner Eq. (1) capped at s,
  plus the automatic Clarkson s/2 sensitivity line;
- single-span member, **SS–SS and fixed–fixed** only; loads: uniform, point,
  patch (superposed);
- plate panel: Roark 11.4 cases 1a and 8a with linear interpolation;
- checks: σ at plate and flange fibres, τ_web, member deflection, plate σ and
  δ; user criteria;
- audits, status logic with the applicability qualifier;
- calculation record, HTML report, minimal UI (minor bulkhead, one level);
- save/load of project files;
- single-file build.

**Deferred** (to later stages or "future"): fixed–pinned ends; k·t legacy b_e;
load cases; net/gross scantlings; material per level; brackets/effective span;
equipment routing types other than "point/patch directly on the member";
sensitivity charts; everything in 01 §21 not listed above.

## 6. Engineering wording and method corrections

- **R4, η finding stated relative to its reference.** "η = K/ΣK
  underestimates the central-member moment by about 20–27% **relative to a
  torsion-free, point-connected grid with all pressure on one family**." Plate
  twisting stiffness (H > 0) lowers central moments; the direction of the
  real error is a validation question (VAL-03). The one-way method "**can
  slightly exceed**" in a torsion-free grid: by 5.7% in the V-K4 layout and
  2.1% on a 500 mm grid (reviewer's check). New comparison **V-K5b**: T&W-K
  §88 series with a nominal H > 0 (H = D of the plating alone)
  to show sensitivity (no pass/fail).
- **M1, independence of A vs B.** V-K1 compares stiffness-only quantities
  (nodal displacements, reactions) and both methods against the external seed
  values, not only A against B.
- **M2, b_e under point and patch loads.** Shear-lag effective breadth is
  lowest under concentrated loads (Faulkner PDF p. 11). If point and patch
  loads cause more than 50% of a member's maximum moment, the Faulkner method
  falls back to **b_e = s/2** for that member, and applicability warning
  **EQ-W11** is raised.
- **M3, equipment on plating.** Stage 1 does **not** check plating locally
  under a patch load, and the report says so explicitly. Roark 11.4 partial-load
  cases are a later addition (TO CONFIRM which cases).
- **M4, equipment routing.** Routes are clarified as: (a) on plating →
  pressure on the plate → routed with the plate; (c) stool/foundation → the
  grid solver with a stiff local member (Stage 4); (d) directly on a named
  member. Former route (b) "split by overlap area" is dropped as a duplicate of
  (a).
- **M5, Roark vs Faulkner at equal ratios.** At l/b = 3, Roark 0.830 vs
  Faulkner 0.900; at l/b = 4, 0.897 vs 0.978. Roark is consistently about 8%
  lower. The conclusion (different idealised configurations, do not mix)
  stands.
- **M6, ill-conditioned grids.** The solver reports a condition-number
  estimate (1-norm estimate after LU). AUD-06 is scaled by it. New test
  **V-K9**: a girder-to-stiffener stiffness ratio of 10⁵.
- **M7, provenance.** The Phase 0 numbers are reproduced independently by
  `docs/review/checks/`. Adopted benchmarks are committed with their
  derivations.
- **Minor.** P-05 tie rule: with equal spacings, pressure goes to the family
  with the shorter span (the one carrying most load one-way), and the user can
  override. V-K4 is restated with a sketch when it is adopted. The EQ-W4
  threshold of 0.2 stays as a placeholder; it is now explanatory (§4).
