# Design search (Stage 6): what it does, and proof that the early stop is exact

Feedback round 2 (2026-12-02) asked whether the design search can stop at a local minimum, whether
its method comes from a reference, and for a proof that it is implemented correctly. This note
answers those three points. Code: `src/engine/search.ts`. Tests: `tests/verification/search.test.ts`
(V-O1 to V-O5) and `tests/verification/searchProof.test.ts` (V-O6, V-O7).

## 1 Where the method comes from

There is **no reference** behind the search algorithm, and none is claimed. It is a
*Software/numerical method* (EQ-O1) with a *Derived* argument for the early stop, given in §3 below.
The only cited idea is the reason for the optional penalty per member: minimum-weight
optimisation tends to favour many very light members (a "degenerate" design that is expensive to
build). That is attributed to Hughes, *Ship Structural Design* (R-HUGHES), which is **not in the
folder**; the citation stays **TO CONFIRM** (Hughes 1983 or the 1988 SNAME reprint, chapter on
optimisation formulation). Nothing in the search depends on that citation being right.

## 2 What the search does

It is **not** a gradient method, hill-climb or any iterative local search, so it has no starting
point to get trapped near. It is a bounded **enumeration** of a grid the user types in:

| Variable | Values |
|---|---|
| plate thickness t | the user's list (or the current t) |
| stiffener spacing s | the user's list (or the current s) |
| web depth h of each chosen family | from, to, step (or the current section) |

Each section is generated from h by the quick-design ratios and rounding (EQ-Q1/Q2). Every
candidate is checked by the ordinary calculation (`runCalculation`), which alone decides PASS/FAIL
(standing rule 8). A candidate is **feasible** if the status is PASS and no thickness is outside
the stock list.

Objective (smaller is better), per unit plated area A:

  f = (m + c · n) / A

with m the steel mass (kg), n the number of members and c the user's **penalty per member** (kg;
0 = mass only). The penalty is a *User-defined criterion*: it only ranks designs, so a design with
fewer, heavier members can beat one with many light members. It never changes the reported mass,
the checks or feasibility.

The best design is the feasible candidate with the smallest f; equal f (to 10⁻⁹) is broken by the
lower governing utilisation U.

**Why multiple local minima do not matter.** Every combination of t, s and the depths of the
*outer* families is evaluated. Only one shortcut is taken, on the *inner* family (the stiffeners
when they are varied), and §3 shows it cannot skip a better design. So the answer is the **global
minimum over the grid**, however many local minima feasibility or utilisation has. What is not
claimed: anything about designs between or outside the grid values (a finer or wider grid may find
a lighter design), or about a continuous optimum.

## 3 The early stop (pruning) and its proof

**The shortcut.** For each fixed combination of the outer variables (call it a *line*), the inner
depths h₁ < h₂ < … < h_k are tried upwards, and the scan stops at the first feasible one.

**Lemma 1 (each generated dimension is non-decreasing in h).** In `generateSection` (EQ-Q1/Q2):
- t_w = r_tw·h, t_f = r_tf·h (or flat-bar t = r_t·h) are rounded **up** to the next stock value;
  if beyond the largest stock value, the largest is used and the design is marked out of stock;
  then raised to the minimum thickness: x ↦ max(t_min, stock⁺(x)).
- h_w = h and b_f = r_bf·h are rounded **up** to the increment, then raised to the minimum:
  x ↦ max(d_min, ⌈x/Δ⌉Δ).

Each step (multiplying by a fixed positive ratio, rounding up, taking a maximum with a constant)
is a non-decreasing function, and a composition of non-decreasing functions is non-decreasing.
(Also: once a thickness is out of stock at h it is out of stock at every larger h, so those
candidates are infeasible.)

**Lemma 2 (the objective is non-decreasing along a line).** The member area is
A_s = h_w·t_w + b_f·t_f (T) or h·t (flat bar): a sum of products of positive, non-decreasing
quantities, so non-decreasing in h. Along a line, t, s, the layout, the member lengths and every
other section are fixed, so the mass m = ρ(t·A_plate + Σ A_s,i·L_i) is non-decreasing, and n is
constant (members are set by the spacing and positions, not by section depth). So f is
non-decreasing along the line.

**Lemma 3 (equal objective means the same design).** All dimensions are positive and
non-decreasing, so if any dimension grows, A_s grows strictly. Hence f(h_j) = f(h_i) implies the
generated sections are identical, the inputs to the calculation are identical, and U is identical.

**Theorem.** On every line, the first feasible depth h* has the smallest objective among the
feasible depths of that line, and the overall result with the early stop equals the result of
evaluating the whole grid.

*Proof.* Any feasible h_j after h* has f(h_j) ≥ f(h*) (Lemma 2). If strictly greater, it cannot be
the best. If equal, it is the same design with the same U (Lemma 3), so the tie-break keeps h*
— exactly what the full enumeration does, because it also keeps the first of equal candidates
(`better` uses strict inequalities). The depths before h* on the line are all infeasible and are
evaluated either way. Lines are independent and all are visited, so the best over the grid is the
best of the per-line bests in both procedures. ∎

Note what the proof does **not** assume: that strength, utilisation or feasibility are monotone in
h. A deeper stiffener may fail where a shallower one passes (for example when the extra stiffness
attracts more load in the coupled grid); the theorem still holds, because the early stop is
justified by mass, not by strength.

## 4 How this is checked

| Test | What it shows |
|---|---|
| V-O1/V-O5 (`search.test.ts`) | pruned = brute force on a 96-point grid; first feasible is lightest on each line; generated area non-decreasing for h = 50…600 mm |
| V-O6 (`searchProof.test.ts`) | pruned = brute force on every example with quick-design ratios, with and without a member penalty |
| V-O7 (`searchProof.test.ts`) | pruned = brute force when feasibility is **replaced by an arbitrary non-monotone pattern** (several separate feasible islands along each line, i.e. multiple local minima). Only Lemma 2 is used, so the result must still match |
| In the app | "Verify by full enumeration" re-runs the same grid without the early stop and reports whether the optimum is the same |

## 5 Reading the result

- **Report checks with U ≥** (default 0.95): U is the utilisation, demand ÷ allowable, of each
  check. Checks of the best design at or above this value are listed as *active*: these are the
  checks that stop the design getting lighter. It is a reporting threshold only.
- If the best design sits at the end of a range you gave, the true optimum of a wider grid may be
  outside it: widen the range.
- The best design is applied as an ordinary design and re-run; its report is the basis for any
  decision, not the search table (V-O3).
