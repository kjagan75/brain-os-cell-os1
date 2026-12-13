import { expectedInformationGain } from './active-exploration.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
export class CausalExperimentDesigner {
  #hypotheses;
  #evidence=[];
  #frozen=false;
  constructor({hypotheses,minEvidence=1}={}) {
    if(!Array.isArray(hypotheses)||hypotheses.length<2||hypotheses.some(h=>typeof h.id!=='string'||!Number.isFinite(h.weight)||h.weight<0)) throw new TypeError('At least two weighted causal hypotheses are required');
    if(!Number.isInteger(minEvidence)||minEvidence<1) throw new TypeError('Invalid minimum evidence');
    this.#hypotheses=clone(hypotheses);this.minEvidence=minEvidence;
  }
  chooseMatchedExperiment(pairs) {
    if(this.#frozen) throw new Error('Causal experiment designer is frozen');
    const valid=pairs.filter(pair=>pair&&typeof pair.id==='string'&&pair.control&&pair.treatment&&pair.control.contextKey===pair.treatment.contextKey&&pair.control.id&&pair.treatment.id);
    if(!valid.length) return {status:'abstain',reason:'no-matched-comparison'};
    const ranked=valid.map(pair=>{
      const joint={id:pair.id,cost:pair.cost??2};
      const mapped=this.#hypotheses.map(h=>{
        const c=h.predictions?.[pair.control.id],t=h.predictions?.[pair.treatment.id];
        if(c===undefined||t===undefined) throw new TypeError('Hypothesis lacks matched intervention predictions');
        const outcome=(value)=>typeof value==='string'?{[value]:1}:value;
        const distribution={};
        for(const [co,cp] of Object.entries(outcome(c))) for(const [to,tp] of Object.entries(outcome(t))) distribution[co+'|'+to]=(distribution[co+'|'+to]??0)+cp*tp;
        return {...h,predictions:{[joint.id]:distribution}};
      });
      return {pair,score:expectedInformationGain(mapped,joint)/Math.max(1,joint.cost)};
    }).sort((a,b)=>b.score-a.score||a.pair.id.localeCompare(b.pair.id));
    return {status:'selected',pair:ranked[0].pair,expectedInformationGainPerCost:ranked[0].score};
  }
  observeMatchedResult({pair,controlOutcome,treatmentOutcome,episodeId,contextKey}) {
    if(this.#frozen) throw new Error('Causal experiment designer is frozen');
    if(!pair?.control||!pair?.treatment||pair.control.contextKey!==pair.treatment.contextKey||contextKey!==pair.control.contextKey||episodeId==null) throw new TypeError('Matched intervention context and episode provenance are required');
    const outcome=controlOutcome+'|'+treatmentOutcome;
    const posterior=this.#hypotheses.map(h=>{
      const control=h.predictions?.[pair.control.id],treatment=h.predictions?.[pair.treatment.id];
      if(control===undefined||treatment===undefined) throw new TypeError('Hypothesis lacks matched intervention predictions');
      const distribution=value=>typeof value==='string'?{[value]:1}:value;
      const likelihood=Object.entries(distribution(control)).reduce((sum,[c,cp])=>{
        return sum+cp*(distribution(treatment)[treatmentOutcome]??0)*(c===controlOutcome?1:0);
      },0);
      return {...h,weight:h.weight*likelihood};
    });
    const total=posterior.reduce((sum,h)=>sum+h.weight,0);
    const status=total>0?'updated':'inconsistent-evidence';
    if(total>0) this.#hypotheses=posterior.map(h=>({...h,weight:h.weight/total}));
    this.#evidence.push({pairId:pair.id,controlId:pair.control.id,treatmentId:pair.treatment.id,controlOutcome,treatmentOutcome,contextKey,episodeId:String(episodeId),informative:status==='updated'});
    return {status,hypotheses:clone(this.#hypotheses),evidenceCount:this.#evidence.length};
  }
  get posterior() { return clone(this.#hypotheses); }
  get evidence() { return clone(this.#evidence); }
  freeze() { this.#frozen=true;return this.snapshot(); }
  snapshot() { return {version:1,hypotheses:clone(this.#hypotheses),evidence:clone(this.#evidence),minEvidence:this.minEvidence,frozen:this.#frozen}; }
  static restore(snapshot) {
    if(snapshot?.version!==1||!Array.isArray(snapshot.evidence)) throw new TypeError('Invalid causal experiment snapshot');
    const designer=new CausalExperimentDesigner({hypotheses:snapshot.hypotheses,minEvidence:snapshot.minEvidence});
    designer.#evidence=clone(snapshot.evidence);designer.#frozen=Boolean(snapshot.frozen);return designer;
  }
}
