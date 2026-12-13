import { createHash } from 'node:crypto';
const clone = value => JSON.parse(JSON.stringify(value));
const verbs = ['interact','occupy','push','leave'];
const families = {
  key:{type:'key',verb:'interact'}, switch:{type:'switch',verb:'interact'},
  pressure:{type:'pressure-plate',verb:'occupy'}, blocker:{type:'movable-blocker',verb:'push'}
};
export function seededRandom(seed) {
  let state=(Number(seed)>>>0)+0x6D2B79F5;
  return ()=>{let value=state+=0x6D2B79F5;value=Math.imul(value^(value>>>15),value|1);
    value^=value+Math.imul(value^(value>>>7),value|61);return ((value^(value>>>14))>>>0)/0x100000000;};
}
function shuffle(values,random){const result=[...values];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
function topology(kind){
  if(kind==='chain-with-branches')return {edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[0,7],[1,8],[2,9],[4,10],[5,11]],start:0,goal:6,targetCandidates:[1,2,3,4,5],decoys:[7,8,9,10,11]};
  if(kind==='branched-tree')return {edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[0,6],[1,7],[2,8],[3,9],[4,10],[5,11],[7,12]],start:0,goal:5,targetCandidates:[1,2,3,4],decoys:[6,8,9,10,11,12]};
  return {edges:[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[1,4],[0,8],[2,9],[3,10],[5,11],[6,12]],start:0,goal:7,targetCandidates:[1,4],decoys:[8,9,10,11,12]};
}
function reachable(edges,start,goal,blocked=new Set()){
  if(blocked.has(start)||blocked.has(goal))return false;
  const graph=new Map();for(const [a,b] of edges){if(!graph.has(a))graph.set(a,[]);if(!graph.has(b))graph.set(b,[]);graph.get(a).push(b);graph.get(b).push(a);}
  const seen=new Set([start]),queue=[start];while(queue.length){const node=queue.shift();if(node===goal)return true;
    for(const next of graph.get(node)??[])if(!blocked.has(next)&&!seen.has(next)){seen.add(next);queue.push(next);}}return false;
}
export function startGoalArticulationNodes(observation){
  return [...new Set(observation.edges.flat())].filter(node=>node!==observation.start&&node!==observation.goal&&
    !reachable(observation.edges,observation.start,observation.goal,new Set([node])));
}
export function createRobustTask(family,seed,{distractors=4}={}){
  const spec=families[family];if(!spec)throw new RangeError('Unknown private task family: '+family);
  const random=seededRandom(seed),kinds=['chain-with-branches','branched-tree','two-chamber-bridge'];
  const kind=kinds[Math.floor(random()*kinds.length)],base=topology(kind),allNodes=[...new Set(base.edges.flat())];
  const labels=shuffle(allNodes,random),remap=new Map(allNodes.map((node,i)=>[node,labels[i]]));
  const edges=shuffle(base.edges.map(([a,b])=>[remap.get(a),remap.get(b)]),random);
  const start=remap.get(base.start),goal=remap.get(base.goal);
  const targetNode=remap.get(base.targetCandidates[Math.floor(random()*base.targetCandidates.length)]);
  const decoys=shuffle(base.decoys.map(node=>remap.get(node)),random).slice(0,distractors);
  const ids=shuffle(Array.from({length:distractors+1},(_,i)=>'obj-'+seed+'-'+i),random),targetIndex=Math.floor(random()*ids.length);
  const targetId=ids[targetIndex];
  const objects=ids.map((id,i)=>({id,type:spec.type,node:i===targetIndex?targetNode:decoys[i<targetIndex?i:i-1],
    attributes:family==='key'?{collected:false}:family==='switch'?{active:false}:family==='pressure'?{occupied:false}:{pushed:false}}));
  const orderedObjects=shuffle(objects,random),doors=shuffle(orderedObjects.map(object=>({id:'door-'+object.id,node:object.node,open:false})),random);
  const observation={start,goal,edges,doors,objects:orderedObjects};
  const gateNode=targetNode;let terminal=false;
  const blockerNode=()=>family==='blocker'?observation.objects.find(o=>o.id===targetId)?.node:null;
  return {
    observe:()=>clone(observation),
    fork:()=>createRobustTask(family,seed,{distractors}),
    metadata:()=>({topologyKind:kind}),
    step(action){
      if(terminal)return {observation:clone(observation),done:true,changed:false,reward:1};
      if(action==='move-to-goal'){
        const blocked=new Set(),criticalDoor=observation.doors.find(door=>door.node===gateNode);
        if(!criticalDoor?.open||(family==='blocker'&&blockerNode()===gateNode))blocked.add(gateNode);
        terminal=reachable(observation.edges,observation.start,observation.goal,blocked);
        return {observation:clone(observation),done:terminal,changed:false,reward:terminal?1:0};
      }
      let changed=false;
      if(action&&typeof action.targetId==='string'){
        const object=observation.objects.find(item=>item.id===action.targetId);
        if(object&&object.id===targetId&&action.verb===spec.verb){
          if(family==='key')object.attributes.collected=true;
          if(family==='switch')object.attributes.active=true;
          if(family==='pressure')object.attributes.occupied=true;
          if(family==='blocker'){
            const articulation=new Set(startGoalArticulationNodes(observation));
            const leaves=[...new Set(observation.edges.flat())].filter(node=>node!==observation.start&&node!==observation.goal&&!articulation.has(node)&&
              !observation.objects.some(other=>other.id!==object.id&&other.node===node));
            object.node=leaves[0]??object.node;object.attributes.pushed=true;
          }
          const criticalDoor=observation.doors.find(door=>door.node===gateNode);if(criticalDoor)criticalDoor.open=true;changed=true;
        }
      }
      return {observation:clone(observation),done:false,changed,reward:0};
    }
  };
}
function selectorFeatures(observation){
  const articulation=new Set(startGoalArticulationNodes(observation)),doorNodes=new Set(observation.doors.map(door=>door.node)),graph=new Map();
  for(const [a,b] of observation.edges){if(!graph.has(a))graph.set(a,new Set());if(!graph.has(b))graph.set(b,new Set());graph.get(a).add(b);graph.get(b).add(a);}
  return [
    {name:'object-on-any-candidate-door',specificity:1,matches:object=>doorNodes.has(object.node)},
    {name:'object-on-start-neighbor-door',specificity:1,matches:object=>doorNodes.has(object.node)&&graph.get(observation.start)?.has(object.node)},
    {name:'object-on-goal-neighbor-door',specificity:1,matches:object=>doorNodes.has(object.node)&&graph.get(observation.goal)?.has(object.node)},
    {name:'object-on-leaf-door',specificity:1,matches:object=>doorNodes.has(object.node)&&(graph.get(object.node)?.size??0)===1},
    {name:'object-on-start-goal-articulation-node',specificity:2,matches:object=>articulation.has(object.node)},
    {name:'object-on-start-goal-articulation-door',specificity:3,matches:object=>articulation.has(object.node)&&doorNodes.has(object.node)}
  ];
}
function inferSelector(observation,outcomes){
  const positives=outcomes.filter(item=>item.goalVerified).map(item=>item.object),negatives=outcomes.filter(item=>!item.goalVerified).map(item=>item.object);
  const features=selectorFeatures(observation),valid=features.filter(feature=>positives.length>0&&positives.every(feature.matches)&&negatives.every(object=>!feature.matches(object)));
  valid.sort((a,b)=>b.specificity-a.specificity||a.name.localeCompare(b.name));
  if(!valid.length)return null;
  return {name:valid[0].name,evidence:{candidateCount:outcomes.length,positiveCount:positives.length,negativeCount:negatives.length,
    separatingFeatures:valid.map(feature=>feature.name)}};
}
function selectorMatches(observation,object,selector){const feature=selectorFeatures(observation).find(item=>item.name===selector);return Boolean(feature?.matches(object));}
function interventions(observation,random){const actions=[];for(const object of observation.objects)for(const verb of verbs)actions.push({targetId:object.id,verb});return shuffle(actions,random);}
export class RobustRuleModel{
  constructor(snapshot=null){this.schemas=new Map((snapshot?.schemas??[]).map(([k,v])=>[k,clone(v)]));this.frozen=Boolean(snapshot?.frozen);this.evidence=snapshot?.evidence??0;}
  discover(environment,{seed=1,maxActions=64}={}){
    if(this.frozen)throw new Error('Cannot train a frozen model');let used=0;
    for(const action of interventions(environment.observe(),seededRandom(seed))){
      if(used>=maxActions)break;const before=environment.observe(),result=environment.step(action);used++;
      if(!result.changed)continue;const object=before.objects.find(item=>item.id===action.targetId),goal=environment.step('move-to-goal');used++;
      if(goal.done){
        const contrastive=before.objects.filter(candidate=>candidate.type===object.type).map(candidate=>{
          const probe=environment.fork(),intervention=probe.step({targetId:candidate.id,verb:action.verb}),probeGoal=probe.step('move-to-goal');
          used+=2;return {object:candidate,changed:intervention.changed,goalVerified:probeGoal.done};
        });
        const selector=inferSelector(before,contrastive);
        if(!selector)throw new Error('No structural selector separated causal object from distractors');
        this.schemas.set(object.type,{entityType:object.type,verb:action.verb,selector:selector.name,selectorEvidence:selector.evidence,
          evidenceCount:(this.schemas.get(object.type)?.evidenceCount??0)+1});this.evidence++;
        return {discovered:true,entityType:object.type,verb:action.verb,selector:selector.name,contrastiveCandidates:contrastive.length,
          positiveInterventions:contrastive.filter(item=>item.goalVerified).length,
          negativeInterventions:contrastive.filter(item=>!item.goalVerified).length,actionsUsed:used};
      }
    }return {discovered:false,actionsUsed:used};
  }
  freeze(){this.frozen=true;return this.snapshot();}
  snapshot(){return {schemaVersion:1,frozen:this.frozen,evidence:this.evidence,schemas:[...this.schemas].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,clone(v)])};}
  static restore(snapshot){if(snapshot?.schemaVersion!==1||!Array.isArray(snapshot.schemas))throw new TypeError('Invalid robust model snapshot');return new RobustRuleModel(snapshot);}
  solveFrozen(environment,{maxActions=6}={}){
    if(!this.frozen)throw new Error('Frozen transfer requires a frozen model');const observation=environment.observe();
    for(const [type,schema] of this.schemas){const candidates=observation.objects.filter(object=>object.type===type&&selectorMatches(observation,object,schema.selector));
      if(candidates.length!==1)continue;if(maxActions<2)return {success:false,actionsUsed:0,reason:'budget-too-small'};
      environment.step({targetId:candidates[0].id,verb:schema.verb});const goal=environment.step('move-to-goal');
      return {success:goal.done,actionsUsed:2,reason:goal.done?'frozen-structural-transfer':'selected-candidate-failed'};}
    return {success:false,actionsUsed:0,reason:'no-unique-structural-candidate'};
  }
  solveAdaptive(environment,{seed=1,maxActions=6}={}){
    if(this.frozen)throw new Error('Adaptive transfer requires a mutable model');const observation=environment.observe(),random=seededRandom(seed);let used=0;
    for(const [type,schema] of this.schemas)for(const object of shuffle(observation.objects.filter(o=>o.type===type),random)){
      if(used>=maxActions-1)return {success:false,actionsUsed:used,reason:'budget-exhausted'};
      const result=environment.step({targetId:object.id,verb:schema.verb});used++;if(!result.changed)continue;
      const goal=environment.step('move-to-goal');used++;if(goal.done){schema.evidenceCount++;this.evidence++;return {success:true,actionsUsed:used,reason:'adaptive-intervention-confirmed'};}
    }return {success:false,actionsUsed:used,reason:'no-causal-object-found'};
  }
  solveColdStart(environment,{seed=1,maxActions=6}={}){
    let used=0;for(const action of interventions(environment.observe(),seededRandom(seed))){
      if(used>=maxActions-1)break;const result=environment.step(action);used++;if(!result.changed)continue;
      const goal=environment.step('move-to-goal');used++;return {success:goal.done,actionsUsed:used,reason:goal.done?'cold-start-discovered-cause':'effect-did-not-reach-goal'};
    }return {success:false,actionsUsed:used,reason:'budget-exhausted'};
  }
}
export function pairedBootstrap(rows,left,right,metric,{replicates=10000,seed=712367}={}){
  const random=seededRandom(seed),differences=rows.map(row=>metric(row[left])-metric(row[right]));
  const estimate=differences.reduce((sum,value)=>sum+value,0)/differences.length,samples=new Array(replicates);
  for(let r=0;r<replicates;r++){let sum=0;for(let i=0;i<differences.length;i++)sum+=differences[Math.floor(random()*differences.length)];samples[r]=sum/differences.length;}
  samples.sort((a,b)=>a-b);return {pairedMeanDifference:estimate,ci95:[samples[Math.floor(replicates*.025)],samples[Math.floor(replicates*.975)]],
    pairs:rows.length,method:'paired nonparametric bootstrap over identical task seeds'};
}
export function modelHash(snapshot){return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');}
export const TASK_FAMILIES=Object.keys(families);
