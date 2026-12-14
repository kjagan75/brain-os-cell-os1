// C.7.2.2: three uncertainty policies fitted only on calibration partitions.
const sorted=(xs)=>[...xs].sort((a,b)=>a-b);
const quantile=(xs,q)=>{const a=sorted(xs);return a[Math.min(a.length-1,Math.max(0,Math.ceil(q*a.length)-1))]??0;};
const mean=(xs)=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:0;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function fitShiftAwareUncertainty(calibrationByHorizon,{coverage=.9,oodQuantile=.95,fallbackMultiplier=1.25}={}){
  if(!(coverage>.5&&coverage<1)||!(oodQuantile>.5&&oodQuantile<1)||!(fallbackMultiplier>=1))throw new TypeError("invalid uncertainty configuration");
  const fitted={};
  for(const h of [1,2,4,8]){
    const rows=calibrationByHorizon[h]??[];
    if(rows.length<20||rows.some(r=>![r.residual,r.proxy,r.oodScore].every(Number.isFinite)))throw new TypeError(`horizon ${h} requires at least 20 finite calibration cases`);
    const scaleFloor=Math.max(1e-6,quantile(rows.map(r=>r.proxy),.1));
    const normalized=rows.map(r=>r.residual/Math.max(scaleFloor,r.proxy));
    fitted[h]={
      residualRadius:quantile(rows.map(r=>r.residual),coverage),
      adaptiveScale:quantile(normalized,coverage),
      oodThreshold:quantile(rows.map(r=>r.oodScore),oodQuantile),
      conservativeRadius:Math.max(...rows.map(r=>r.residual))*fallbackMultiplier,
      calibrationCount:rows.length,
      calibrationProxyMedian:quantile(rows.map(r=>r.proxy),.5),
      scaleFloor
    };
  }
  return {
    schemaVersion:1,
    coverage,
    horizons:fitted,
    radius(strategy,h,{proxy=0,oodScore=0}={}){
      const c=fitted[h];if(!c)throw new RangeError("unsupported horizon");
      if(strategy==="residual")return c.residualRadius;
      if(strategy==="adaptive")return c.adaptiveScale*Math.max(c.scaleFloor,proxy);
      if(strategy==="conservative")return oodScore>c.oodThreshold?c.conservativeRadius:c.residualRadius;
      throw new RangeError("unknown uncertainty strategy");
    },
    diagnostics:{oodQuantile,fallbackMultiplier,calibrationOnly:true}
  };
}
export function featureShiftScore(row,bounds){
  const values=[...(row.state??[]),...(row.action??[]),...(row.previousState??[]),...(row.previousAction??[])];
  if(values.length!==bounds.length)return 1;
  return mean(values.map((v,i)=>{
    const b=bounds[i],span=Math.max(1e-6,b.max-b.min);
    return v<b.min? (b.min-v)/span : v>b.max? (v-b.max)/span : 0;
  }));
}
export function featureBounds(rows){
  const first=rows[0];const count=[...(first.state??[]),...(first.action??[]),...(first.previousState??[]),...(first.previousAction??[])].length;
  return Array.from({length:count},(_,i)=>{
    const values=rows.map(r=>[...(r.state??[]),...(r.action??[]),...(r.previousState??[]),...(r.previousAction??[])][i]);
    return {min:Math.min(...values),max:Math.max(...values)};
  });
}
