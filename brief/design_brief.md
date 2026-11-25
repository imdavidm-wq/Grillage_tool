# Design Brief: Preliminary Stiffened-Panel / Grillage Assessment Tool

> **Status:** authoritative brief from the engineering lead (David Morris).
> The wording below is the author's own; during project set-up only the
> formatting was changed (banner lines turned into headings, list markers and
> one code block added). Email headers and the signature block were removed.
>
> **Set-up note on paths:** the brief refers to `/references/verification_cases.md`;
> in this folder it lives at `references/project_notes/verification_cases.md`.
> The reference register is `references/reference_register.md`.

---

I want to develop a local engineering application for preliminary structural design and assessment of stiffened plate/grillage structures.

I want you to act as both:

1. a senior structural engineer, and

2. an experienced engineering-software architect.

Do not jump immediately into coding.

First understand the engineering problem, challenge my proposed approach where appropriate, and propose what you believe is the simplest robust architecture.

## Overall Goal

I want a simple calculator that allows an engineer to define a single representative structural grillage or stiffened panel at a time, calculate its structural response, understand exactly how the calculation has been performed, visualise the results, and rapidly explore suitable scantlings.

It should support three submarine design related but structurally different applications:

- major bulkhead;

- deck;

- minor bulkhead.

I do not want these to simply be three skins over the same calculation.

The application should understand that their structural arrangements and load paths can differ.

For example:

Major bulkhead:

plate → local stiffening → secondary structure → primary girders → boundary

Deck:

plate → longitudinal/transverse grillage → supporting structure

Minor bulkhead:

plate → predominantly one-way stiffening, with optional orthogonal support

These are starting concepts, not mandatory implementations. Challenge them if a better structural abstraction exists.

## Design Philosophy

The application should favour:

- simple mechanics;

- transparent assumptions;

- conservation/equilibrium;

- traceable load paths;

- editable engineering inputs;

- calculations that can be checked by hand;

- clear distinction between inputs, assumptions, calculated quantities and acceptance criteria.

It is NOT intended initially to replace finite-element analysis or detailed structural design.

It is intended to answer questions such as:

- What carries the load?

- How is load shared between orthogonal members?

- What reactions are transferred into the next structural level?

- Which element governs?

- What scantlings approximately work?

- How sensitive is the answer to spacing, span or section size?

- Can a lighter feasible arrangement be found?

- Can I independently reproduce the calculation?

Avoid false precision.

## Analysis Methods

I want at least two levels of calculation.

1. SIMPLE / INDEPENDENT METHOD

A conventional one-way member-family assessment in which a member carries a defined tributary load.

This is important because it is very easy to verify manually.

For example:

w = p s

followed by standard beam equations for:

- reactions;

- bending moment;

- shear;

- deflection;

- stress.

This can also provide a conservative or bounding comparison.

2. LOAD-PATH / LOAD-SHARING METHOD

This should be the preferred method where the physical arrangement warrants it.

For intersecting orthogonal members, explore an elastic compatibility approach in which load division depends on:

- member EI;

- span;

- spacing;

- boundary condition;

- resulting compatible displacement.

A starting formulation that I have previously explored is:

delta_i = C_i w_i L_i^4 / (E_i I_i)

where:

w_i = eta_i p s_i

and compatible intersecting systems satisfy approximately:

delta_1 = delta_2

This leads to a pressure-sharing stiffness proportional to:

K_i = E_i I_i / (C_i s_i L_i^4)

with:

eta_i = K_i / SUM(K)

However:

DO NOT blindly implement this equation because I supplied it.

Examine whether this is an appropriate simplified representation of the physical grillage.

Explain its assumptions and limitations.

If another transparent analytical formulation is preferable, present it and explain why.

For hierarchical structures, such as a major bulkhead, I am interested in:

plate

→ local stiffeners

→ reactions into supporting members

→ reactions into primary members

→ boundary reactions.

Do not simply include primary, secondary and tertiary members in a single stiffness fraction if that is not structurally appropriate.

## Equilibrium Is a Hard Requirement

Whatever model you recommend, I want explicit equilibrium and compatibility checks.

Examples include:

applied load = support reactions

transferred tertiary load = tertiary reactions

secondary applied load = secondary reactions

pressure fractions sum to unity

compatible members have compatible calculated displacement

final structural reactions reconcile with the applied load where appropriate.

If an equilibrium/audit check fails, the application should flag the calculation as invalid rather than simply reporting PASS or FAIL.

## Members and Scantlings

I want to define structural members by practical scantlings rather than abstract I and Z values.

Initially this could include generic:

- T sections;

- flat/bar stiffeners;

- simple fabricated sections.

For a T-type member I might define:

- web depth;

- web thickness;

- flange width;

- flange thickness;

- attached plate thickness;

- effective plate breadth.

The application should derive transparently:

- component areas;

- centroids;

- composite neutral axis;

- I;

- Z at relevant fibres;

- shear area;

- section mass.

I should be able to inspect these calculations.

I also want a QUICK DESIGN mode.

I have previously used simple proportional rules such as defining:

web thickness as a proportion of web depth;

flange width as a proportion of web depth;

flange thickness as a proportion of web depth.

The exact ratios should be configurable.

The purpose is NOT to turn these ratios into design rules.

They are simply a convenient way to generate plausible starting sections or conduct optimisation techniques rapidly with fewer parameters.

I should therefore be able to:

- manually define a section;

- generate an approximate section from simple proportions;

- search for a feasible section;

- optionally optimise the design to find the lowest weight.

## Design Search / Optimisation

I would like the application eventually to help answer:

“What is the lightest practical configuration within the constraints I have defined?”

This feature should be OPTIONAL.

Do not allow the optimisation algorithm to become the engineering model.

The calculation engine should first be independently verified.

Possible design variables could include:

- plate thickness;

- member spacing;

- web depth;

- web thickness;

- flange width;

- flange thickness.

Constraints might include:

- bending utilisation;

- shear utilisation;

- plate utilisation;

- deflection;

- geometric limits;

- user-specified slenderness constraints;

- minimum fabrication dimensions;

- discrete fabrication increments.

I want you to propose the most appropriate search method.

Do not assume gradient optimisation is necessarily best.

For a small number of discrete practical scantlings, enumeration or bounded search may be more transparent.

An optimisation result should show:

- starting design;

- final design;

- mass change;

- governing constraint;

- active constraints;

- calculation count;

- whether a feasible solution was actually found.

## Different Structure Types

I want the application to recognise different structural arrangements.

### Major Bulkhead

Potentially:

- circular boundary;

- plating;

- primary girders;

- secondary stiffeners;

- tertiary stiffeners;

- hierarchical reaction transfer.

For members crossing a circular boundary, the actual available chord should be calculated from geometry rather than treating every member as spanning the diameter.

### Deck

Potentially:

- rectangular boundary;

- plate;

- longitudinal members;

- transverse members;

- optional deep girders;

- equipment loads.

Equipment may load:

- plating;

- multiple stiffeners;

- a stool/foundation;

- a primary girder.

I therefore do not want every equipment load automatically distributed using the same rule.

### Minor Bulkhead

Potentially:

- bounded plate;

- vertical stiffeners;

- horizontal stiffeners where applicable;

- edge framing.

This could often be a simpler predominantly one-way problem.

These are the physical intentions.

I want YOU to propose the cleanest underlying structural model that allows these cases without unnecessary duplication.

## User Experience

The primary user interface should feel like an engineering calculator, NOT a spreadsheet recreated on a webpage.

I want it to be visually simple.

The engineer should be able to:

1. choose the structure type;

2. enter geometry;

3. define material;

4. define loads;

5. define or generate scantlings;

6. run the calculation;

7. immediately see whether the arrangement works;

8. see what governs;

9. visualise the load path;

10. explore an alternative design.

I would like a simple 2D engineering visualisation.

For example, for a deck:

- outline;

- longitudinal members;

- transverse members;

- member spacing;

- equipment footprints;

- loads;

- supports;

- reactions;

- representative load path.

For a bulkhead:

- circular boundary;

- stiffener families;

- primary girders;

- actual chord lengths;

- representative reactions.

I would also like the option to colour members according to utilisation.

Use your judgement on the best visual representation.

## Transparency / Mathcad-Style View

This is extremely important.

The simple GUI should show the answer.

A separate calculation export should show HOW the answer was obtained.

I want something resembling a Mathcad calculation pdf export.

For each important calculation show:

SYMBOLIC EQUATION

AND

NUMERICAL SUBSTITUTION WITH UNITS

AND

RESULT

I want to be able to print/export this as a calculation report, preferably PDF or HTML.

The purpose is that another engineer should be able to check the calculation without reading the source code.

## Verification and Validation

Verification and validation are fundamental requirements of this application,

but I do not want the verification approach to constrain the architecture

unnecessarily.

A /references/verification_cases.md file contains initial benchmark problems

that I have identified. Review these as part of understanding the problem.

Treat them as a starting verification basis, not a complete or immutable test

specification.

I want a clear distinction between:

VERIFICATION

"Have we implemented and solved the chosen equations correctly?"

and:

VALIDATION

"Are the equations, assumptions and structural idealisation appropriate to

the physical problem being represented?"

These must not be conflated.

For verification, develop a hierarchy of tests ranging from very simple

closed-form problems to representative structural load paths.

At minimum the calculation engine should be independently tested for:

- pressure-to-line-load conversion;

- simply supported beam response;

- fixed-ended beam response;

- uniform and concentrated loads;

- eccentric point loads;

- composite plate-and-stiffener section properties;

- plate-panel behaviour;

- two-way load sharing or compatibility;

- reaction transfer between structural levels;

- circular chord geometry where applicable;

- equilibrium and conservation of load;

- quick scantling generation;

- optimisation, if optimisation is implemented.

Prefer benchmark cases that are sufficiently simple that an engineer can

reproduce the result with a calculator, textbook equation or short hand

calculation.

For complicated functionality, construct verification progressively from

already verified components rather than relying on one large end-to-end

comparison.

Examples include:

simple beam

→ composite stiffened beam

→ two compatible intersecting members

→ representative grillage

→ tertiary-to-secondary reaction transfer

→ secondary-to-primary reaction transfer

→ complete simplified structural load path.

Every significant calculation module should have at least one independent

benchmark.

Where possible, test not only absolute answers but physical invariants and

limiting behaviour.

Examples:

- support reactions must equal applied load;

- allocated pressure fractions must sum to unity;

- compatible intersecting members must produce compatible displacement;

- two identical orthogonal members should produce a symmetric load split;

- increasing member stiffness should change load attraction in the physically

  expected direction;

- reducing span should increase member stiffness in the expected manner;

- circular chord length should reduce as distance from the circle centre

  increases;

- invalid geometry must produce a controlled error rather than a numerical

  answer.

The application should automatically run numerical audit checks as part of

every calculation.

A calculation that fails equilibrium, compatibility or a fundamental numerical

audit must be reported as:

CALCULATION INVALID

rather than PASS or FAIL.

PASS/FAIL should only be used after the calculation itself has been shown to

be internally valid.

For validation, use the supplied engineering references to assess whether each

analytical model is appropriate for:

- the geometry;

- loading;

- boundary conditions;

- member hierarchy;

- plate behaviour;

- intended concept-design fidelity.

Do not describe successful software verification as validation of the

structural model.

Similarly, agreement with one existing spreadsheet or numerical model is

useful evidence but is not by itself proof that either model is physically

correct.

As part of the initial design proposal:

1. Review /references/verification_cases.md.

2. Identify gaps or weak benchmarks.

3. Propose a verification matrix.

4. Identify the independent basis for each test.

5. Separate tests of established mechanics from tests of our own engineering

   idealisations.

6. Identify what additional evidence would be needed for model validation.

7. Propose numerical tolerances appropriate to each class of test.

Do not change a benchmark expected result merely because the application

produces a different result.

If the application disagrees with a benchmark, investigate the discrepancy

and determine whether:

- the implementation is wrong;

- the benchmark is wrong;

- the units differ;

- the assumptions differ;

- the structural idealisation differs.

Record the resolution.

The objective is not simply to create a large unit-test suite.

The objective is to build an evidence chain showing that increasingly complex

calculations are assembled from simpler, independently verified components.

## Plate Behaviour

The plate itself must not disappear from the model.

I need at least a preliminary local plate check between stiffeners.

I also need the attached plate to participate appropriately in composite stiffener section properties.

Effective breadth should be explicit and selectable.

Possible methods may include:

- full tributary breadth;

- user-defined breadth;

- a simple multiple-of-thickness rule;

- an elastic effective-breadth formulation.

Do not choose one silently.

Show the selected method in the calculation report.

## References

A /references directory contains engineering references that I want you to review before deciding the calculation methodology.

Do not assume that every equation, method or coefficient in these references is applicable to this problem.

Use the references to:

- establish the underlying mechanics;
- identify accepted analytical formulations;
- construct verification cases;
- challenge my proposed simplified methods;
- identify assumptions and applicability limits;
- provide traceable sources for equations used by the application.

Maintain a calculation-reference register identifying, for every significant implemented equation:

- equation name;
- source;
- edition;
- chapter/table/equation/page where practical;
- variables;
- units;
- application within this program;
- assumptions;
- limitations;
- implementation file/function;
- automated verification test.

Distinguish carefully between:

- **Referenced equation** — directly supported by supplied literature.

- **Derived equation** — algebraically derived from referenced theory. Show the derivation.

- **Engineering idealisation** — a simplified representation adopted for this application.

- **User-defined criterion** — an allowable, limit or sizing rule supplied by the user.

- **Software/numerical method** — an implementation choice rather than a physical law.

Never present an engineering idealisation as though it were directly stated by a reference.

Where supplied references disagree or use different assumptions, explain the difference rather than silently choosing one.

Do not implement an equation simply because it appears in a reference. Establish that its boundary conditions, geometry, load case and other assumptions match the model being solved.

Before coding the calculation engine, review the supplied references and produce a proposed calculation basis and verification matrix for my approval.

The folder structure could include

```
/references
    /core_mechanics
        Roark_Formulas_for_Stress_and_Strain.pdf
        Timoshenko_Strength_of_Materials.pdf
        Timoshenko_Theory_of_Plates_and_Shells.pdf
    /ship_structures
        Hughes_Ship_Structural_Design.pdf
        Hughes_Paik_Ship_Structural_Analysis_and_Design.pdf
        Paik_Steel_Plated_Structures.pdf
    /project_notes
        calculation_philosophy.md
        assumptions.md
        verification_cases.md
        terminology.md
    reference_register.md
```

## Engineering Status of the Tool

This should be clearly described as a preliminary structural-design and exploration tool.

It should distinguish:

- documented equation;

- user input;

- engineering assumption;

- default value;

- calculated result;

- acceptance criterion;

- warning.

Do not invent compliance with any design standard.

If coefficients or limits are generic placeholders, identify them as such.

## Software Requirements

Choose an appropriate technology stack based on:

- ease of development using Claude Code;

- interactive engineering graphics;

- mathematical equation rendering;

- PDF reporting;

- testability;

- maintainability;

- future expansion;

- ability to package the application for easy local use.

I have successfully worked with Google Sheets and the App extension and so I would probably use this by default.

However, decide the architecture after considering the complete problem.

## What I Want You to Do First

DO NOT START CODING YET.

First produce a design proposal containing:

1. Your understanding of the engineering problem.

2. A proposed structural-analysis philosophy.

3. Which aspects of my proposed methodology you agree with.

4. Which aspects you would change and why.

5. A proposed underlying calculation model that can represent:

   - major bulkheads;

   - decks;

   - minor bulkheads.

6. A calculation dependency diagram.

7. The major engineering assumptions.

8. The critical limitations of the simplified analysis.

9. The minimum set of inputs.

10. The results the application should calculate.

11. Your proposed user workflow.

12. A rough GUI wireframe.

13. Your proposed visualisation approach.

14. Your proposed calculation/report format.

15. Your proposed verification strategy.

16. How you would implement quick scantling generation.

17. Whether you recommend optimisation and, if so, how.

18. A proposed software architecture and technology stack.

19. A staged development plan from minimum verified calculator to the fuller application.

20. Any requirements in this brief that you believe are unnecessary, contradictory or likely to produce a poor engineering tool.

21. Any important requirements that I have missed.

Be willing to challenge the brief.

Optimise for:

TRANSPARENCY

+ ENGINEERING CREDIBILITY

+ SIMPLICITY

+ AUDITABILITY

+ USEFUL CONCEPT-DESIGN EXPLORATION

rather than maximum functionality.

After presenting the proposal, STOP.

Do not create files or start coding until I have reviewed and agreed the proposed approach.

---

## Appendix A: Author's initial notes on references (same message, verbatim)

These notes accompanied the brief. They have also been used to seed
`references/reference_register.md` and `references/project_notes/calculation_philosophy.md`.

### Core analytical references

**Timoshenko & Woinowsky-Krieger, *Theory of Plates and Shells***
- Classical thin-plate theory
- Rectangular plates under lateral pressure
- Boundary-condition effects
- Deflection and stress behaviour
- Useful foundation for understanding whether the simplified plate/grillage assumptions are sensible.

**Roark's *Formulas for Stress and Strain***
- Probably the most directly useful day-to-day reference.
- Beam cases, point loads, UDLs, fixed versus simply supported ends.
- Rectangular plate coefficients.
- Excellent for generating benchmark cases that Claude can reproduce and test.

**Timoshenko, *Strength of Materials***
- Beam bending, shear, deflection and elementary structural mechanics.
- Useful as the basic reference for the simple one-way mode.

**Megson, *Structural and Stress Analysis***
- More approachable than Timoshenko for some of the general structural derivations.
- Helpful for stiffness methods, compatibility and load paths.

### Particularly useful for your stiffened-plate problem

**Hughes & Paik, *Ship Structural Analysis and Design***
- Very relevant to the actual kind of structural system you're modelling.
- Stiffened panels, ship structures, plate/stiffener interaction and structural idealisation.
- I would put this fairly high up your list.

**Paik & Thayamballi, *Ultimate Limit State Design of Steel-Plated Structures***
- Valuable later when you start thinking beyond elastic stress checks.
- Plate/stiffener buckling, ultimate strength and stiffened-panel behaviour.
- I would not let Claude implement all of this in V1.

**Owen Hughes, *Ship Structural Design: A Rationally-Based, Computer-Aided Optimization Approach***
- Especially relevant to your longer-term idea of searching for efficient scantlings and minimum-weight structures.
- Helps stop the optimisation from degenerating into "make every dimension smaller until utilisation = 1".

### Initial reference register (topic → preferred reference)

| Topic | Preferred reference | Purpose |
|---|---|---|
| Beam UDL | Roark | Moment/shear/deflection |
| Beam point loads | Roark | Superposition/benchmark |
| Thin plate bending | Timoshenko | Theory |
| Plate coefficients | Roark / Timoshenko | Practical calculation |
| Composite stiffener | Hughes/Paik | Stiffened-panel treatment |
| Effective breadth | Defined source | Composite properties |
| Stiffened plate behaviour | Hughes & Paik | Structural idealisation |
| Ultimate strength | Paik & Thayamballi | Future capability |
| Grillages | Matrix structural analysis reference | Future beam-grid model |
| Optimisation | Hughes | Structural-weight design |

### Initial calculation philosophy

See `references/project_notes/calculation_philosophy.md` (carried over verbatim).

---

## Addendum B: Author decisions after the brief (2026-11-25)

These decisions supersede the brief's open "Software Requirements" choice where
they conflict.

1. **Delivery:** the application is a static HTML application published on
   **GitHub Pages**, so it can be opened by link on different computers. The
   same build must also work as a downloaded file opened locally with no
   internet connection (for restricted networks where github.io may be blocked).
   No backend, no login and no runtime dependence on external services or CDNs.
2. **Save / load:** the user can save the complete set of inputs (geometry,
   material, loads, scantlings, method selections, criteria) to a project file
   on their own computer and load it again later. The file format should be
   human-readable, versioned (schema version in the file), and validated on
   load, with a clear error for invalid or incompatible files. Saved project
   files stay on the user's machine and are not stored in the repository.
3. **Public hosting caution:** a GitHub Pages site on a free plan is publicly
   reachable. The repository and site must contain only generic, unclassified
   material. No real vessel data in code, defaults, examples or tests.
