# Terminology

Working definitions for this project. Where a term has several meanings in the
literature, the meaning used here is stated, and the tool's report should use
the same words. UK spelling (utilisation, optimisation, idealisation).
Additions and corrections are welcome. Record changes at the bottom.

## Structure

| Term | Meaning in this project |
|---|---|
| **Stiffened panel** | Plating plus a single family of parallel stiffeners, assessed one-way |
| **Grillage** | Plating stiffened by intersecting members (two directions and/or several hierarchy levels) acting together |
| **Major bulkhead** | Primary transverse bulkhead with a hierarchical arrangement (plate → local stiffeners → secondary → primary girders → boundary), possibly a circular boundary |
| **Minor bulkhead** | Bounded bulkhead with predominantly one-way stiffening, optional orthogonal members and edge framing |
| **Deck** | Rectangular-boundary plated grillage with longitudinal and transverse members, optional deep girders, carrying pressure and equipment loads |
| **Primary / secondary / tertiary member** | Hierarchy levels. A lower level is supported by the next level up and passes its reactions to it (series load path) |
| **Member family** | A set of similar, parallel members at one hierarchy level (e.g. all vertical stiffeners) |
| **Attached plate** | The plating acting with a member as its flange |
| **Span** | The unsupported length used in beam calculations. Its definition (centre-to-centre, clear span, bracket-reduced) is an idealisation and must be stated |
| **Chord** | Length of a straight member line cut by a circular boundary: c = 2√(R² − d²) |
| **Tributary breadth / width** | The plate width whose pressure is assigned to one member (often equal to spacing s) |

## Section properties

| Term | Meaning |
|---|---|
| **Effective breadth** (b_e) | Width of attached plate counted in the member's section in **bending under lateral load**. It accounts for **shear lag** (Schade; Faulkner 1973 Part I) |
| **Effective width** | Width of plate counted as effective under **in-plane compression**, accounting for buckling, distortion and residual stress (Faulkner 1973 Part II). **Not** the same as effective breadth |
| **Composite section** | Attached plate (at its effective breadth) plus the stiffener, treated as one beam section |
| **Neutral axis (NA)** | Centroidal axis of the composite section for bending |
| **Section modulus Z** | I_NA divided by the distance to a stated fibre: plate outer face, plate mid-thickness, or flange outer face. The fibre must be named |
| **Shear area A_v** | Area taken to resist shear, typically web-based. Several conventions exist; the one used must be named |
| **Scantlings** | Physical member dimensions (plate thickness; web depth and thickness; flange width and thickness) |

## Loads and response

| Term | Meaning |
|---|---|
| **Lateral pressure p** | Uniform pressure normal to the plating (MPa) |
| **Line load w** | Load per unit length on a member (N/mm), e.g. w = p·s |
| **Equipment load** | A point load or patch (skid) load from equipment, applied to plate, stiffeners, a stool or foundation, or a girder |
| **Dynamic / shock amplification factor** | A user-defined multiplier on an equipment load. It is a criterion supplied by the user, not derived by the tool |
| **Load-sharing fraction η** | Fraction of pressure assigned to a member family when crossing families act together (see research_notes.md §2) |
| **Compatibility** | Requirement that connected members have the same displacement at shared points |
| **Boundary condition** | End restraint idealisation: clamped (fixed), simply supported (pinned), or partially restrained |
| **Point of contraflexure** | Point of zero bending moment; the distance between such points (C_L) sets shear-lag effective breadth |

## Checks and results

| Term | Meaning |
|---|---|
| **Utilisation** | Demand ÷ capacity for a check (e.g. stress ÷ allowable stress). ≤ 1.0 passes |
| **Allowable stress factor** | User-defined factor applied to yield strength to give an allowable stress. A placeholder, not a rule value |
| **Governing check** | The check with the highest utilisation |
| **PASS / FAIL** | Outcome of the acceptance checks. **Only reported for a calculation that has passed all audits** |
| **CALCULATION INVALID** | Outcome when an equilibrium, compatibility or numerical audit fails, or inputs are invalid. Replaces PASS/FAIL |
| **Audit check** | An automatic internal check run on every calculation (e.g. Σ reactions = Σ applied load; Ση = 1; compatible displacements agree) |
| **Warning** | A flag that an assumption's validity range is exceeded (e.g. large plate deflection) without invalidating the arithmetic |

## Evidence and V&V

| Term | Meaning |
|---|---|
| **Verification** | "Have we implemented and solved the chosen equations correctly?" |
| **Validation** | "Are the equations, assumptions and idealisation appropriate to the physical problem?" |
| **Benchmark** | A case with an expected result from an independent basis (text, hand calculation, separate numerical method) |
| **Physical invariant** | A property any correct solution must satisfy (conservation, symmetry, monotonic trends) |
| **Referenced equation** | Directly supported by a supplied reference (cite source, edition, location) |
| **Derived equation** | Algebraically derived from referenced theory (derivation shown) |
| **Engineering idealisation** | A simplification adopted for this tool |
| **User-defined criterion** | An allowable, limit or sizing rule supplied by the user |
| **Software / numerical method** | An implementation choice, not a physical law |
| **Default value** | A pre-filled input the user can change; labelled as a default in the report |
| **Quick design ratios** | User-configurable proportions (e.g. t_w/h_w, b_f/h_w, t_f/h_w) used to generate candidate sections. Heuristics, not design rules |

## Change log

| Date | Change |
|---|---|
| 2026-11-25 | Created at set-up |
