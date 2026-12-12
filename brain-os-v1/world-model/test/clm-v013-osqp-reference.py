import json, sys
import numpy as np
import scipy.sparse as sp
import osqp

d=json.load(sys.stdin)
G=np.asarray(d["G"],dtype=float); c=np.asarray(d["c"],dtype=float)
n=int(d["n"]); p=len(c); alpha=float(d["alpha"]); rho=float(d["rho"])
Pbeta=G/n + alpha*(1-rho)*np.eye(p)
P=sp.block_diag((sp.csc_matrix(Pbeta),sp.csc_matrix((p,p))),format="csc")
q=np.concatenate((-c/n,np.full(p,alpha*rho)))
I=sp.eye(p,format="csc"); Z=sp.csc_matrix((p,p))
A=sp.vstack((sp.hstack((I,-I)),sp.hstack((-I,-I))),format="csc")
solver=osqp.OSQP()
solver.setup(P=P,q=q,A=A,l=np.full(2*p,-np.inf),u=np.zeros(2*p),
             eps_abs=1e-9,eps_rel=1e-9,max_iter=200000,polishing=True,
             verbose=False,adaptive_rho=True)
r=solver.solve()
if r.info.status_val not in (1,2):
    raise RuntimeError("OSQP failed: "+str(r.info.status))
beta=np.asarray(r.x[:p])
quad=(beta@G@beta-2*beta@c+float(d["sy"]))/(2*n)
obj=quad+alpha*rho*np.abs(beta).sum()+0.5*alpha*(1-rho)*(beta@beta)
print(json.dumps({"status":r.info.status,"beta":beta.tolist(),"objective":float(obj),
 "primalResidual":float(r.info.prim_res),"dualResidual":float(r.info.dual_res),
 "iterations":int(r.info.iter)}))
