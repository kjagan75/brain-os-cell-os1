import { createHash } from 'node:crypto';

const entropy = probabilities => -probabilities.filter(p=>p>0).reduce((sum,p)=>sum+p*Math.log2(p),0);
const normalize = hypotheses => {
  const total=hypotheses.reduce((sum,h)=>sum+h.weight,0);
  if(!(total>0)) throw new TypeError('Hypothesis weights must have positive mass');
  return hypotheses.map(h=>({...h,weight:h.weight/total}));
};
const outcomeDistribution = (hypotheses, experiment) => {
  const distribution=new Map();
  for(const hypothesis of hypotheses) {
    const model=hypothesis.predictions?.[experiment.id];
    if(model===undefined) throw new TypeError(`Hypothesis ${hypothesis.id} lacks prediction for ${experiment.id}`);
    const outcomes=typeof model==='string'?{[model]:1}:model;
    for(const [outcome,probability] of Object.entries(outcomes)) {
      if(!(probability>=0&&probability<=1)) throw new TypeError('Invalid outcome probability');
      distribution.set(outcome,(distribution.get(outcome)??0)+hypothesis.weight*probability);
    }
  }
  return distribution;
};
const conditionalEntropy = hypotheses => hypotheses.reduce((sum,h)=>{
  const model=h.predictions;
  return sum+h.weight*(model?0:0);
},0);
const likelihood = (hypothesis,experiment,outcome) => {
  const model=hypothesis.predictions?.[experiment.id];
  if(model===undefined) throw new TypeError('Missing hypothesis prediction');
  if(typeof model==='string') return model===outcome?1:0;
  return model[outcome]??0;
};
export function hypothesisEntropy(hypotheses) {
  return entropy(normalize(hypotheses).map(h=>h.weight));
}
export function expectedInformationGain(hypotheses,experiment) {
  const prior=normalize(hypotheses);
  const distribution=outcomeDistribution(prior,experiment);
  const predictiveEntropy=entropy([...distribution.values()]);
  let expectedConditional=0;
  for(const [outcome,p] of distribution) {
    if(p===0) continue;
    const posterior=prior.map(h=>({...h,weight:h.weight*likelihood(h,experiment,outcome)}));
    const total=posterior.reduce((sum,h)=>sum+h.weight,0);
    if(total===0) continue;
    expectedConditional+=p*entropy(posterior.map(h=>h.weight/total));
  }
  return Math.max(0,predictiveEntropy-expectedConditional);
}
export function predictiveUncertainty(hypotheses,experiment) {
  return entropy([...outcomeDistribution(normalize(hypotheses),experiment).values()]);
}
export function expectedOutcomeUncertainty(hypotheses,experiment) {
  return normalize(hypotheses).reduce((sum,h)=>{
    const model=h.predictions?.[experiment.id];
    if(model===undefined) throw new TypeError('Missing hypothesis prediction');
    return sum+h.weight*(typeof model==='string'?0:entropy(Object.values(model)));
  },0);
}
export function updateHypotheses(hypotheses,experiment,outcome) {
  const posterior=normalize(hypotheses).map(h=>({...h,weight:h.weight*likelihood(h,experiment,outcome)}));
  const total=posterior.reduce((sum,h)=>sum+h.weight,0);
  if(total===0) return {status:'inconsistent-evidence',hypotheses:normalize(hypotheses)};
  return {status:'updated',hypotheses:posterior.map(h=>({...h,weight:h.weight/total}))};
}
export function selectInformativeExperiment(hypotheses,experiments,{strategy='information-gain',seed=1,used=[]}={}) {
  const candidates=experiments.filter(e=>!used.includes(e.id));
  if(!candidates.length) return {status:'exhausted',experiment:null,score:0};
  if(strategy==='random') {
    let state=seed>>>0; state^=state<<13;state^=state>>>17;state^=state<<5;
    const index=(state>>>0)%candidates.length;
    return {status:'selected',experiment:candidates[index],score:null};
  }
  const score=e=>strategy==='uncertainty'
    ?expectedOutcomeUncertainty(hypotheses,e)/Math.max(1,e.cost??1)
    :expectedInformationGain(hypotheses,e)/Math.max(1,e.cost??1);
  const ranked=candidates.map(experiment=>({experiment,score:score(experiment)}))
    .sort((a,b)=>b.score-a.score||a.experiment.id.localeCompare(b.experiment.id));
  return {status:'selected',...ranked[0]};
}

export class OpenSetNoveltyDetector {
  #examples=[];
  #threshold=null;
  #dimension=null;
  #frozen=false;
  constructor({quantile=0.95,padding=1.25,uncertaintyBand=1.5}={}) {
    if(!(quantile>0&&quantile<=1)||!(padding>=1)||!(uncertaintyBand>1)) throw new TypeError('Invalid novelty calibration');
    this.quantile=quantile;this.padding=padding;this.uncertaintyBand=uncertaintyBand;
  }
  fit(vectors) {
    if(this.#frozen) throw new Error('Novelty detector is frozen');
    if(!Array.isArray(vectors)||vectors.length<3) throw new TypeError('At least three known examples are required');
    const dimension=vectors[0]?.length;
    if(!Number.isInteger(dimension)||dimension<1||vectors.some(v=>!Array.isArray(v)||v.length!==dimension||v.some(x=>!Number.isFinite(x)))) throw new TypeError('Invalid sensor vectors');
    this.#dimension=dimension;this.#examples=vectors.map(v=>[...v]);
    const nearest=vectors.map((v,i)=>Math.min(...vectors.filter((_,j)=>j!==i).map(other=>distance(v,other)))).sort((a,b)=>a-b);
    const index=Math.min(nearest.length-1,Math.ceil(this.quantile*nearest.length)-1);
    this.#threshold=Math.max(1e-9,nearest[index]*this.padding);
    return this.calibration();
  }
  classify(vector) {
    if(!Array.isArray(vector)||vector.length!==this.#dimension||vector.some(x=>!Number.isFinite(x))||this.#threshold===null) return {status:'abstain',noveltyScore:null};
    const nearest=Math.min(...this.#examples.map(example=>distance(vector,example)));
    const score=nearest/this.#threshold;
    const status=score<=1?'known':score<=this.uncertaintyBand?'uncertain':'novel';
    return {status,noveltyScore:score,nearestDistance:nearest,threshold:this.#threshold};
  }
  calibration() { return {examples:this.#examples.length,dimension:this.#dimension,threshold:this.#threshold,quantile:this.quantile,padding:this.padding}; }
  freeze() { this.#frozen=true;return this.snapshot(); }
  snapshot() { return {version:1,examples:this.#examples.map(v=>[...v]),threshold:this.#threshold,dimension:this.#dimension,quantile:this.quantile,padding:this.padding,uncertaintyBand:this.uncertaintyBand,frozen:this.#frozen}; }
  hash() { return createHash('sha256').update(JSON.stringify(this.snapshot())).digest('hex'); }
  static restore(snapshot) {
    if(snapshot?.version!==1||!Array.isArray(snapshot.examples)||!Number.isFinite(snapshot.threshold)) throw new TypeError('Invalid novelty snapshot');
    const detector=new OpenSetNoveltyDetector(snapshot);
    detector.#examples=snapshot.examples.map(v=>[...v]);detector.#dimension=snapshot.dimension;detector.#threshold=snapshot.threshold;detector.#frozen=Boolean(snapshot.frozen);
    return detector;
  }
}
function distance(a,b) { return Math.sqrt(a.reduce((sum,value,index)=>sum+(value-b[index])**2,0)); }
