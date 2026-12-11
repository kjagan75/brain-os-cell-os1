import { Chess } from 'chess.js';
import { HybridNeuron } from '../../ehn-1/src/engine.mjs';
const VALUE={p:1,n:3,b:3,r:5,q:9,k:0};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rand=(seed)=>{let x=seed>>>0;return()=>((x=(1664525*x+1013904223)>>>0)/4294967296)};
function material(c,color){return c.board().flat().reduce((s,p)=>s+(p?(p.color===color?1:-1)*VALUE[p.type]:0),0)}
function features(c,m){const p=c.get(m.from),f='abcdefgh'.indexOf(m.to[0]),r=+m.to[1];return ['piece:'+p.type,'capture:'+(m.captured||'none'),'zone:'+(f>=2&&f<=5&&r>=3&&r<=6?'center':'edge'),'check:'+(m.san.includes('+')||m.san.includes('#')?'yes':'no'),'promotion:'+(m.promotion||'none')]}
function reward(fen,m){const c=new Chess(fen),color=c.turn(),before=material(c,color);c.move({from:m.from,to:m.to,promotion:m.promotion});const after=material(c,color);let threat=0;if(!c.isGameOver())for(const x of c.moves({verbose:true}))if(x.captured)threat=Math.max(threat,VALUE[x.captured]);return clamp(after-before-threat*.5,-10,10)}
function candidates(fen){const c=new Chess(fen);return c.moves({verbose:true}).map(move=>({move,features:features(c,move),reward:reward(fen,move)}))}
function neuronGate(f){const current=f.startsWith('capture:')&&f!=='capture:none'?1.5:f.startsWith('check:yes')?1.35:f.startsWith('promotion:')&&f!=='promotion:none'?1.5:f.startsWith('piece:')?1.05:.75;const n=new HybridNeuron(f,{threshold:1,leak:.8,adaptationDecay:.75,adaptationIncrement:.25,refractorySteps:1});let spikes=0;for(let t=0;t<3;t++)if(n.step(current))spikes++;return spikes/3}
class Agent{constructor(kind){this.kind=kind;this.weights=new Map();this.synapses=new Map()}
score(x){if(this.kind==='A')return x.features.reduce((s,f)=>s+(f.startsWith('capture:')&&f!=='capture:none'?VALUE[f.slice(8)]:0),0);
if(this.kind==='B')return x.features.reduce((s,f)=>s+(this.weights.get(f)||0)*neuronGate(f),0);
if(this.kind==='C')return x.features.reduce((s,f)=>s+(this.synapses.get(f)||.1)*neuronGate(f),0);
return x.features.reduce((s,f)=>s+(this.weights.get(f)||0),0)}
choose(xs,rng,eps){if(rng()<eps)return xs[Math.floor(rng()*xs.length)];let best=-Infinity,t=[];for(const x of xs){const s=this.score(x);if(s>best+1e-9){best=s;t=[x]}else if(Math.abs(s-best)<=1e-9)t.push(x)}return t[Math.floor(rng()*t.length)]}
learn(x,r){for(const f of new Set(x.features)){if(this.kind==='C')this.synapses.set(f,clamp((this.synapses.get(f)||.1)+.04*r*neuronGate(f),0,3));else if(this.kind==='B'||this.kind==='D')this.weights.set(f,clamp((this.weights.get(f)||0)+.04*r,-3,3))}}}
export function runAblation({seeds=12,episodes=160,epsilon=.2}={}){
const train=['q3k3/8/8/8/8/8/8/R3K3 w - - 0 1','4k3/8/8/8/8/8/4q3/4K2R w - - 0 1','3qk3/8/8/8/8/8/8/3RK3 w - - 0 1','4k3/8/8/8/8/8/3q4/3RK3 w - - 0 1'];
const held=['4k2q/8/8/8/8/8/8/4K2R w - - 0 1','3k4/8/8/8/8/8/8/R2qK3 w - - 0 1','4k3/8/8/8/8/8/2q5/2R1K3 w - - 0 1','2q1k3/8/8/8/8/8/8/2R1K3 w - - 0 1'];
const cache=new Map([...train,...held].map(f=>[f,candidates(f)]));const rows=[];
for(const kind of ['A','B','C','D']){const scores=[];for(let seed=1;seed<=seeds;seed++){const rng=rand(seed*7919),a=new Agent(kind);for(let ep=0;ep<episodes;ep++){const xs=cache.get(train[(ep+Math.floor(rng()*train.length))%train.length]),x=a.choose(xs,rng,epsilon);a.learn(x,x.reward)}let total=0,optimal=0;for(const fen of held){const xs=cache.get(fen),x=a.choose(xs,rng,0),best=Math.max(...xs.map(z=>z.reward));total+=x.reward;if(Math.abs(x.reward-best)<1e-9)optimal++}scores.push({seed,meanReward:total/held.length,optimalRate:optimal/held.length})}
rows.push({variant:kind,label:({A:'Static linear control',B:'Hybrid dynamics + global reward association',C:'Hybrid dynamics + local reward-plastic synapses',D:'Association-only learner'})[kind],meanHeldOutReward:scores.reduce((s,x)=>s+x.meanReward,0)/seeds,heldOutOptimalRate:scores.reduce((s,x)=>s+x.optimalRate,0)/seeds,seeds:scores})}
return {experiment:'EHN-1 four-way chess ablation',seeds,episodesPerSeed:episodes,epsilon,trainingPositions:train.length,heldOutPositions:held.length,rewardDefinition:'one-ply material change minus half the strongest immediate opponent capture; proxy only, not engine evaluation',rows}}