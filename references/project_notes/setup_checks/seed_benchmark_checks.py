"""
Independent numerical cross-checks for the seed benchmarks in
references/project_notes/verification_cases.md.

Purpose: confirm that the closed-form / tabulated expected values written into
the seed benchmark file are correct, using a *different* route from the closed
form (direct stiffness beam FE, Navier double series, finite-difference plate
solution, strip integration). This script is set-up evidence only; it is NOT
the application's test suite and must not be imported by it.

Units: N, mm, MPa (N/mm^2). Run: python seed_benchmark_checks.py
Requires: numpy, scipy
"""
import math
import numpy as np
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve

E = 200_000.0   # MPa  (benchmark value, not an application default)
NU = 0.3


def banner(t):
    print("\n" + "=" * 78 + "\n" + t + "\n" + "=" * 78)


# ---------------------------------------------------------------------------
# Euler-Bernoulli beam FE (cubic Hermite elements) - independent of Roark 8.1
# ---------------------------------------------------------------------------
def beam_fe(L, EI, n_el, bc, point_loads=(), udl=0.0):
    """bc: 'SS' or 'FF'. point_loads: [(x, P)] downward positive.
    Returns nodes x, deflection w (down +), reactions dict, element end moments."""
    n_nodes = n_el + 1
    le = L / n_el
    x = np.linspace(0, L, n_nodes)
    ndof = 2 * n_nodes
    K = np.zeros((ndof, ndof))
    F = np.zeros(ndof)
    k = EI / le**3 * np.array([[12, 6*le, -12, 6*le],
                               [6*le, 4*le**2, -6*le, 2*le**2],
                               [-12, -6*le, 12, -6*le],
                               [6*le, 2*le**2, -6*le, 4*le**2]])
    fq = udl * np.array([le/2, le**2/12, le/2, -le**2/12])
    for e in range(n_el):
        d = [2*e, 2*e+1, 2*e+2, 2*e+3]
        K[np.ix_(d, d)] += k
        F[d] += fq
    for xp, P in point_loads:
        i = int(round(xp / le))
        assert abs(x[i] - xp) < 1e-9, "point load must sit on a node"
        F[2*i] += P
    fixed = [0, 2*(n_nodes-1)] if bc == "SS" else [0, 1, 2*(n_nodes-1), 2*(n_nodes-1)+1]
    free = [d for d in range(ndof) if d not in fixed]
    u = np.zeros(ndof)
    u[free] = np.linalg.solve(K[np.ix_(free, free)], F[free])
    R = K @ u - F
    return x, u[0::2], u[1::2], R, fixed


banner("B2/B3  UDL beam: w = 60 N/mm, L = 2000 mm, EI = E*1.0e7")
L, I, w = 2000.0, 1.0e7, 60.0
EI = E * I
for bc in ("SS", "FF"):
    x, d, th, R, fixed = beam_fe(L, EI, 200, bc, udl=w)
    if bc == "SS":
        cf = dict(R=w*L/2, Mmax=w*L**2/8, dmax=5*w*L**4/(384*EI))
    else:
        cf = dict(R=w*L/2, Mend=w*L**2/12, Mmid=w*L**2/24, dmax=w*L**4/(384*EI))
    print(bc, "closed form:", {k: round(v, 6) for k, v in cf.items()})
    print(bc, "FE: R_left = %.4f N, R_right = %.4f N, sum = %.4f (applied %.1f)"
          % (R[fixed[0]], R[fixed[-2] if bc == 'FF' else fixed[-1]], R[0] + R[2*200], w*L))
    print(bc, "FE: max deflection = %.6f mm" % d.max())
    if bc == "FF":
        print("FF FE: fixed-end moment (left) = %.1f N.mm" % R[1])

banner("B4  Fixed-fixed beam, off-centre point load (Roark Table 8.1 case 1d form)")
P, a, L = 10_000.0, 500.0, 2000.0
b = L - a
cf = dict(
    RA=P*b**2*(3*a+b)/L**3, RB=P*a**2*(a+3*b)/L**3,
    MA=-P*a*b**2/L**2, MB=-P*a**2*b/L**2,
    M_load=2*P*a**2*b**2/L**3,
    d_load=P*a**3*b**3/(3*EI*L**3),
)
# max deflection lies in the longer segment; with a<b mirror the a>b formula
ap, bp = b, a
cf["d_max"] = 2*P*ap**3*bp**2/(3*EI*(3*ap+bp)**2)
cf["x_dmax_from_left"] = L - 2*ap*L/(3*ap+bp)
for k_, v in cf.items():
    print("  closed form %-18s = %.6f" % (k_, v))
x, d, th, R, fixed = beam_fe(L, EI, 400, "FF", point_loads=[(a, P)])
i_load = int(round(a / (L/400)))
print("  FE R_A = %.4f, R_B = %.4f, sum = %.4f" % (R[0], R[800], R[0] + R[800]))
print("  FE M_A (reaction moment) = %.2f, M_B = %.2f" % (R[1], R[801]))
print("  FE deflection under load = %.6f mm" % d[i_load])
print("  FE max deflection = %.6f mm at x = %.1f mm" % (d.max(), x[d.argmax()]))
# moment under load from statics using FE reactions (sagging +): M = R_A*a + M_A(react)
print("  M under load from FE reactions = %.1f N.mm" % (R[0]*a - R[1]))

banner("B5  Simply supported beam, off-centre point load (statically determinate)")
x, d, th, R, fixed = beam_fe(L, EI, 400, "SS", point_loads=[(a, P)])
print("  closed form R_A = Pb/L = %.1f, R_B = Pa/L = %.1f, M = Pab/L = %.1f" % (P*b/L, P*a/L, P*a*b/L))
print("  closed form d_load = P a^2 b^2/(3EIL) = %.6f mm" % (P*a**2*b**2/(3*EI*L)))
print("  FE R_A = %.4f, R_B = %.4f, d_load = %.6f" % (R[0], R[800], d[i_load]))

# ---------------------------------------------------------------------------
banner("B6  Composite T: plate 600x10, web 200x8, flange 80x12 (datum: plate outer face)")
parts = {  # name: (width b, height h, centroid from datum)
    "plate": (600.0, 10.0, 5.0),
    "web": (8.0, 200.0, 10.0 + 100.0),
    "flange": (80.0, 12.0, 10.0 + 200.0 + 6.0),
}
A = sum(bb*hh for bb, hh, _ in parts.values())
ybar = sum(bb*hh*yc for bb, hh, yc in parts.values()) / A
Iown = sum(bb*hh**3/12 for bb, hh, _ in parts.values())
Ad2 = sum(bb*hh*(yc-ybar)**2 for bb, hh, yc in parts.values())
Ina = Iown + Ad2
H = 10 + 200 + 12
print("  A = %.1f mm2, ybar = %.4f mm, I_own = %.1f, sum A d^2 = %.1f, I_NA = %.1f mm4" % (A, ybar, Iown, Ad2, Ina))
print("  Z_plate (outer face) = I/ybar = %.1f mm3;  Z_flange (top) = I/(H-ybar) = %.1f mm3" % (Ina/ybar, Ina/(H-ybar)))
print("  web area h_w*t_w = %.1f mm2; mass per metre (rho 7850) incl plate = %.3f kg/m, stiffener only = %.3f kg/m"
      % (200*8, A*1e-6*7850, (A-6000)*1e-6*7850))
# independent: fine strip integration
ys = np.linspace(0, H, 2_200_001)
dy = ys[1]-ys[0]
ym = 0.5*(ys[1:]+ys[:-1])
width = np.where(ym < 10, 600.0, np.where(ym < 210, 8.0, 80.0))
A2 = np.sum(width*dy); y2 = np.sum(width*ym*dy)/A2; I2 = np.sum(width*(ym-y2)**2*dy)
print("  strip integration: A = %.3f, ybar = %.5f, I = %.1f" % (A2, y2, I2))

# ---------------------------------------------------------------------------
banner("B7  Simply supported rectangular plate, uniform pressure: Navier double series")


def navier_ss(a_over_b, nu=NU, nterms=301):
    """Plate a (long, x) by b (short, y), b=1, q=1, D=1. Returns
    w_max coefficient (x q b^4/D), Mx and My at centre (x q b^2)."""
    b_ = 1.0
    a_ = a_over_b
    w = Mx = My = 0.0
    for m in range(1, nterms, 2):
        for n in range(1, nterms, 2):
            s = math.sin(m*math.pi/2)*math.sin(n*math.pi/2)
            den = m*n*((m/a_)**2 + (n/b_)**2)**2
            amn = 16.0/(math.pi**6*den)
            w += amn*s
            Mx += amn*s*math.pi**2*((m/a_)**2 + nu*(n/b_)**2)
            My += amn*s*math.pi**2*((n/b_)**2 + nu*(m/a_)**2)
    return w, Mx, My


for r in (1.0, 2.0):
    wc, Mx, My = navier_ss(r)
    Mmax = max(Mx, My)
    print("  a/b=%.1f: w = %.6f q b^4/D  -> Roark alpha = w*12(1-nu^2) = %.4f ; "
          "M_short-dir = %.5f q b^2 -> Roark beta = 6M = %.4f"
          % (r, wc, wc*12*(1-NU**2), Mmax, 6*Mmax))

# ---------------------------------------------------------------------------
banner("B8  Clamped rectangular plate, uniform pressure: finite-difference biharmonic")


def clamped_fd(a_over_b, nb):
    """Short side b = 1 with nb intervals; long side a. q=1, D=1.
    Clamped: w=0 and dw/dn=0 (ghost node mirror). Returns w_centre,
    centre moment (short-span direction) and edge moment at mid long edge."""
    h = 1.0/nb
    na = int(round(a_over_b*nb))
    nx, ny = na-1, nb-1           # interior nodes; x along a, y along b
    N = nx*ny
    idx = lambda i, j: (j-1)*nx + (i-1)
    K = lil_matrix((N, N))
    stencil = [(0, 0, 20), (1, 0, -8), (-1, 0, -8), (0, 1, -8), (0, -1, -8),
               (1, 1, 2), (1, -1, 2), (-1, 1, 2), (-1, -1, 2),
               (2, 0, 1), (-2, 0, 1), (0, 2, 1), (0, -2, 1)]
    for j in range(1, ny+1):
        for i in range(1, nx+1):
            r = idx(i, j)
            for di, dj, c in stencil:
                ii, jj = i+di, j+dj
                if ii in (0, na) or jj in (0, nb):
                    continue          # boundary w = 0
                if ii == -1: ii = 1   # clamped ghost mirror
                if ii == na+1: ii = na-1
                if jj == -1: jj = 1
                if jj == nb+1: jj = nb-1
                K[r, idx(ii, jj)] += c
    rhs = np.full(N, h**4)
    w = spsolve(K.tocsr(), rhs)
    W = np.zeros((na+1, nb+1))
    for j in range(1, ny+1):
        for i in range(1, nx+1):
            W[i, j] = w[idx(i, j)]
    ic, jc = na//2, nb//2
    wc = W[ic, jc]
    wyy = (W[ic, jc+1]-2*W[ic, jc]+W[ic, jc-1])/h**2
    wxx = (W[ic+1, jc]-2*W[ic, jc]+W[ic-1, jc])/h**2
    M_centre = -(wyy + NU*wxx)
    # edge y=0 at mid long side: w_yy = 2 w_1 / h^2 (ghost mirror), w_xx = 0
    M_edge = -(2*W[ic, 1]/h**2)
    return wc, M_centre, M_edge


for r in (1.0, 2.0):
    res = [clamped_fd(r, nb) for nb in (40, 80)]
    # Richardson extrapolation (O(h^2))
    ext = [(4*res[1][k]-res[0][k])/3 for k in range(3)]
    wc, Mc, Me = ext
    print("  a/b=%.1f  nb=40: %s  nb=80: %s" % (r, np.round(res[0], 6), np.round(res[1], 6)))
    print("           extrapolated: w = %.6f q b^4/D (alpha = %.4f), M_centre = %.5f (beta2 = %.4f), "
          "M_edge = %.5f (beta1 = %.4f)" % (wc, wc*12*(1-NU**2), Mc, 6*Mc, Me, 6*abs(Me)))

# ---------------------------------------------------------------------------
banner("B9  Two simply supported beams crossing at mid-spans, point load at intersection")
P, L1, L2, I1, I2 = 10_000.0, 2000.0, 3000.0, 1.0e7, 1.0e7
k1, k2 = 48*E*I1/L1**3, 48*E*I2/L2**3
P1, P2 = P*k1/(k1+k2), P*k2/(k1+k2)
print("  P1 = %.4f N (= 27/35 P = %.4f), P2 = %.4f N (= 8/35 P = %.4f)" % (P1, 27/35*P, P2, 8/35*P))
print("  delta1 = %.6f mm, delta2 = %.6f mm" % (P1/k1, P2/k2))
# independent: assemble 2-beam grid with FE, couple vertical dof at intersection
n = 200
x1, *_ = beam_fe(L1, E*I1, n, "SS")
# flexibility approach: unit load at mid-span deflections from FE
_, d1, *_ = beam_fe(L1, E*I1, n, "SS", point_loads=[(L1/2, 1.0)])
_, d2, *_ = beam_fe(L2, E*I2, n, "SS", point_loads=[(L2/2, 1.0)])
f1, f2 = d1[n//2], d2[n//2]
P1fe = P*f2/(f1+f2)
print("  FE flexibilities f1 = %.6e, f2 = %.6e mm/N -> P1 = %.4f N" % (f1, f2, P1fe))

banner("B10 Rankine-Grashof style UDL split (the brief's eta formula) - idealisation test")
s1 = s2 = 600.0
for (C1, C2) in ((5/384, 5/384), (5/384, 1/384)):
    K1 = E*I1/(C1*s1*L1**4); K2 = E*I2/(C2*s2*L2**4)
    eta1 = K1/(K1+K2)
    p = 0.1
    d1_ = C1*eta1*p*s1*L1**4/(E*I1); d2_ = C2*(1-eta1)*p*s2*L2**4/(E*I2)
    print("  C1=%.5f C2=%.5f: eta1 = %.6f, eta2 = %.6f, sum = %.1f, delta1 = %.6f, delta2 = %.6f mm"
          % (C1, C2, eta1, 1-eta1, eta1+(1-eta1), d1_, d2_))
print("  (equal I, s, both SS: eta1 = L2^4/(L1^4+L2^4) = %.6f)" % (L2**4/(L1**4+L2**4)))

banner("B11 Chord of circular boundary: c = 2 sqrt(R^2 - d^2), R = 3500 mm")
R_ = 3500.0
for d_ in (0.0, 1500.0, 3000.0, 3500.0):
    print("  d = %6.1f -> c = %.4f mm" % (d_, 2*math.sqrt(R_**2-d_**2)))

banner("B12 Two-level load path equilibrium (minor bulkhead with one horizontal girder)")
p, Bw, Hh, s = 0.1, 3000.0, 2000.0, 500.0
stiff_x = [500, 1000, 1500, 2000, 2500]
w_st = p*s
span = 1000.0
R_end = w_st*span/2
girder_point = 2*R_end
girder_total = girder_point*len(stiff_x)
girder_R = girder_total/2   # symmetric point loads on SS girder of span 3000
bottom = top = R_end*len(stiff_x)
sides = 2*(s/2)*Hh*p
print("  applied p*A = %.1f N" % (p*Bw*Hh))
print("  stiffener line load %.1f N/mm, end reaction %.1f N; girder receives %.1f N per stiffener"
      % (w_st, R_end, girder_point))
print("  girder end reactions %.1f + %.1f; bottom boundary %.1f; top boundary %.1f; side strips %.1f"
      % (girder_R, girder_R, bottom, top, sides))
print("  sum of boundary reactions = %.1f N" % (2*girder_R + bottom + top + sides))
# girder max moment: SS span 3000 with 5 equal point loads 50 kN at 500..2500
Pg = girder_point
Mg = girder_R*1500 - sum(Pg*(1500-xx) for xx in stiff_x if xx < 1500)
print("  girder mid-span moment = %.1f N.mm" % Mg)

banner("B13 Effective breadth expression read from Faulkner (1973) Part I Eq.(1)")
for b_, CL in ((600.0, 2000.0), (600.0, 1000.0), (600.0, 1800.0)):
    r = 1.1/(1+2*(b_/CL)**2)
    print("  b = %.0f, C_L = %.0f: b_e/b = 1.1/(1+2(b/C_L)^2) = %.4f -> min(1, .) = %.4f"
          % (b_, CL, r, min(1.0, r)))
