function mean(values) { return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null; }
function variance(values, m) { return values.length > 1 ? values.reduce((s,x)=>s+(x-m)**2,0)/(values.length-1) : Infinity; }

export function estimateObservationalAssociation(rows) {
  const valid = rows.filter(r => r.x !== null && r.y !== null);
  if (valid.length < 2) return { estimate: null, n: valid.length };
  const mx = mean(valid.map(r=>r.x)), my = mean(valid.map(r=>r.y));
  const cov = mean(valid.map(r=>(r.x-mx)*(r.y-my)));
  const vx = mean(valid.map(r=>(r.x-mx)**2));
  return { estimate: vx > 1e-9 ? cov/vx : null, n: valid.length };
}

export function learnInterventionalEffect(rows, { minPerArm = 30, threshold = 0.35 } = {}) {
  const minus = rows.filter(r=>r.requestedX === -1 && r.y !== null).map(r=>r.y);
  const plus = rows.filter(r=>r.requestedX === 1 && r.y !== null).map(r=>r.y);
  const n = Math.min(minus.length, plus.length);
  if (n < minPerArm) return { status:"undetermined", effect:null, confidence:0, nMinus:minus.length, nPlus:plus.length };
  const effect = (mean(plus)-mean(minus))/2;
  const se = 0.5 * Math.sqrt(variance(plus,mean(plus))/plus.length + variance(minus,mean(minus))/minus.length);
  const z = Math.abs(effect) / Math.max(se,1e-9);
  const confidence = Math.max(0, Math.min(0.99, 1-Math.exp(-0.5*z*z)));
  return { status: Math.abs(effect)>=threshold ? "causal-effect-supported" : "no-causal-effect-detected",
    effect, confidence, standardError:se, nMinus:minus.length, nPlus:plus.length,
    pathway:"unresolved" };
}
