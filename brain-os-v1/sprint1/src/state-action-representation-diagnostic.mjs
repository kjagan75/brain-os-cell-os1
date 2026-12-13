import { ACTIONS, observeWorld } from "./world.mjs";
import { collectMultiStepValueExperience } from "./multi-step-action-value.mjs";

const mean = xs => xs.reduce((s,v)=>s+v,0)/Math.max(1,xs.length);
const mse = xs => mean(xs.map(x=>x*x));
const mae = xs => mean(xs.map(Math.abs));

function solve(matrix, vector) {
  const n=vector.length, a=matrix.map((row,i)=>[...row,vector[i]]);
  for(let c=0;c<n;c++){
    let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;
    if(Math.abs(a[p][c])<1e-10)throw new Error("singular ridge system");
    [a[c],a[p]]=[a[p],a[c]];
    const d=a[c][c];for(let j=c;j<=n;j++)a[c][j]/=d;
    for(let r=0;r<n;r++)if(r!==c){const f=a[r][c];for(let j=c;j<=n;j++)a[r][j]-=f*a[c][j];}
  }
  return a.map(row=>row[n]);
}

function featureSpec(name,z,action,goal) {
  const dx=z[0]-goal[0],dy=z[1]-goal[1],r2=dx*dx+dy*dy,r=Math.sqrt(r2);
  const latent=[1,z[0],z[1],z[0]*z[0],z[1]*z[1],z[0]*z[1]];
  const relative=[1,dx,dy,dx*dx,dy*dy,dx*dy,r,r2,dx*r,dy*r];
  if(name==="latent-quadratic")return {x:latent,groups:["intercept","latent-linear","latent-quadratic"]};
  if(name==="goal-relative")return {x:relative,groups:["intercept","goal-displacement","goal-curvature","goal-distance"]};
  if(name==="action-conditioned"){
    const x=[...relative,action,...relative.slice(1).map(v=>v*action)];
    return {x,groups:["intercept","goal-displacement","goal-curvature","goal-distance","action-main","action-interactions"]};
  }
  throw new Error("unknown representation");
}

function fitOne(rows,name,goal,ridge=0.1) {
  const first=featureSpec(name,rows[0].z,rows[0].action,goal), p=first.x.length;
  const raw=rows.map(row=>featureSpec(name,row.z,row.action,goal).x);
  const means=Array(p).fill(0),scales=Array(p).fill(1);
  for(let j=1;j<p;j++){means[j]=mean(raw.map(x=>x[j]));const variance=mean(raw.map(x=>(x[j]-means[j])**2));scales[j]=Math.sqrt(variance)||1;}
  const xs=raw.map(x=>x.map((v,j)=>j===0?1:(v-means[j])/scales[j]));
  const xtx=Array.from({length:p},()=>Array(p).fill(0)),xty=Array(p).fill(0);
  for(let i=0;i<rows.length;i++)for(let j=0;j<p;j++){xty[j]+=xs[i][j]*rows[i].value;for(let k=0;k<p;k++)xtx[j][k]+=xs[i][j]*xs[i][k];}
  for(let j=1;j<p;j++)xtx[j][j]+=ridge;
  return {means,scales,beta:solve(xtx,xty),featureCount:p,groups:first.groups,
    predict(row){const f=featureSpec(name,row.z,row.action,goal).x.map((v,j)=>j===0?1:(v-means[j])/scales[j]);return f.reduce((s,v,j)=>s+v*this.beta[j],0);}};
}
function fit(rows,name,goal,ridge=0.1) {
  if(name==="action-conditioned"){
    const joint=fitOne(rows,name,goal,ridge);
    return {name,goal:[...goal],featureCount:joint.featureCount,groups:joint.groups,
      means:joint.means,scales:joint.scales,beta:joint.beta,predict:joint.predict};
  }
  const byAction=new Map(ACTIONS.map(action=>[action,fitOne(rows.filter(row=>row.action===action),name,goal,ridge)]));
  const first=byAction.get(ACTIONS[0]);
  return {name,goal:[...goal],featureCount:first.featureCount,groups:first.groups,byAction,
    means:first.means,scales:first.scales,beta:first.beta,
    predict(row){return byAction.get(row.action).predict(row);}};
}
function evaluate(model,rows) {
  const errors=rows.map(row=>row.value-model.predict(row));
  return {mae:mae(errors),rmse:Math.sqrt(mse(errors)),samples:rows.length,
    perAction:Object.fromEntries(ACTIONS.map(a=>{const e=rows.filter(r=>r.action===a).map(r=>r.value-model.predict(r));return [a,{samples:e.length,mae:mae(e),rmse:Math.sqrt(mse(e))}];}))};
}

function groupAblation(model,rows,trainRows,ridge) {
  // Refit on the same training seeds with one declared feature group removed;
  // evaluate only on the separate diagnostic split. This is explanatory, not selection.
  return model.groups.filter(g=>g!=="intercept").map(group=>{
    const reduced={...model, predict:row=>{
      const x=featureSpec(model.name,row.z,row.action,model.goal).x;
      const normalized=x.map((v,j)=>j===0?1:(v-model.means[j])/model.scales[j]);
      return normalized.reduce((s,v,j)=>s+(model.groups.includes(group)&&groupIndex(model,group,j)?0:v*model.beta[j]),0);
    }};
    const errors=rows.map(row=>row.value-reduced.predict(row));
    return {group,maeWithoutGroup:mae(errors),maeIncrease:mae(errors)-evaluate(model,rows).mae};
  });
}
function groupIndex(model,group,j){
  const name=model.name;
  if(group==="latent-linear")return j===1||j===2;
  if(group==="latent-quadratic")return j>=3;
  if(group==="goal-displacement")return j===1||j===2;
  if(group==="goal-curvature")return j>=3&&j<=5;
  if(group==="goal-distance")return j>=6&&j<=9;
  if(group==="action-main")return j===10;
  if(group==="action-interactions")return j>=11;
  return false;
}

function unique(xs){return [...new Set(xs)];}
function assertDisjoint(partitions){
  const flat=partitions.flat(),set=new Set(flat);
  if(flat.length!==set.size)throw new Error("representation diagnostic seed partitions overlap");
}

export function runStateActionRepresentationDiagnostic(agent,{
  trainSeeds=Array.from({length:32},(_,i)=>16000+i),
  selectionSeeds=Array.from({length:16},(_,i)=>16100+i),
  untouchedSeeds=Array.from({length:24},(_,i)=>16200+i),
  steps=80,horizon=6,gamma=0.85,ridge=0.1,goalState=[0,0]
}={}) {
  assertDisjoint([trainSeeds,selectionSeeds,untouchedSeeds]);
  const goal=agent.encode(observeWorld(goalState));
  const train=collectMultiStepValueExperience(agent,{seeds:trainSeeds,steps,horizon,gamma,goalState});
  const selection=collectMultiStepValueExperience(agent,{seeds:selectionSeeds,steps,horizon,gamma,goalState});
  const untouched=collectMultiStepValueExperience(agent,{seeds:untouchedSeeds,steps,horizon,gamma,goalState});
  const names=["latent-quadratic","goal-relative","action-conditioned"];
  const fitted=names.map(name=>fit(train,name,goal,ridge));
  const selectionScores=fitted.map(model=>({name:model.name,featureCount:model.featureCount,quality:evaluate(model,selection)}))
    .sort((a,b)=>a.quality.mae-b.quality.mae);
  const selectedName=selectionScores[0].name;
  const frozen=fit(train,selectedName,goal,ridge);
  const untouchedScores=fitted.map(model=>({name:model.name,featureCount:model.featureCount,quality:evaluate(model,untouched)}));
  const selectedUntouched=evaluate(frozen,untouched);
  const selectedAblation=groupAblation(frozen,untouched,train,ridge);
  return {
    experiment:"SPRINT-1.1.5-B state/action representation diagnostic",
    protocol:{trainSeeds,selectionSeeds,untouchedSeeds,seedSplitsDisjoint:true,stepsPerSeed:steps,horizon,gamma,ridge,
      target:"six-step discounted cumulative goal-distance reduction under uniform random continuation",
      selection:"lowest representation MAE on selection seeds; model refit on training seeds only",
      untouched:"opened once after representation selection; no estimator, planner or gate changes",
      observationOnly:true,hiddenSimulatorStateUsed:false,plannerChanged:false,estimatorChanged:false},
    sampleCounts:{training:train.length,selection:selection.length,untouched:untouched.length,
      trainingSeeds:unique(train.map(r=>r.seed)).length,selectionSeeds:unique(selection.map(r=>r.seed)).length,
      untouchedSeeds:unique(untouched.map(r=>r.seed)).length},
    selection:selectionScores,selectedRepresentation:selectedName,
    untouched:untouchedScores,
    selectedUntouched,
    featureAblationOnUntouched:selectedAblation,
    limits:["Synthetic finite-horizon prediction only; not a planner improvement or AGI result.",
      "Ablation is predictive association, not causal attribution.",
      "The goal-relative and latent bases may be algebraically similar; report empirical differences without assuming novelty."]
  };
}
