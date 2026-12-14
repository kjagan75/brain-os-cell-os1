// C.7.2.3: ridge-regularised candidates selected by stable multi-horizon rollout.
const HORIZONS=[1,2,4,8];
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const rmse=a=>Math.sqrt(mean(a.map(x=>x*x)));
const finite=a=>a.every(Number.isFinite);
function solve(A,b){
 const n=b.length,m=A.map((r,i)=>[...r,b[i]]);
 for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(m[r][c])>Math.abs(m[p][c]))p=r;
  if(Math.abs(m[p][c])<1e-12)return null;[m[c],m[p]]=[m[p],m[c]];
  const z=m[c][c];for(let j=c;j<=n;j++)m[c][j]/=z;
  for(let r=0;r<n;r++)if(r!==c){const f=m[r][c];for(let j=c;j<=n;j++)m[r][j]-=f*m[c][j];}
 }return m.map(r=>r[n]);
}
function eigenvaluesSymmetric(input){
 const a=input.map(r=>[...r]),n=a.length;
 for(let sweep=0;sweep<Math.min(80,n*n*8);sweep++){
  let p=0,q=1,max=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(a[i][j])>max){max=Math.abs(a[i][j]);p=i;q=j;}
  if(max<1e-10)break;
  const phi=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(phi),s=Math.sin(phi);
  const app=c*c*a[p][p]-2*s*c*a[p][q]+s*s*a[q][q],aqq=s*s*a[p][p]+2*s*c*a[p][q]+c*c*a[q][q];
  for(let k=0;k<n;k++)if(k!==p&&k!==q){const x=a[k][p],y=a[k][q];a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;}
  a[p][p]=app;a[q][q]=aqq;a[p][q]=a[q][p]=0;
 }
 return a.map((r,i)=>r[i]);
}
const rawVars=(r,temporal)=>[...r.state,...r.action,...(temporal?(r.previousState??[]):[]),...(temporal?(r.previousAction??[]):[])];
function rawFeatures(r,kind,thresholds){
 const x=rawVars(r,kind.startsWith("temporal")),f=[1,...x];
 if(kind.endsWith("poly"))f.push(...x.map(v=>v*v),...x.flatMap((v,i)=>x.slice(i+1).map(w=>v*w)));
 if(kind.endsWith("piecewise"))for(const t of thresholds)f.push(Math.max(0,r.state[0]-t),Math.max(0,t-r.state[0]));
 return f;
}
function fitCandidate(rows,kind,lambda,thresholds){
 const raw=rows.map(r=>rawFeatures(r,kind,thresholds)),p=raw[0].length;
 const mu=Array(p).fill(0),sd=Array(p).fill(1);
 for(let j=1;j<p;j++){mu[j]=mean(raw.map(x=>x[j]));sd[j]=Math.sqrt(mean(raw.map(x=>(x[j]-mu[j])**2)));if(sd[j]<1e-8)sd[j]=1;}
 const X=raw.map(x=>x.map((v,j)=>j===0?1:(v-mu[j])/sd[j]));
 const gram=Array.from({length:p},()=>Array(p).fill(0)),targets=rows[0].nextState.length,coeff=[];
 for(let i=0;i<p;i++)for(let j=0;j<p;j++)gram[i][j]=mean(X.map(x=>x[i]*x[j]));
 const eigen=eigenvaluesSymmetric(gram.map(r=>[...r]));const positive=eigen.filter(x=>x>1e-12);
 const condition=positive.length?Math.max(...positive)/Math.min(...positive):Infinity;
 for(let o=0;o<targets;o++){const A=gram.map((r,i)=>r.map((v,j)=>v+(i===j&&i>0?lambda:0)));const b=Array.from({length:p},(_,i)=>mean(X.map((x,k)=>x[i]*rows[k].nextState[o])));const c=solve(A,b);if(!c||!finite(c))return null;coeff.push(c);}
 const predict=r=>{const x=rawFeatures(r,kind,thresholds).map((v,j)=>j===0?1:(v-mu[j])/sd[j]);return coeff.map(c=>x.reduce((s,v,i)=>s+v*c[i],0));};
 return {kind,lambda,condition,coefficients:coeff,means:mu,scales:sd,predict};
}
function rollout(model,start,actions,limit){
 let state=[...start.state],previousState=[...(start.previousState??[])],previousAction=[...(start.previousAction??[])],states=[],maxAbs=0,lastRow=start;
 for(const action of actions){const row={state,action,previousState,previousAction};lastRow=row;const next=model.predict(row);if(!finite(next))return {stable:false,reason:"non-finite prediction",states,maxAbs:Infinity};
  maxAbs=Math.max(maxAbs,...next.map(Math.abs));if(maxAbs>limit)return {stable:false,reason:"state magnitude exceeded training envelope",states,maxAbs};
  states.push(next);previousState=state;previousAction=action;state=next;
 }
 return {stable:true,states,maxAbs,lastRow};
}
function sequenceStarts(rows,h){const out=[];for(let i=0;i<=rows.length-h-1;i+=Math.max(1,Math.floor(h/2)))out.push({index:i,start:rows[i],actions:rows.slice(i,i+h).map(r=>r.action),truth:rows[i+h-1].nextState});return out;}
function assess(model,validation,limit,{thresholds=[],stateRange=1,actionScale=1}={}){
 const byH={},rollouts=[],nearBand=Math.max(.05,stateRange*.05),delayedBand=Math.max(.01,stateRange*.02),actionBand=Math.max(.01,actionScale*.05);
 for(const h of HORIZONS){const groups={};
  for(const item of validation){
   const rows=Array.isArray(item)?item:item.rows,regime=Array.isArray(item)?"combined":item.regime;
   groups[regime]??={errors:[],trajectoryRmse:[],trajectoryFeatures:{nearThreshold:[],farThreshold:[],delayedStateActive:[],previousActionActive:[]},unstable:0,total:0,minMargin:Infinity,marginSum:0,stableCount:0};
   const g=groups[regime],samples=sequenceStarts(rows,h),trajectoryErrors=[],featureErrors={nearThreshold:[],farThreshold:[],delayedStateActive:[],previousActionActive:[]};
   g.total+=samples.length;
   for(const sample of samples){
    const r=rollout(model,sample.start,sample.actions,limit);if(!r.stable){g.unstable++;continue;}
    const errors=r.states[h-1].map((v,i)=>v-sample.truth[i]);g.errors.push(...errors);trajectoryErrors.push(...errors);
    const nearest=thresholds.length?Math.min(...thresholds.map(t=>Math.abs(sample.start.state[0]-t))):Infinity;
    if(thresholds.length)featureErrors[nearest<=nearBand?"nearThreshold":"farThreshold"].push(...errors);
    if(sample.start.previousState?.length&&Math.abs(sample.start.state[0]-sample.start.previousState[0])>=delayedBand)featureErrors.delayedStateActive.push(...errors);
    if(sample.start.previousAction?.some(v=>Math.abs(v)>=actionBand))featureErrors.previousActionActive.push(...errors);
    const margin=1-r.maxAbs/limit;g.minMargin=Math.min(g.minMargin,margin);g.marginSum+=margin;g.stableCount++;
   }
   if(trajectoryErrors.length)g.trajectoryRmse.push(rmse(trajectoryErrors));
   for(const [feature,errors] of Object.entries(featureErrors))g.trajectoryFeatures[feature].push(errors.length?rmse(errors):null);
  }
  const byRegime=Object.fromEntries(Object.entries(groups).map(([name,g])=>[name,{rmse:g.errors.length?rmse(g.errors):Infinity,trajectoryRmse:g.trajectoryRmse,trajectoryCount:g.trajectoryRmse.length,trajectoryFeatures:g.trajectoryFeatures,featureTrajectoryCounts:Object.fromEntries(Object.entries(g.trajectoryFeatures).map(([k,v])=>[k,v.length])),unstableRollouts:g.unstable,totalRollouts:g.total,stableFraction:g.total?1-g.unstable/g.total:0,minStabilityMargin:g.stableCount?g.minMargin:0,meanStabilityMargin:g.stableCount?g.marginSum/g.stableCount:0}]));
  const score=Math.max(...Object.values(byRegime).map(x=>x.rmse)),unstable=Object.values(byRegime).reduce((sum,x)=>sum+x.unstableRollouts,0),total=Object.values(byRegime).reduce((sum,x)=>sum+x.totalRollouts,0);
  byH[h]={rmse:score,byRegime,unstableRollouts:unstable,totalRollouts:total,stableFraction:total?1-unstable/total:0,minStabilityMargin:Math.min(...Object.values(byRegime).map(x=>x.minStabilityMargin)),meanStabilityMargin:mean(Object.values(byRegime).map(x=>x.meanStabilityMargin))};rollouts.push({h,score,unstable});
 }
 const stable=rollouts.every(x=>x.unstable===0&&Number.isFinite(x.score)),weightedScore=.4*byH[1].rmse+.25*byH[2].rmse+.2*byH[4].rmse+.15*byH[8].rmse,minStabilityMargin=Math.min(...HORIZONS.map(h=>byH[h].minStabilityMargin));
 return {stable,byH,multiHorizonScore:stable?weightedScore:Infinity,minStabilityMargin};
}
function pairedRegimeEvidence(candidate,baseline,h,regime,feature="trajectoryRmse"){
 const a=feature==="trajectoryRmse"?baseline.stability.byH[h].byRegime[regime]?.trajectoryRmse:baseline.stability.byH[h].byRegime[regime]?.trajectoryFeatures?.[feature];
 const b=feature==="trajectoryRmse"?candidate.stability.byH[h].byRegime[regime]?.trajectoryRmse:candidate.stability.byH[h].byRegime[regime]?.trajectoryFeatures?.[feature];
 const pairs=Array.from({length:Math.min(a?.length??0,b?.length??0)},(_,i)=>[a[i],b[i]]).filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)),n=pairs.length;
 if(n<8)return {meanImprovement:0,lowerBound:-Infinity,trajectoryPairs:n,confident:false,sufficient:false};
 const deltas=pairs.map(([x,y])=>(x-y)/Math.max(1e-9,x));
 const improvement=mean(deltas),se=Math.sqrt(mean(deltas.map(x=>(x-improvement)**2))/n),lowerBound=improvement-1.96*se;
 return {meanImprovement:improvement,lowerBound,trajectoryPairs:n,confident:improvement>=.05&&lowerBound>0,sufficient:true};
}
function pairwiseRegimeGuard(candidate,baseline,h){
 const inDomain=pairedRegimeEvidence(candidate,baseline,h,"inDomain"),shifted=pairedRegimeEvidence(candidate,baseline,h,"shifted");
 const strata=["nearThreshold","delayedStateActive","previousActionActive"],featureEvidence={};
 let featuresSafe=true;
 for(const feature of strata){
  const baseCount=baseline.stability.byH[h].byRegime.inDomain.featureTrajectoryCounts?.[feature]??0,candidateCount=candidate.stability.byH[h].byRegime.inDomain.featureTrajectoryCounts?.[feature]??0;
  if(Math.max(baseCount,candidateCount)>0){
   const evidence=pairedRegimeEvidence(candidate,baseline,h,"inDomain",feature);featureEvidence[feature]=evidence;
   if(!evidence.sufficient||evidence.lowerBound<-.02)featuresSafe=false;
  }else featureEvidence[feature]={trajectoryPairs:Math.min(baseCount,candidateCount),sufficient:false,required:false};
 }
 const accepted=inDomain.sufficient&&shifted.sufficient&&shifted.confident&&inDomain.lowerBound>=-.02&&featuresSafe;
 return {accepted,inDomain,shifted,featureEvidence,rule:"switch only if shifted-regime paired improvement >=5% with positive 95% lower bound, in-domain non-inferiority lower bound >= -2%, and available threshold/delayed-state/previous-action strata show no >2% degradation; minimum 8 independent validation trajectories per comparison"};
}
function pairedSwitchConfidence(candidate,baseline,h){
 const regimes=Object.keys(baseline.stability.byH[h].byRegime).filter(k=>candidate.stability.byH[h].byRegime[k]);
 const deltas=regimes.flatMap(regime=>{const a=baseline.stability.byH[h].byRegime[regime].trajectoryRmse,b=candidate.stability.byH[h].byRegime[regime].trajectoryRmse,n=Math.min(a.length,b.length);return Array.from({length:n},(_,i)=>(a[i]-b[i])/Math.max(1e-9,a[i]));});
 if(deltas.length<8)return {meanImprovement:0,lowerBound:-Infinity,trajectoryPairs:deltas.length,confident:false,sufficient:false};
 const improvement=mean(deltas),se=Math.sqrt(mean(deltas.map(x=>(x-improvement)**2))/deltas.length),lowerBound=improvement-1.96*se;
 return {meanImprovement:improvement,lowerBound,trajectoryPairs:deltas.length,confident:improvement>=.02&&lowerBound>0,sufficient:true};
}
export class StabilityConstrainedWorldModel{
 constructor({lambdas=[.01,.1,1],maxStateMultiplier=4,maxConditionNumber=1e10,selectionPolicy="legacy"}={}){if(!lambdas.length||lambdas.some(x=>!(x>0))||!(maxStateMultiplier>1)||!(maxConditionNumber>1)||!["legacy","all-candidate-robust","confidence-aware","regime-pairwise"].includes(selectionPolicy))throw new TypeError("invalid stability configuration");this.lambdas=lambdas;this.maxStateMultiplier=maxStateMultiplier;this.maxConditionNumber=maxConditionNumber;this.selectionPolicy=selectionPolicy;}
 fit({train,validation,calibration}){
  if(!Array.isArray(train)||train.length<24||!Array.isArray(validation)||validation.reduce((n,x)=>n+(Array.isArray(x)?x.length:Array.isArray(x.rows)?x.rows.length:0),0)<24||!Array.isArray(calibration)||calibration.reduce((n,x)=>n+(Array.isArray(x)?x.length:Array.isArray(x?.rows)?x.rows.length:0),0)<24)throw new TypeError("train, validation and calibration each require at least 24 rows in total");
  const sorted=[...train].sort((a,b)=>a.state[0]-b.state[0]),thresholds=[.25,.5,.75].map(q=>sorted[Math.floor(q*(sorted.length-1))].state[0]);
  const kinds=["current-linear","current-poly","current-piecewise","temporal-linear","temporal-poly","temporal-piecewise"];
  const stateScale=Math.max(1e-6,...train.flatMap(r=>[...r.state,...r.nextState].map(Math.abs))),limit=stateScale*this.maxStateMultiplier;
  const trainingBounds=Array.from({length:rawVars(train[0],true).length},(_,i)=>{const v=train.map(r=>rawVars(r,true)[i]);return {min:Math.min(...v),max:Math.max(...v)};});
  const candidates=[];
  for(const kind of kinds)for(const lambda of this.lambdas){const model=fitCandidate(train,kind,lambda,thresholds);if(!model)continue;
   const stability=assess(model,validation,limit,{thresholds,stateRange:Math.max(...train.map(r=>r.state[0]))-Math.min(...train.map(r=>r.state[0])),actionScale:Math.max(1e-6,...train.flatMap(r=>r.action.map(Math.abs)))});const conditioning=model.condition;
   candidates.push({model,kind,lambda,conditioning,stability,eligible:stability.stable&&conditioning<=this.maxConditionNumber});
  }
  const eligible=candidates.filter(c=>c.eligible).sort((a,b)=>a.stability.multiHorizonScore-b.stability.multiHorizonScore||b.lambda-a.lambda||a.kind.localeCompare(b.kind));
  if(!eligible.length)throw new Error("no candidate passed conditioning and multi-horizon rollout stability gates");
  const eligibleSorted=[...eligible].sort((a,b)=>a.stability.multiHorizonScore-b.stability.multiHorizonScore);
  const ensembleMembers=eligibleSorted.slice(0,Math.min(3,eligibleSorted.length)),ensembleModel={predict:r=>r.state.map((_,j)=>mean(ensembleMembers.map(c=>c.model.predict(r)[j])))};
  const ensembleValidation=assess(ensembleModel,validation,limit,{thresholds,stateRange:Math.max(...train.map(r=>r.state[0]))-Math.min(...train.map(r=>r.state[0])),actionScale:Math.max(1e-6,...train.flatMap(r=>r.action.map(Math.abs)))});
  const ensembleCandidate={kind:"ensemble",lambda:null,conditioning:Math.max(...ensembleMembers.map(c=>c.conditioning)),stability:ensembleValidation,model:ensembleModel};
  const selectionPool=ensembleValidation.stable?[...eligible,ensembleCandidate]:eligible;
  const horizonBest=Object.fromEntries(HORIZONS.map(h=>[h,Math.min(...selectionPool.map(c=>c.stability.byH[h].rmse))]));
  const scoredPool=selectionPool.map(c=>{const regrets=HORIZONS.map(h=>Math.max(0,(c.stability.byH[h].rmse-horizonBest[h])/Math.max(1e-9,horizonBest[h]))),worstHorizonRegret=Math.max(...regrets),margin=c.stability.minStabilityMargin,marginDeficit=Math.max(0,.2-margin)/.2,robustScore=c.stability.multiHorizonScore*(1+.25*worstHorizonRegret+.15*marginDeficit);return {...c,selectionDiagnostics:{weightedRmse:c.stability.multiHorizonScore,worstHorizonRegret,minStabilityMargin:margin,marginDeficit,robustScore,horizonRegret:Object.fromEntries(HORIZONS.map((h,i)=>[h,regrets[i]]))}};});
  const overallSelected=[...scoredPool].sort((a,b)=>a.selectionDiagnostics.robustScore-b.selectionDiagnostics.robustScore||a.conditioning-b.conditioning)[0];
  // Fit a horizon-specialised selector: a predictor used for h8 should not be
  // forced to inherit the h1 winner when the validation evidence disagrees.
  const bestCurrentBaseline=eligibleSorted.find(c=>c.kind.startsWith("current")),bestTemporalBaseline=eligibleSorted.find(c=>c.kind.startsWith("temporal"));
  const legacyPool=[bestCurrentBaseline,bestTemporalBaseline,...(ensembleValidation.stable?[ensembleCandidate]:[])].filter(Boolean);
  const horizonSelectionPool=["confidence-aware","regime-pairwise"].includes(this.selectionPolicy)?[...eligible,...(ensembleValidation.stable?[ensembleCandidate]:[])]:this.selectionPolicy==="all-candidate-robust"?[...eligible,...(ensembleValidation.stable?[ensembleCandidate]:[])]:legacyPool;
  const horizonSelections=Object.fromEntries(HORIZONS.map(h=>{
   const rank=c=>{const rmseScore=c.stability.byH[h].rmse,margin=c.stability.byH[h].minStabilityMargin,marginDeficit=Math.max(0,.2-margin)/.2,conditionPenalty=this.selectionPolicy==="all-candidate-robust" ? .002*Math.log10(Math.max(1,c.conditioning)):0;return rmseScore*(1+(this.selectionPolicy==="all-candidate-robust" ? .25*marginDeficit:0))+conditionPenalty;};
   let best=[...horizonSelectionPool].sort((a,b)=>rank(a)-rank(b)||b.stability.byH[h].minStabilityMargin-a.stability.byH[h].minStabilityMargin||a.conditioning-b.conditioning)[0];
   let confidenceDiagnostics=null;
   if(["confidence-aware","regime-pairwise"].includes(this.selectionPolicy)){
    const legacyBest=[...legacyPool].sort((a,b)=>a.stability.byH[h].rmse-b.stability.byH[h].rmse||b.stability.byH[h].minStabilityMargin-a.stability.byH[h].minStabilityMargin)[0];
    const alternatives=horizonSelectionPool.filter(c=>c!==legacyBest).map(c=>({candidate:c,features:{usesDelayedState:c.kind.startsWith("temporal"),usesPreviousAction:c.kind.startsWith("temporal"),usesPiecewiseThreshold:c.kind.endsWith("piecewise")},confidence:this.selectionPolicy==="regime-pairwise"?pairwiseRegimeGuard(c,legacyBest,h):pairedSwitchConfidence(c,legacyBest,h)})).sort((a,b)=>(b.confidence.accepted?1:0)-(a.confidence.accepted?1:0)||(b.confidence.shifted?.lowerBound??b.confidence.lowerBound)-(a.confidence.shifted?.lowerBound??a.confidence.lowerBound));
    const accepted=alternatives.find(x=>this.selectionPolicy==="regime-pairwise"?x.confidence.accepted:x.confidence.confident);
    best=accepted?.candidate??legacyBest;
    confidenceDiagnostics={legacyChoice:{kind:legacyBest.kind,lambda:legacyBest.lambda},switchAccepted:!!accepted,switchEvidence:accepted?.confidence??null,topAlternative:alternatives[0]?{kind:alternatives[0].candidate.kind,lambda:alternatives[0].candidate.lambda,...alternatives[0].features,...alternatives[0].confidence}:null,rule:this.selectionPolicy==="regime-pairwise"?"pairwise per-regime guard with minimum 8 independent trajectories and feature-stratum non-inferiority":"switch only when paired trajectory-level relative improvement >=2% and one-sided 95% paired lower bound >0"};
   }
   const ensembleRegret=ensembleValidation.stable?Math.max(0,(ensembleCandidate.stability.byH[h].rmse-best.stability.byH[h].rmse)/Math.max(1e-9,best.stability.byH[h].rmse)):1e6;
   const ensembleMarginAdvantage=ensembleCandidate.stability.byH[h].minStabilityMargin-best.stability.byH[h].minStabilityMargin;
   const useSaferEnsemble=this.selectionPolicy!=="regime-pairwise"&&ensembleValidation.stable&&best.kind!=="ensemble"&&ensembleMarginAdvantage>=.03&&ensembleRegret<=.05;
   const chosen=useSaferEnsemble?ensembleCandidate:best;
   const diagnostics={horizon:h,confidenceAware:confidenceDiagnostics,validationRmse:chosen.stability.byH[h].rmse,bestValidationRmse:best.stability.byH[h].rmse,horizonRegret:Math.max(0,(chosen.stability.byH[h].rmse-best.stability.byH[h].rmse)/Math.max(1e-9,best.stability.byH[h].rmse)),minStabilityMargin:chosen.stability.byH[h].minStabilityMargin,ensembleMarginAdvantage,ensembleRegret,saferEnsembleSelected:useSaferEnsemble};
   return [h,{...chosen,selectionDiagnostics:diagnostics}];
  }));
  const selected=horizonSelections[1],calibrationMetrics={},shiftedCalibrationMetrics={};
  for(const h of HORIZONS){const horizonModel=horizonSelections[h].model,residuals=[],risks=[],shiftedResiduals=[],shiftedRisks=[];
   for(const item of calibration){const rows=Array.isArray(item)?item:item.rows,regime=Array.isArray(item)?"default":item.regime;for(const sample of sequenceStarts(rows,h)){const result=rollout(horizonModel,sample.start,sample.actions,limit);if(!result.stable)continue;const pred=result.states[h-1],res=Math.sqrt(mean(pred.map((v,i)=>(v-sample.truth[i])**2))),innovation=sample.index>0?rmse(horizonModel.predict(rows[sample.index-1]).map((v,j)=>v-rows[sample.index].state[j])):0,risk=this.risk(horizonModel,sample.start,result,limit,trainingBounds,innovation);residuals.push(res);risks.push(risk);if(regime==="shifted"){shiftedResiduals.push(res);shiftedRisks.push(risk);}}}
   calibrationMetrics[h]={residuals,risks};shiftedCalibrationMetrics[h]={residuals:shiftedResiduals,risks:shiftedRisks};
  }
  const calibrator=fitRiskCalibration(calibrationMetrics),shiftedCalibrator=HORIZONS.every(h=>shiftedCalibrationMetrics[h].residuals.length>=20)?fitRiskCalibration(shiftedCalibrationMetrics,{coverage:.87}):null;
  const freezeCandidate=c=>({kind:c.kind,lambda:c.lambda,conditionNumber:c.conditioning,thresholds,means:c.model.means,scales:c.model.scales,coefficients:c.model.coefficients,validation:c.stability});
  const frozen={schemaVersion:1,selectionPolicy:this.selectionPolicy,limit,trainingBounds,candidates:eligibleSorted.map(freezeCandidate),selectedKind:selected.kind,selectedLambda:selected.lambda,selectedByHorizon:Object.fromEntries(HORIZONS.map(h=>[h,{kind:horizonSelections[h].kind,lambda:horizonSelections[h].lambda,selectionDiagnostics:horizonSelections[h].selectionDiagnostics}])),selectionDiagnostics:selected.selectionDiagnostics,overallSelectionDiagnostics:overallSelected.selectionDiagnostics,ensembleValidation,riskCalibration:{schemaVersion:calibrator.schemaVersion,coverage:calibrator.coverage,bins:calibrator.bins,minBinCount:calibrator.minBinCount,maxRadiusMultiplier:calibrator.maxRadiusMultiplier,horizons:calibrator.horizons},shiftedRiskCalibration:shiftedCalibrator?{schemaVersion:shiftedCalibrator.schemaVersion,coverage:shiftedCalibrator.coverage,bins:shiftedCalibrator.bins,minBinCount:shiftedCalibrator.minBinCount,maxRadiusMultiplier:shiftedCalibrator.maxRadiusMultiplier,horizons:shiftedCalibrator.horizons}:null};
  return restoreStabilityConstrainedWorldModel(frozen);
 }
 risk(model,start,result,limit,bounds,innovation=0){
  const final=result.states.at(-1)??start.state,initial=Math.max(1e-6,...start.state.map(Math.abs));
  const growth=Math.max(...final.map(Math.abs))/initial;
  const magnitude=Math.max(...final.map(Math.abs))/limit;
  const row=result.lastRow??start,values=rawVars(row,true),actionStart=start.state.length,previousActionStart=start.state.length*2+start.action.length;
  const indexes=[...Array.from({length:start.action.length},(_,i)=>actionStart+i),...Array.from({length:start.previousAction?.length??0},(_,i)=>previousActionStart+i)];
  const novelty=indexes.length?mean(indexes.map(i=>{const v=values[i],b=bounds[i],span=Math.max(1e-6,b.max-b.min);return v<b.min?(b.min-v)/span:v>b.max?(v-b.max)/span:0;})):0;
  return novelty+innovation+Math.log1p(Math.max(0,growth-1))+Math.max(0,magnitude-0.5);
 }
}
function quantile(xs,q){const a=[...xs].sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.max(0,Math.ceil(q*a.length)-1))]??0;}
function conformalQuantile(xs,q){const a=[...xs].sort((x,y)=>x-y),rank=Math.ceil((a.length+1)*q)-1;return a[Math.min(a.length-1,Math.max(0,rank))]??0;}
function fitRiskCalibration(byH,{coverage=.92,bins=4,minBinCount=20,maxRadiusMultiplier=3}={}){
 const fitted={};for(const h of HORIZONS){const d=byH[h],pairs=d.residuals.map((residual,i)=>({residual,risk:d.risks[i]})).filter(x=>Number.isFinite(x.residual)&&Number.isFinite(x.risk));
  if(pairs.length<20)throw new Error("insufficient independent calibration episodes");
  const edges=Array.from({length:bins-1},(_,i)=>quantile(pairs.map(x=>x.risk),(i+1)/bins)),global=conformalQuantile(pairs.map(x=>x.residual),coverage),cap=Math.max(global,global*maxRadiusMultiplier);
  const groups=Array.from({length:bins},()=>[]);for(const p of pairs){let b=0;while(b<edges.length&&p.risk>edges[b])b++;groups[b].push(p.residual);}
  const radii=groups.map(g=>g.length>=minBinCount?conformalQuantile(g,coverage):global);
  for(let i=1;i<radii.length;i++)radii[i]=Math.max(radii[i],radii[i-1]);
  fitted[h]={edges,radii:radii.map(x=>Math.min(cap,x)),globalRadius:global,maxRadius:cap,calibrationCount:pairs.length,binCounts:groups.map(g=>g.length)};
 }
 return {schemaVersion:1,coverage,bins,minBinCount,maxRadiusMultiplier,horizons:fitted,radius(h,risk){const c=fitted[h];if(!c)throw new RangeError("unsupported horizon");let b=0;while(b<c.edges.length&&risk>c.edges[b])b++;return c.radii[b];}};
}

export function restoreStabilityConstrainedWorldModel(frozen){
 if(frozen?.schemaVersion!==1||!Array.isArray(frozen.candidates)||!frozen.candidates.length)throw new TypeError("invalid frozen stability model");
 const build=c=>{const predict=r=>{const x=rawFeatures(r,c.kind,c.thresholds).map((v,j)=>j===0?1:(v-c.means[j])/c.scales[j]);return c.coefficients.map(co=>x.reduce((s,v,i)=>s+v*co[i],0));};return {...c,predict};};
 const candidates=frozen.candidates.map(build),ensembleMembers=candidates.slice(0,Math.min(3,candidates.length));
 const predictEnsemble=r=>{const ps=ensembleMembers.map(c=>c.predict(r));return ps[0].map((_,j)=>mean(ps.map(p=>p[j])));};
 const current=candidates.filter(c=>c.kind.startsWith("current")).sort((a,b)=>a.validation.multiHorizonScore-b.validation.multiHorizonScore)[0]??candidates[0];
 const temporal=candidates.filter(c=>c.kind.startsWith("temporal")).sort((a,b)=>a.validation.multiHorizonScore-b.validation.multiHorizonScore)[0]??candidates[0];
 const resolveSelected=spec=>spec?.kind==="ensemble"?{kind:"ensemble",lambda:null,conditionNumber:Math.max(...ensembleMembers.map(c=>c.conditionNumber)),validation:frozen.ensembleValidation,predict:predictEnsemble}:(candidates.find(c=>c.kind===spec?.kind&&c.lambda===spec?.lambda)??candidates[0]);
 const selectedByHorizon=Object.fromEntries(HORIZONS.map(h=>[h,resolveSelected(frozen.selectedByHorizon?.[h]??{kind:frozen.selectedKind,lambda:frozen.selectedLambda})]));
 const selected=selectedByHorizon[1];
 const predict=(r)=>selected.predict(r),predictForHorizon=(h,r)=>{if(!selectedByHorizon[h])throw new RangeError("unsupported horizon");return selectedByHorizon[h].predict(r);};
 const doRollout=(candidate,start,actions)=>rollout(candidate,start,actions,frozen.limit);
 const risk=(start,result,innovation=0)=>{const row=result.lastRow??start,values=rawVars(row,true),actionStart=start.state.length,previousActionStart=start.state.length*2+start.action.length,indexes=[...Array.from({length:start.action.length},(_,i)=>actionStart+i),...Array.from({length:start.previousAction?.length??0},(_,i)=>previousActionStart+i)];const novelty=indexes.length?mean(indexes.map(i=>{const v=values[i],b=frozen.trainingBounds[i],span=Math.max(1e-6,b.max-b.min);return v<b.min?(b.min-v)/span:v>b.max?(v-b.max)/span:0;})):0;const initial=Math.max(1e-6,...start.state.map(Math.abs)),final=result.states.at(-1)??start.state,growth=Math.max(...final.map(Math.abs))/initial,magnitude=Math.max(...final.map(Math.abs))/frozen.limit;return novelty+innovation+Math.log1p(Math.max(0,growth-1))+Math.max(0,magnitude-0.5);};
 const radius=(h,riskValue,regime="default")=>{const calibration=regime==="shifted"&&frozen.shiftedRiskCalibration?frozen.shiftedRiskCalibration:frozen.riskCalibration;const c=calibration.horizons[h];if(!c)throw new RangeError("unsupported horizon");let b=0;while(b<c.edges.length&&riskValue>c.edges[b])b++;return c.radii[b];};
 const identity=c=>({kind:c.kind,lambda:c.lambda,conditionNumber:c.conditionNumber});
 const baselineModels={ensemble:predictEnsemble,current:r=>current.predict(r),temporal:r=>temporal.predict(r)};
 const baselineIdentities={ensemble:ensembleMembers.map(identity),current:identity(current),temporal:identity(temporal)};
 return {schemaVersion:1,selected:{kind:selected.kind,lambda:selected.lambda,conditionNumber:selected.conditionNumber,validation:selected.validation,selectionDiagnostics:{...(frozen.overallSelectionDiagnostics??frozen.selectionDiagnostics),selectedHorizon:1,horizonDiagnostics:frozen.selectedByHorizon?.[1]?.selectionDiagnostics}},selectedIdentity:identity(selected),selectedIdentityByHorizon:Object.fromEntries(HORIZONS.map(h=>[h,identity(selectedByHorizon[h])])),selectionDiagnosticsByHorizon:Object.fromEntries(HORIZONS.map(h=>[h,frozen.selectedByHorizon?.[h]?.selectionDiagnostics])),baselineIdentities,candidates:candidates.map(c=>({kind:c.kind,lambda:c.lambda,conditionNumber:c.conditionNumber,validation:c.validation,predict:c.predict,rollout:(start,actions)=>rollout(c,start,actions,frozen.limit)})),selectionPolicy:frozen.selectionPolicy??"legacy",riskCalibration:frozen.riskCalibration,shiftedRiskCalibration:frozen.shiftedRiskCalibration??null,frozen,predict,predictForHorizon,rollout:(start,actions)=>doRollout(selected,start,actions),rolloutForHorizon:(h,start,actions)=>{if(!selectedByHorizon[h])throw new RangeError("unsupported horizon");return doRollout(selectedByHorizon[h],start,actions);},rolloutCandidateForHorizon:(candidateIndex,h,start,actions)=>{const candidate=candidates[candidateIndex];if(!candidate||!HORIZONS.includes(h))throw new RangeError("unsupported candidate or horizon");return rollout(candidate,start,actions,frozen.limit);},risk,interval:radius,baselineModels};
}
