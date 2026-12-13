import { HybridNeuron, PlasticSynapse } from '../../ehn-1/src/engine.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const CENTRES=7, OUTPUTS=41, TICKS=10;
const outputValue=i=>-1+2*i/(OUTPUTS-1);
function activeTiles(x,u){
  const candidates=[];
  for(let ix=0;ix<CENTRES;ix++)for(let iu=0;iu<CENTRES;iu++){
    const cx=-1+2*ix/(CENTRES-1),cu=-1+2*iu/(CENTRES-1);
    const d=(x-cx)**2+(u-cu)**2;
    candidates.push({index:ix*CENTRES+iu,d});
  }
  candidates.sort((a,b)=>a.d-b.d);
  return candidates.slice(0,4).map(v=>v.index);
}
function targetIndex(y){return Math.round((clamp(y,-1,1)+1)*(OUTPUTS-1)/2)}
function reset(n){n.potential=0;n.adaptation=0;n.refractoryRemaining=0}

export class EhnWorldPredictor {
  constructor({dynamics=true}={}){
    this.dynamics=dynamics;
    this.inputs=Array.from({length:CENTRES*CENTRES},(_,i)=>new HybridNeuron('world-in-'+i,{threshold:1,leak:.8,adaptationIncrement:.04,refractorySteps:0}));
    this.outputs=Array.from({length:OUTPUTS},(_,i)=>new HybridNeuron('world-out-'+i,{threshold:1,leak:.8,adaptationIncrement:.08,refractorySteps:1}));
    this.synapses=[];
    for(let i=0;i<this.inputs.length;i++)for(let j=0;j<this.outputs.length;j++)
      this.synapses.push(new PlasticSynapse(this.inputs[i].id,this.outputs[j].id,{weight:.02,minWeight:0,maxWeight:2,aPlus:.035,aMinus:0,traceDecay:.8}));
    this.byOutput=Array.from({length:OUTPUTS},()=>[]);
    for(const s of this.synapses)this.byOutput[Number(s.postId.split('-').at(-1))].push(s);
    this.samples=0;
  }
  learn(row){
    const active=new Set(activeTiles(row.x,row.u)),target=targetIndex(row.y);
    for(const n of this.inputs)reset(n);
    for(const n of this.outputs)reset(n);
    // Two supervised ticks create a pre-trace followed by a postsynaptic teaching spike.
    for(let tick=0;tick<2;tick++){
      const pre=this.inputs.map((n,i)=>n.step(tick===0&&active.has(i)?1.25:0));
      const post=this.outputs.map((n,i)=>n.step(i===target?1.25:0));
      for(let i=0;i<this.inputs.length;i++)for(let j=0;j<this.outputs.length;j++)
        this.synapses[i*this.outputs.length+j].update(pre[i],post[j]);
    }
    this.samples++;
  }
  predict(x,u){
    const active=activeTiles(x,u);
    if(!this.dynamics){
      const scores=this.outputs.map((_,j)=>active.reduce((sum,i)=>sum+this.synapses[i*this.outputs.length+j].weight,0));
      return decode(scores);
    }
    for(const n of this.inputs)reset(n);
    for(const n of this.outputs)reset(n);
    const counts=Array(OUTPUTS).fill(0);
    for(let tick=0;tick<TICKS;tick++){
      const pre=this.inputs.map((n,i)=>n.step(active.includes(i)?1.25:0));
      for(let j=0;j<OUTPUTS;j++){
        let current=0;
        for(let i=0;i<this.inputs.length;i++)if(pre[i])current+=this.synapses[i*this.outputs.length+j].weight;
        if(this.outputs[j].step(current))counts[j]++;
      }
    }
    return decode(counts.map((v,j)=>v+this.outputs[j].potential*.05));
  }
  get parameterCount(){return this.synapses.length}
}
function decode(scores){
  const total=scores.reduce((a,b)=>a+Math.max(0,b),0);
  if(total<1e-12)return 0;
  return scores.reduce((sum,v,i)=>sum+Math.max(0,v)*outputValue(i),0)/total;
}
export { activeTiles, targetIndex };
