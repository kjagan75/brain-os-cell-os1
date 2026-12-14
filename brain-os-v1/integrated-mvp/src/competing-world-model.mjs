import {CompositionalHypothesisGenerator} from "./hypothesis-generator.mjs";
const rmse=(a,b)=>Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0)/a.length);
const quantile=(xs,q)=>{if(!xs.length)return 0;const a=[...xs].sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.ceil(q*a.length)-1)];};
const split=(rows,ratio)=>{const n=Math.max(12,Math.floor(rows.length*ratio));return [rows.slice(0,n),rows.slice(n)];};
function score(model,rows){if(!rows.length)return Infinity;let e=0;for(const r of rows)e+=rmse(model.predict(r.state,r.action),r.nextState)**2;return Math.sqrt(e/rows.length);}
export class CompetingWorldModel {
 constructor({validationFraction=.25,calibrationQuantile=.9,ensembleSize=4}={}) {
  if(!(validationFraction>0&&validationFraction<.5)||!(calibrationQuantile>.5&&calibrationQuantile<1)||!Number.isInteger(ensembleSize)||ensembleSize<1)throw new TypeError("invalid portfolio configuration");
  this.validationFraction=validationFraction;this.calibrationQuantile=calibrationQuantile;this.ensembleSize=ensembleSize;
 }
 fit(experiences) {
  if(!Array.isArray(experiences)||experiences.length<48)throw new TypeError("at least 48 experiences required");
  const [train,rest]=split(experiences,1-this.validationFraction);const [validation,calibration]=split(rest,.5);
  const configs=[
   {name:"linear",includeSquares:false,includeInteractions:false,maxTerms:8},
   {name:"squares",includeSquares:true,includeInteractions:false,maxTerms:8},
   {name:"interactions",includeSquares:false,includeInteractions:true,maxTerms:8},
   {name:"compositional",includeSquares:true,includeInteractions:true,maxTerms:8},
   {name:"compact-compositional",includeSquares:true,includeInteractions:true,maxTerms:3}
  ];
  const candidates=configs.map(c=>{const model=new CompositionalHypothesisGenerator(c).propose(train);return {...c,model,validationRmse:score(model,validation)};})
   .sort((a,b)=>a.validationRmse-b.validationRmse||a.name.localeCompare(b.name));
  const retained=candidates.slice(0,this.ensembleSize);
  const residuals=retained.map(c=>calibration.map(r=>rmse(c.model.predict(r.state,r.action),r.nextState)));
  const radius=quantile(residuals.flat(),this.calibrationQuantile);
  const metadata=retained.map(c=>({name:c.name,validationRmse:c.validationRmse,calibrationRadius:quantile(residuals[retained.indexOf(c)],this.calibrationQuantile)}));
  const predictCandidate=(name,state,action)=>{const c=retained.find(x=>x.name===name);if(!c)throw new RangeError("candidate not retained: "+name);return c.model.predict(state,action);};
  const predict=(state,action)=>{
   const predictions=retained.map(c=>c.model.predict(state,action));
   const mean=predictions[0].map((_,j)=>predictions.reduce((s,p)=>s+p[j],0)/predictions.length);
   const disagreement=mean.map((m,j)=>Math.sqrt(predictions.reduce((s,p)=>s+(p[j]-m)**2,0)/predictions.length));
   return {mean,disagreement,lower:mean.map((m,j)=>m-radius-disagreement[j]),upper:mean.map((m,j)=>m+radius+disagreement[j]),support:Math.max(...disagreement)<=Math.max(radius,1e-8)?"in-support":"uncertain"};
  };
  return {schemaVersion:1,candidates:metadata,bestCandidate:metadata[0].name,validationCount:validation.length,calibrationCount:calibration.length,calibrationQuantile:this.calibrationQuantile,pooledCalibrationRadius:radius,predict,predictCandidate,
   rollout(initialState,actions){let state=[...initialState];const steps=[];for(const action of actions){const p=predict(state,action);state=p.mean;steps.push({state:[...state],uncertainty:p.disagreement.reduce((s,x)=>s+x,0)/p.disagreement.length,lower:p.lower,upper:p.upper,support:p.support});}return steps;}
  };
 }
}
