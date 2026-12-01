# Ideas backlog

Requests recorded for later stages. Nothing here is implemented or scheduled until the engineering
lead moves it into a stage. Source: feedback round 1 after Stage 3 (2026-11-30).

## 3D model export
Export the grillage that was created as a 3D model: plating plus member webs and flanges at their
true positions and sizes. Candidate formats: STEP (CAD solids, hardest without a CAD kernel),
OBJ/STL (mesh, simple), glTF with an in-app 3D view (needs a bundled 3D library, offline).
Deferred by the engineering lead on 2026-11-30 to concentrate on the other features.

## Batch sizing from a CSV file
Several plates or bulkheads defined in one CSV, each with its own geometry and design loads. Run
the scantling search on each and write one output file with all the data, and optionally the 3D
set. Stage 6 (design search) now exists, so this mainly needs CSV input/output around
`searchDesigns`; the 3D set still depends on 3D export.

## Axial (in-plane) load and buckling: separate stage
In-plane load in x or y combined with lateral pressure. Candidate checks:
- plate buckling and compression effective width (Faulkner 1973, Part II);
- stiffener column buckling and tripping;
- overall grillage buckling (Faulkner 1973b).
It needs its own calculation basis with every reference checked against the PDFs (standing rule 2),
and its own verification cases. Validation: Parsanejad (1972) SG-1 to SG-4 and tests TG-1 to TG-4
(axial and combined loads; `references/validation/`, local only). The proposal currently lists
in-plane loads and buckling as out of scope (`01_design_proposal.md`, limitations items 1 and 2).
