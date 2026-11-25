import numpy as np, sys
sys.path.insert(0,'.')
exec(open('seed_benchmark_checks.py').read().split('banner("B2/B3')[0])  # load beam_fe
E=2e5; EI=E*1e7; L=2000.0
def fe_patch(bc, x1, x2, w=60.0, n=2000):
    # nodal-consistent: UDL on elements inside patch
    n_nodes=n+1; le=L/n; x=np.linspace(0,L,n_nodes); nd=2*n_nodes
    K=np.zeros((nd,nd)); F=np.zeros(nd)
    k=EI/le**3*np.array([[12,6*le,-12,6*le],[6*le,4*le**2,-6*le,2*le**2],[-12,-6*le,12,-6*le],[6*le,2*le**2,-6*le,4*le**2]])
    for e in range(n):
        d=[2*e,2*e+1,2*e+2,2*e+3]; K[np.ix_(d,d)]+=k
        xm=(x[e]+x[e+1])/2
        if x1<=xm<=x2: F[d]+=w*np.array([le/2,le**2/12,le/2,-le**2/12])
    fixed=[0,nd-2] if bc=='SS' else ([0,1,nd-2,nd-1] if bc=='FF' else [0,nd-2,nd-1])  # 'PF': pinned left, fixed right
    free=[i for i in range(nd) if i not in fixed]
    u=np.zeros(nd); u[free]=np.linalg.solve(K[np.ix_(free,free)],F[free]); R=K@u-F
    return x,u[0::2],R
x,d,R=fe_patch('SS',500,1500); print("V-B5 R",-R[0],-R[-2],"delta_mid",d[1000])
x,d,R=fe_patch('SS',0,800);  print("V-B6 R",-R[0],-R[-2],"delta(1000)",d[1000])
RA=-R[0]; xs=np.linspace(0,800,80001); M=RA*xs-60*xs**2/2; print("   Mmax",M.max(),"at",xs[M.argmax()])
x,d,R=fe_patch('FF',0,1000); print("V-B7 R",-R[0],-R[-2],"M_A",R[1],"M_B",R[-1])
x,d,R=fe_patch('PF',0,2000); print("V-B8 R_fixed",-R[-2],"M_fixed",R[-1])
