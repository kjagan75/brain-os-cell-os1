import { createHash } from 'node:crypto';

const privatePrograms = new WeakMap();
const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function randomFor(seed) {
  let state=(Number(seed)>>>0)+0x9e3779b9;
  return ()=>{ state=(Math.imul(state^state>>>16,0x21f0aaad)+0x735a2d97)|0; state=Math.imul(state^state>>>15,0x735a2d97); return ((state^state>>>15)>>>0)/0x100000000; };
}
function shuffle(items,random) {
  const result=[...items];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
const graphTemplates={
  branch:()=>({nodes:9,edges:[[0,1],[1,2],[2,8],[0,3],[3,4],[4,5],[5,8],[1,6],[4,7]],start:0,goal:8}),
  cycle:()=>({nodes:10,edges:[[0,1],[1,2],[2,3],[3,0],[2,4],[4,5],[5,6],[6,7],[7,4],[7,9],[0,8]],start:0,goal:9}),
  corridor:()=>({nodes:11,edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[2,8]],start:0,goal:10}),
  bridge:()=>({nodes:10,edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[2,6],[1,8]],start:0,goal:9})
};
const prototypes=[
  [0.85,0.12,0.72,0.18,0.91,0.24,0.67,0.31],
  [0.14,0.88,0.22,0.79,0.27,0.94,0.35,0.61],
  [0.43,0.36,0.96,0.41,0.16,0.73,0.89,0.11]
];

function validateProgram(program) {
  if(!program||!Array.isArray(program.rules)||program.rules.length<2) throw new TypeError('At least two latent sensor rules are required');
  const facts=new Set();
  for(const rule of program.rules) {
    if(!Number.isInteger(rule.archetype)||rule.archetype<0||rule.archetype>=prototypes.length) throw new TypeError('Invalid latent archetype');
    if(!/^u[0-9]+$/.test(rule.actionToken??'')) throw new TypeError('Actions must use anonymous uN tokens');
    if(!Number.isInteger(rule.effectChannel)||rule.effectChannel<0||rule.effectChannel>2) throw new TypeError('Invalid hidden effect channel');
    if(typeof rule.fact!=='string'||facts.has(rule.fact)||!Array.isArray(rule.requires)) throw new TypeError('Invalid latent rule structure');
    facts.add(rule.fact);
  }
  for(const rule of program.rules) for(const fact of rule.requires) if(!facts.has(fact)) throw new TypeError('Unknown latent prerequisite');
}

export function createUnlabelledSensorTask({seed=1,program,distractorsPerRule=3,topology='branch',noise=0.025}={}) {
  validateProgram(program);
  if(!Number.isInteger(distractorsPerRule)||distractorsPerRule<1) throw new RangeError('At least one distractor is required');
  if(!graphTemplates[topology]) throw new RangeError('Unknown topology');
  if(typeof noise!=='number'||noise<0||noise>0.2) throw new RangeError('noise must be between 0 and 0.2');
  const random=randomFor(seed),graph=graphTemplates[topology]();
  const nodeOrder=shuffle(Array.from({length:graph.nodes},(_,i)=>i),random);
  const remap=new Map(Array.from({length:graph.nodes},(_,i)=>[i,nodeOrder[i]]));
  const edges=shuffle(graph.edges.map(([a,b])=>[remap.get(a),remap.get(b)]),random);
  const scale=0.82+random()*0.36,offset=Array.from({length:8},()=>random()*0.18-0.09);
  const objects=[],hiddenRules=[],entityArchetypes={};
  let serial=0;
  for(const rule of program.rules) {
    const candidates=[],start=Math.floor(random()*graph.nodes);
    for(let i=0;i<=distractorsPerRule;i++) {
      const entityId='sensor-entity-'+seed+'-'+serial++;
      const sensor=prototypes[rule.archetype].map((value,index)=>Math.max(0,Math.min(1,value*scale+offset[index]+(random()*2-1)*noise)));
      candidates.push({entityId,node:remap.get((start+i)%graph.nodes),features:sensor,state:[0,0,0]});
      entityArchetypes[entityId]=rule.archetype;
    }
    const target=candidates[Math.floor(random()*candidates.length)];
    objects.push(...candidates);
    hiddenRules.push({targetId:target.entityId,actionToken:rule.actionToken,fact:rule.fact,requires:[...rule.requires],effectChannel:rule.effectChannel});
  }
  const observation={start:remap.get(graph.start),goal:remap.get(graph.goal),topology:{nodes:graph.nodes,edges},objects:shuffle(objects,random)};
  const runtime={facts:new Set(),terminal:false,steps:0};
  const task=Object.freeze({
    observe(){return clone(observation);},
    reset(){runtime.facts.clear();runtime.terminal=false;runtime.steps=0;for(const object of observation.objects)object.state=[0,0,0];return clone(observation);},
    step(action){
      if(runtime.terminal)return{observation:clone(observation),changed:false,goalReached:true,steps:runtime.steps};
      if(!action||typeof action.entityId!=='string'||typeof action.actionToken!=='string')throw new TypeError('Action requires entityId and anonymous actionToken');
      runtime.steps++;
      const rule=hiddenRules.find(item=>item.targetId===action.entityId&&item.actionToken===action.actionToken);
      let changed=false;
      if(rule&&rule.requires.every(fact=>runtime.facts.has(fact))&&!runtime.facts.has(rule.fact)){
        runtime.facts.add(rule.fact);
        observation.objects.find(item=>item.entityId===action.entityId).state[rule.effectChannel]=1;
        changed=true;
      }
      runtime.terminal=hiddenRules.every(item=>runtime.facts.has(item.fact));
      return{observation:clone(observation),changed,goalReached:runtime.terminal,steps:runtime.steps};
    }
  });
  privatePrograms.set(task,{programHash:hash(program),seed,topology,targets:hiddenRules.map(rule=>rule.targetId),facts:runtime.facts,rules:clone(hiddenRules),entityArchetypes});
  return task;
}

// Evaluator-only truth. Do not pass this report or its fields to a learner.
export function scoreUnlabelledSensorTask(task) {
  const hidden=privatePrograms.get(task);
  if(!hidden)throw new TypeError('Unknown sensor task');
  return{programHash:hidden.programHash,seed:hidden.seed,topology:hidden.topology,criticalEntityIds:[...hidden.targets],ruleFacts:hidden.rules.map(rule=>rule.fact),discoveredFacts:[...hidden.facts],entityArchetypes:{...hidden.entityArchetypes}};
}

export const SENSOR_TOPOLOGIES=Object.freeze(Object.keys(graphTemplates));
