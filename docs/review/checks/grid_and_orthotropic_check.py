import numpy as np, math
E=2e5; I=1e7; EI=E*I; p=0.1; s=600.0
# --- orthotropic H=0, SS, a=2000 (x, short-span family), b=3000 ---
def ortho(a,b,Dx,Dy,N=401):
    Mx=0; w=0; fx=0
    for m in range(1,N,2):
        for n in range(1,N,2):
            q=16*p/(math.pi**2*m*n); den=(m**4*Dx/a**4+n**4*Dy/b**4)
            r=(m**4*Dx/a**4)/den; sg=math.sin(m*math.pi/2)*math.sin(n*math.pi/2)
            Mx+=q*r*(a/(m*math.pi))**2*sg; w+=q/(math.pi**4*den)*sg
            fx+=64/(math.pi**4*m*m*n*n)*r
    return Mx, w, fx
for a,b in ((2000,2000),(2000,3000)):
    Mx,w,fx=ortho(a,b,EI/s,EI/s)
    print(f"ortho H=0 {a}x{b}: centre member M = {Mx*s:.3e} Nmm, w = {w:.3f} mm, x-share {fx:.3f}; one-way wL2/8 = {p*s*a**2/8:.3e}")
# --- discrete grid by flexibility: short members span 2000 (y), long members span 3000 (x) ---
def defl_point(L,a,x):  # SS beam unit load at a, deflection at x
    b=L-a
    if x<=a: return b*x*(L*L-b*b-x*x)/(6*EI*L)
    return a*(L-x)*(L*L-a*a-(L-x)**2)/(6*EI*L)
def defl_udl(L,w,x): return w*x*(L**3-2*L*x*x+x**3)/(24*EI)
def run(xs, ys, Lshort=2000, Llong=3000, w=p*s):
    # unknown X[i,j] = force from long member i (at y_i) acting UP on short member j (at x_j)
    n=len(ys)*len(xs); A=np.zeros((n,n)); rhs=np.zeros(n)
    idx=lambda i,j:i*len(xs)+j
    for i,yi in enumerate(ys):
        for j,xj in enumerate(xs):
            r=idx(i,j)
            # short member j deflection at yi: udl - sum_k X[k,j]*f(y_k->y_i)
            rhs[r]=defl_udl(Lshort,w,yi)
            for k,yk in enumerate(ys): A[r,idx(k,j)]+=defl_point(Lshort,yk,yi)
            # long member i deflection at xj: + sum_l X[i,l]*f(x_l->x_j)
            for l,xl in enumerate(xs): A[r,idx(i,l)]+=defl_point(Llong,xl,xj)
    X=np.linalg.solve(A,rhs).reshape(len(ys),len(xs))
    jc=len(xs)//2
    # centre short member moment at mid-span y=1000
    M=w*Lshort**2/8
    for k,yk in enumerate(ys):
        a_=yk; b_=Lshort-yk; P=X[k,jc]
        M-= P*(b_*1000/Lshort if 1000<=a_ else a_*(Lshort-1000)/Lshort)
    return X, M
for xs,ys,lab in (([300,900,1500,2100,2700],[400,1000,1600],"5x3 (x 300..2700, y 400..1600)"),
                  ([500,1000,1500,2000,2500],[500,1000,1500],"5x3 (500 grid)")):
    X,M=run(xs,ys)
    print(lab,": centre short-member M =",f"{M:.3e}","  intersection forces on centre member (N, +up):",np.round(X[:,len(xs)//2],0))
    print("   forces on all members row y=1000:",np.round(X[1],0))
