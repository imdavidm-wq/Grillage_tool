# Earlier Draft Specification (v0, prescriptive): SUPERSEDED

> **Status:** context only. This was an earlier, solution-first prompt written
> before the goal-based brief in `design_brief.md`. **`design_brief.md` takes
> precedence wherever they differ.** It is kept because it records ideas the
> author had considered (HP bulb-flat library, point and patch equipment loads
> with editable dynamic/shock amplification factors, an L/250-style deflection
> limit, a printable audit sheet, single-file offline delivery). Treat each as a
> candidate requirement to accept, adapt or reject in the design proposal, not
> as a decision.
>
> Items in this draft that set-up research suggests need scrutiny are listed in
> `references/project_notes/research_notes.md` (for example "Faulkner's effective
> width equation" for lateral-pressure bending, and the fixed choice of 200
> stations). Wording below is verbatim apart from heading formatting.

---

Build a standalone, offline-capable local structural assessment web application for submarine decks and bulkheads (local pressure and equipment weight loads only; no global hull-girder bending).

## TECH STACK & ARCHITECTURE

- Build as a clean, zero-backend client-side web app (HTML5, Tailwind CSS, vanilla JS or lightweight React/Vite bundle that builds to a single portable HTML file) so it runs offline in any secure engineering environment.

- Strictly separate the engineering math engine (`src/physics.js`) from the UI (`src/App.jsx`). Every function in `src/physics.js` must be pure, deterministic, strictly typed via JSDoc, and include exact textbook citations in comments.

## ENGINEERING SPECIFICATION (`src/physics.js`)

1. Units: Strict SI (mm, N, MPa, kg).

2. Stiffener Library: Pre-load standard HP Bulb Flats (HP80x5 to HP260x12), Flat Bars, and Inverted Angles, plus a "Custom T-Bar / Angle" input mode.

3. Effective Breadth & Composite Properties:

   - Compute effective plate width b_eff using Faulkner's effective width equation.

   - Compute composite neutral axis, I_xx, Z_plate, Z_flange, and shear area A_v.

4. Local Plate Panel Check (Between Stiffeners):

   - Implement exact interpolation of Roark's Formulas for Stress and Strain (Table 11.4) for rectangular plates under uniform pressure (both clamped and simply supported edges) to report max plate bending stress and center deflection.

5. Stiffener 1D Beam Solver (Closed-Form Superposition):

   - Support "Clamped-Clamped" and "Simply Supported" boundary conditions.

   - Combine uniform hydrostatic pressure (w = P * s) with a dynamic list of user-added equipment loads (supporting both Point Loads at position x and Partial Patch/Skid Loads from x1 to x2, each with an editable shock/dynamic amplification factor).

   - Discretize the span into 200 stations to compute exact analytical Shear Force V(x), Bending Moment M(x), and Deflection y(x) curves using Roark's Table 8.1 superposition formulas.

6. Design Checks:

   - Check Plate Bending, Stiffener Flange Bending, Stiffener Plate-Side Bending, Web Shear, and Deflection limit (e.g., L/250) against user-defined yield strength and allowable stress factors.

## UI & VISUALIZATION FEATURES

- Left Panel: Clean engineering inputs (Plate/Span geometry, Material & Allowable Factors, Stiffener selector, Hydrostatic Pressure, and an interactive "Add/Remove Equipment Load" table).

- Right Panel:

  1. Utilization Summary Cards (Pass/Fail badges with exact MPa and % utilization).

  2. Live, scaled SVG Cross-Section Diagram showing the attached plate (b_eff), stiffener profile, and neutral axis location.

  3. Interactive SVG/Canvas plots showing the load schematic, Shear Force Diagram (SFD), and Bending Moment Diagram (BMD) along the stiffener span.

  4. "Export Calculation Audit Sheet" button that generates a clean, printable HTML/PDF calculation report showing every input, intermediate formula value, textbook citation, and check result.

## VERIFICATION SUITE (`tests/physics.test.js`)

- Write an automated test suite using Vitest/Node assert that verifies `physics.js` against 3 closed-form analytical textbook benchmarks (uniformly loaded clamped plate, clamped beam with off-center point load, and composite T-section properties). Run the tests and confirm 100% pass before finishing.
