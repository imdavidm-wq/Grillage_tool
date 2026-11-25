# Reference Register

Two parts:

- **Part A, Library:** which sources exist, whether they are in this folder,
  and where in each one to look.
- **Part B, Equation register:** the register the brief requires for every
  significant implemented equation. It is empty at set-up; it is filled in as
  the calculation basis is agreed and implemented.

Status key: ✅ in folder (open access, downloaded at set-up) · 📕 licensed: David
to add own copy · 🔗 open access, link recorded but not downloaded ·
➕ suggested addition, not in the original list.

> Page convention: "PDF p." is the page number in the PDF file (what a PDF
> reader shows). "printed p." is the number printed on the page. They often
> differ. Always say which one is meant.
>
> Searching: `references/_index/<file>.txt` holds extracted text with
> `=== PDF page N ===` markers. Search there first, then read the PDF pages
> themselves before citing anything. Licensed books added later are not
> indexed; to index one, extract its text the same way.

---

## Part A: Library

### A1. Core mechanics

| ID | Source | Status | Use in this project | Where to look |
|---|---|---|---|---|
| R-ROARK | Young, W.C., Budynas, R.G. & Sadegh, A.M., *Roark's Formulas for Stress and Strain*, 8th ed., McGraw-Hill, 2012. (9th ed.: Budynas & Sadegh, 2020; 7th ed.: Young & Budynas, 2002) | 📕 | Primary source for closed-form beam cases (reactions, shear, moment, slope, deflection; point, uniform and partial loads; fixed / simply supported ends) and rectangular plate coefficients | **Table 8.1** (straight beams). In the 7th/8th eds. the end-condition suffixes run a–f, where **d = both ends fixed** and **e = both ends simply supported**. Case 1 = concentrated intermediate load; case 2 = partially distributed load from *a* to the right end (a patch x₁–x₂ is the difference of two case-2 loads). **Table 11.4** (flat rectangular plates): **case 1a** all edges simply supported, uniform load; **case 8a** all edges fixed, uniform load. Roark's plate notation: *a* = **long** side, *b* = **short** side, σ = βqb²/t², y = αqb⁴/(Et³), ν = 0.3. **TO CONFIRM against the edition David holds** (table and case numbering, and whether values differ between editions) |
| R-TWK | Timoshenko, S.P. & Woinowsky-Krieger, S., *Theory of Plates and Shells*, 2nd ed., McGraw-Hill, 1959 | 📕 | Theoretical basis for small-deflection plate bending, the Navier and Lévy solutions, edge-condition effects. Also the orthotropic-plate treatment of gridworks (grillages), directly relevant to judging any load-sharing idealisation | Simply supported rectangular plate under uniform load: Navier/Lévy solutions and their coefficient table (commonly cited as **Table 8**). Clamped rectangular plate under uniform load (commonly cited as **Table 35**). Chapter on **bending of anisotropic plates**, including the application to **gridworks**. Notation: *a* = **shorter** side, coefficients × qa⁴/D and × qa², ν = 0.3. **TO CONFIRM table and section numbers in David's copy** |
| R-TSOM | Timoshenko, S.P., *Strength of Materials*, Part I *Elementary Theory and Problems* and Part II *Advanced Theory and Problems*, 2nd ed., Van Nostrand, 1940 (scan held is the combined Parts I & II, "Second Edition, tenth printing") | ✅ `core_mechanics/strength-of-materials-parts-i-ii.pdf` (image-only scan; two book pages per PDF page). Searchable OCR text: `_index/strength-of-materials-parts-i-ii.txt` (markers give PDF page + left/right half; OCR quality good, equations unreliable, so check the page image) | Elementary beam theory; statically indeterminate beams; shear deflection; **Part II Art. 9 shear-lag effective width** (cited by Faulkner as his ref. 2) | Part I: Ch. V deflection of beams; Art. 39 effect of shearing force on deflection (PDF p. 93 left, printed ~p. 170); **Ch. VI statically indeterminate problems in bending (PDF p. 95 right, printed ~p. 175)**. Part II starts PDF p. 188. **Part II Art. 9 "Effective Width of Thin Flanges", printed pp. 55–58 (PDF pp. 222 right – 224)**: von Kármán solution, very wide flange under sinusoidal moment, 2λ = 4l/[π(1+μ)(3−μ)] = **0.363 l** for μ = 0.3, **Eq. (63)** (read from page image); general loading by sine series of the moment diagram. Cross-check: Faulkner Eq. (1) at small C_L/b gives b_e ≈ 0.367·C_L, consistent with 0.363 l. Part II Art. 30 bending of rectangular plates (PDF p. 272 right) |
| R-MEGSON | Megson, T.H.G., *Structural and Stress Analysis*, 4th ed., Butterworth-Heinemann, 2019 | 📕 | Readable derivations; energy methods, compatibility, stiffness/flexibility methods, shear of thin-walled sections (shear area conventions) | **TO CONFIRM** chapter refs |
| R-MIT | Wierzbicki, T., *2.080J Structural Mechanics* course text, MIT OpenCourseWare, Fall 2013. Licence CC BY-NC-SA | ✅ `core_mechanics/Wierzbicki_2013_MIT_2.080J_Structural_Mechanics_Course_Text.pdf` | Open, citable derivations of beam and plate equations; an independent cross-check on Roark/Timoshenko | Lecture 5, beam deflections: **PDF p. 73 on**; clamped-clamped beam under uniform load worked example **PDF p. 81**. Lecture 7, bending of plates: **PDF p. 97 on**; stiffened plates and grillage/plate stiffness equivalence **PDF pp. ~104–111**; energy (Ritz) solution for the clamped square plate **PDF p. 101**. Lecture 11, plate buckling: **PDF p. 165 on** |
| R-MIT-R3 | MIT 2.080J Recitation 3: *Summary of Beam Equations and Methods of Solution* (CC BY-NC-SA) | ✅ `core_mechanics/MIT_2.080J_2013_Recitation3_Beam_Equations_Summary.pdf` | Compact summary of beam governing equations and boundary conditions | 8 pages |
| R-MIT-R5 | MIT 2.080J Recitation 5: *Summary of Plate Bending* (CC BY-NC-SA) | ✅ `core_mechanics/MIT_2.080J_2013_Recitation5_Plate_Bending_Summary.pdf` | Compact summary of plate equations (D = Et³/12(1−ν²), biharmonic equation, moment–curvature) | 9 pages |
| R-AWC | American Wood Council, *Design Aid No. 6: Beam Design Formulas with Shear and Moment Diagrams*, AF&PA/AWC, 2007 | ✅ `core_mechanics/AWC_DA6_Beam_Design_Formulas_with_Shear_and_Moment_Diagrams.pdf` | **Second, independent source** for closed-form beam cases (Figures 1–32: simple, fixed, propped, continuous, partial loads). Material-independent elastic formulas despite the publisher. **US customary units in the text** | 20 pages; fixed-end cases and partial UDL cases are in the figure set |
| R-UDOEYO | Udoeyo, F.F., *Structural Analysis*, Temple University / North Broad Press, 2020, doi:10.34944/577z-sh85. Licence CC BY-NC-ND | ✅ `core_mechanics/Udoeyo_2020_Structural_Analysis_open_textbook.pdf` | Open source for classical indeterminate methods: **force method / consistent deformations** (the basis of compatibility between intersecting members), slope-deflection and fixed-end moments, moment distribution (continuous stiffeners over several supports) | Ch. 7 beam deflection (geometric methods); **Ch. 10 force method (consistent deformation)**; Ch. 11 slope-deflection; Ch. 12 moment distribution. Use the PDF table of contents for page numbers |

### A2. Ship structures, effective breadth, grillages

| ID | Source | Status | Use in this project | Where to look |
|---|---|---|---|---|
| R-HP | Hughes, O.F. & Paik, J.K., *Ship Structural Analysis and Design*, SNAME, 2010 | 📕 | Stiffened-panel idealisation, plate–stiffener interaction, effective breadth, grillage behaviour, design checks | **TO CONFIRM** chapter refs once available |
| R-HUGHES | Hughes, O.F., *Ship Structural Design: A Rationally-Based, Computer-Aided Optimization Approach*, Wiley 1983 / SNAME reprint 1988 | 📕 | Rationally-based structural design; optimisation formulation for minimum-weight scantlings without degenerate solutions; effective breadth and plate bending treatment | **TO CONFIRM** |
| R-PAIK | Paik, J.K. & Thayamballi, A.K., *Ultimate Limit State Design of Steel-Plated Structures*, Wiley, 2003 (or Paik, *Ultimate Limit State Analysis and Design of Plated Structures*, 2nd ed., Wiley, 2018) | 📕 (future scope) | Plate and stiffener buckling, ultimate strength, effective width in compression. Out of V1 scope per the brief's appendix notes | **TO CONFIRM** |
| R-FAULK73 | Faulkner, D., *A Review of Effective Plating to be Used in the Analysis of Stiffened Plating in Bending and Compression*, MIT Sea Grant Report MITSG 73-11, 1973. Later published as J. Ship Research 19(1), 1975, pp. 1–17, doi:10.5957/jsr.1975.19.1.1. Source: NOAA Institutional Repository (public US Sea Grant document) | ✅ `ship_structures/Faulkner_1973_MITSG73-11_Review_of_Effective_Plating_Bending_and_Compression.pdf` (scanned; text index usable but imperfect) | Keeps two concepts apart that are often confused: **Part I effective *breadth*** (shear lag in bending under lateral load) and **Part II effective *width*** (compression / buckling of plating). See `project_notes/research_notes.md` §1 | **Part I, effective breadth: PDF pp. 11–14 (printed pp. 5–8).** Eq. (1) on **PDF p. 11**: b_e/b = 1.1/(1 + 2(b/C_L)²), C_L = distance between points of zero bending moment; Fig. 2 on **PDF p. 12**. "Does not depend upon thickness" (PDF p. 11, with a footnote on the "old 30t confusion"). Clarkson's half-spacing recommendation for single skins: **PDF pp. 13–14**. **Part II, effective width in compression: from ~PDF p. 15**; appraisal and recommendations with σ_m/σ_0 = 2/β − 1/β²: **~PDF p. 37**. References: PDF p. 66 on. Page images of Eq. (1) and Fig. 2: `ship_structures/excerpts/` |
| R-FAULK73B | Faulkner, D., *The Overall Compression Buckling of Partially Constrained Ship Grillages*, MIT Sea Grant MIT-T-73-005, 1973 (public domain, NOAA IR) | ✅ `ship_structures/Faulkner_1973_MIT-T-73-005_Overall_Compression_Buckling_of_Ship_Grillages.pdf` | **Future scope.** Discrete-beam buckling of orthogonally stiffened grillages; a useful later step beyond elastic lateral-load checks | — |
| R-SCHADE51 ➕ | Schade, H.A., "The effective breadth of stiffened plating under bending loads", *Trans. SNAME*, Vol. 59, 1951, p. 403 (see also Vol. 61, 1953, p. 410) | 📕 | The primary source behind Faulkner Part I and most shear-lag effective-breadth rules | Citation taken from Faulkner 1973 reference list (PDF p. 66) |
| R-CLARK63 ➕ | Clarkson, J., "Tests of flat plated grillages under uniform pressure", *Trans. RINA*, Vol. 105, No. 4, 1963, pp. 467–484 | 📕 | **Physical test evidence** for grillages under uniform lateral pressure: a candidate *validation* source, distinct from verification | Citation from Faulkner 1973 reference list |
| R-CLARK65 ➕ | Clarkson, J., *The Elastic Analysis of Flat Grillages*, Cambridge University Press, 1965 | 📕 | The classical UK text on elastic grillage analysis (intersecting beams, load sharing, boundary conditions). Highly relevant to the load-sharing method question | — |
| R-SSC270 ➕ | Mansour, A.E., *Gross Panel Strength under Combined Loading*, Ship Structure Committee report **SSC-270**, 1977 (approved for public release) | 🔗 Was on the TU Delft repository (link withdrawn at set-up); shipstructure.org unreachable at set-up. Try `https://www.shipstructure.org` (SSC reports) or NTIS | Evaluates existing methods for the behaviour and **ultimate strength** of gross (cross-stiffened) panels under biaxial edge compression and lateral pressure, comparing them on identical panels (TRID abstract). Mainly **future scope** (ULS); background on orthotropic vs grillage idealisations. No public copy reachable at 2026-11-25 re-check (shipstructure.org down; not on DTIC search) | Contents include "Orthotropic Plate Analysis", "Grillages and Intersecting Beams", "Comparisons…" |
| R-NCRE611 ➕ | NCRE Report R611 (Naval Construction Research Establishment, Dunfermline), DTIC accession **ADA023670**: full-scale welded steel grillages representing warship deck and single-bottom structure, under compression combined in some cases with lateral pressure. Author and exact title **TO CONFIRM** (DTIC was down for maintenance at set-up) | 🔗 `https://apps.dtic.mil/sti/pdfs/ADA023670.pdf` | Validation evidence, mainly **future scope** (combined compression + pressure) | — |
| R-USNA97 ➕ | White, G.J. et al., *An Experimental Investigation of the Ultimate Strength of Stiffened Panels*, NSWCCD / US Naval Academy, 1997, DTIC **ADA330208** (approved for public release) | 🔗 `https://apps.dtic.mil/sti/pdfs/ADA330208.pdf` | Validation evidence, future scope: about 1/3-scale warship deck grillages, axial load ± lateral pressure | — |
| R-WILLIAMS69 ➕ | Williams, D.G., *Analysis of a Doubly Plated Grillage under In-Plane and Normal Loading*, PhD thesis, Imperial College London, 1969 | 🔗 `https://core.ac.uk/download/76993143.pdf` (site showed a browser check at set-up; download manually) | Plating effectiveness (shear-breadth factor), orthotropic plate with shear deformation, comparison with double-bottom model tests. Possible validation evidence for double-skin decks | Ch. 3 plating effectiveness; Ch. 4 orthotropic plates; Ch. 5 test comparison |

### A3. Optional comparison sources (not a compliance basis)

| ID | Source | Status | Use |
|---|---|---|---|
| R-DNV ➕ | DNV *Rules for Classification: Ships*, DNV-RU-SHIP Pt.3 Ch.3 *Structural design principles* (structural idealisation: spans, effective breadth/flange of attached plating, effective web) and Pt.3 Ch.6 *Hull local scantling*; also DNV-RU-NAV (naval vessels) | 🔗 free with a DNV (Veracity) login at `https://rules.dnv.com` | Only to **compare conventions** (span definitions, attached-plate breadth, shear area) with the tool's choices. The tool must not claim rule compliance |
| R-RG ➕ | Rankine–Grashof two-way load split (reinforced-concrete slab practice). Example open lecture note: Brno University of Technology, *Two-way slab* (`https://www.fce.vutbr.cz/BZK/zvolanek.l/vyuka_bzk/BL05_Two-waySlab.pdf`), which derives the split from equal centre deflection of crossing strips, including mixed boundary conditions | 🔗 | Shows that the brief's η = K_i/ΣK formula is a known, named method with documented limitations. See `project_notes/research_notes.md` §2 |
| R-EN10067 ➕ | EN 10067:1996 *Hot rolled bulb flats: dimensions and tolerances* (BSI, paid), or a mill's bulb-flat catalogue | 📕 | Only needed if a bulb-flat library is adopted (it was in the v0 spec) |
| R-TG04 ➕ | Taylor, R.L. & Govindjee, S., "Solution of clamped rectangular plate problems", *Communications in Numerical Methods in Engineering*, 2004 | 📕 | High-accuracy reference values for clamped rectangular plates. Useful for settling the ~1% scatter in tabulated clamped-plate coefficients (see `verification_cases.md`, B8). Citation details **TO CONFIRM** |

### A4. User's original topic map (from the brief), with set-up additions

| Topic | Preferred reference (brief) | Set-up additions |
|---|---|---|
| Beam UDL | Roark | AWC DA6, MIT 2.080J Lecture 5 (independent second sources) |
| Beam point loads | Roark | AWC DA6; Udoeyo Ch. 10–11 for indeterminate cases |
| Thin plate bending | Timoshenko | MIT 2.080J Lecture 7 and Recitation 5 |
| Plate coefficients | Roark / Timoshenko | Navier series / numerical check (see `setup_checks/`) |
| Composite stiffener | Hughes/Paik | — |
| Effective breadth | Defined source | **Faulkner 1973 Part I** (in folder), Schade 1951 (primary) |
| Stiffened plate behaviour | Hughes & Paik | Clarkson 1963 tests (validation), Williams 1969 |
| Ultimate strength | Paik & Thayamballi | Faulkner 1973 grillage buckling; NCRE R611; USNA/NSWCCD 1997 |
| Grillages | Matrix structural analysis reference | Clarkson 1965; Timoshenko & W-K gridworks; SSC-270; Udoeyo Ch. 10 |
| Optimisation | Hughes | — |

---

## Part B: Equation register (to be completed during design and implementation)

One row per significant implemented equation. The column set is the one the
brief requires. **Category** must be exactly one of: Referenced equation ·
Derived equation · Engineering idealisation · User-defined criterion ·
Software/numerical method.

| Eq. ID | Equation name | Category | Source (ID) | Edition | Chapter / table / eq. / page | Variables | Units | Application in this program | Assumptions | Limitations | Implementation file / function | Automated verification test |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| *(example format only; not a decision)* | *Line load from pressure, w = p·s* | *Engineering idealisation (tributary width)* | *—* | *—* | *—* | *p pressure, s spacing* | *MPa, mm → N/mm* | *Load on a one-way member* | *Uniform p; plate transfers load by tributary strip* | *Ignores two-way plate action near supports* | *tbd* | *B1* |
