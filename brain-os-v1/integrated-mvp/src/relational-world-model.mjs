const stable=value=>JSON.stringify(value);
const sortObject=value=>Array.isArray(value)?value.map(sortObject):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(k=>[k,sortObject(value[k])])):value;
const sorted=value=>sortObject(value);
const clone=value=>JSON.parse(JSON.stringify(value));
function requireArray(value,name){if(!Array.isArray(value))throw new TypeError(name+" must be an array");}
function canonicalEntities(entities){
 requireArray(entities,"entities");
 return entities.map(e=>{
  if(!e||typeof e.type!=="string"||!e.type)throw new TypeError("each entity requires a type");
  return {type:e.type,attributes:sorted(e.attributes??{})};
 }).sort((a,b)=>stable(a).localeCompare(stable(b)));
}
/** Canonical relational state. Entity IDs are used only to resolve edges and are never encoded. */
export function encodeRelationalObservation(observation){
 if(!observation||typeof observation!=="object")throw new TypeError("observation is required");
 // Canonical predictions are valid future inputs to the same model.
 if(observation.schemaVersion===1&&Array.isArray(observation.entities)&&Array.isArray(observation.relations)&&Array.isArray(observation.constraints)){
  return clone({schemaVersion:1,entities:observation.entities,relations:observation.relations,constraints:observation.constraints,environment:observation.environment??{}});
 }
 const entities=observation.entities??[];
 requireArray(entities,"entities");
 const idToIndex=new Map();
 const canonical=entities.map((e,i)=>{
  if(!e||typeof e.id!=="string"||!e.id||typeof e.type!=="string"||!e.type)throw new TypeError("entities require non-empty id and type");
  if(idToIndex.has(e.id))throw new TypeError("duplicate entity id");
  idToIndex.set(e.id,i);
  return {type:e.type,attributes:sorted(e.attributes??{})};
 });
 const order=canonical.map((e,i)=>({e,i})).sort((a,b)=>stable(a.e).localeCompare(stable(b.e))||a.i-b.i);
 const remap=new Map(order.map((item,index)=>[item.i,index]));
 const normalizedEntities=order.map(x=>x.e);
 const relations=observation.relations??[];requireArray(relations,"relations");
 const normalizedRelations=relations.map(r=>{
  if(!r||typeof r.type!=="string"||!r.type||!idToIndex.has(r.from)||!idToIndex.has(r.to))throw new TypeError("relations require type and valid from/to entity IDs");
  return {type:r.type,from:remap.get(idToIndex.get(r.from)),to:remap.get(idToIndex.get(r.to)),attributes:sorted(r.attributes??{})};
 }).sort((a,b)=>stable(a).localeCompare(stable(b)));
 const constraints=observation.constraints??[];requireArray(constraints,"constraints");
 const normalizedConstraints=constraints.map(c=>{
  if(!c||typeof c.type!=="string"||!c.type)throw new TypeError("constraints require a type");
  return {type:c.type,subject:c.subject==null?null:remap.get(idToIndex.get(c.subject)),attributes:sorted(c.attributes??{})};
 }).sort((a,b)=>stable(a).localeCompare(stable(b)));
 return {schemaVersion:1,entities:normalizedEntities,relations:normalizedRelations,constraints:normalizedConstraints,
  environment:sorted(observation.environment??{})};
}
export function relationalStateKey(observation){return stable(encodeRelationalObservation(observation));}

/** A one-step observation model. It emits only previously observed complete relational observations. */
export class RelationalObservationModel{
 constructor(snapshot=null){
  this.rows=new Map(snapshot?.rows??[]);this.frozen=Boolean(snapshot?.frozen);this.writeCount=snapshot?.writeCount??0;
  this.validation=new Map(snapshot?.validation??[]);
 }
 predict(observation,action){
  if(typeof action!=="string"||!action)throw new TypeError("action is required");
  const key=relationalStateKey(observation)+"|"+action,row=this.rows.get(key);
  if(!row)return {supported:false,observation:null,count:0,confidence:0,validated:false};
  const validation=this.validation.get(key),validated=Boolean(validation&&validation.correctCount>=3&&validation.accuracy>=0.95);
  return {supported:true,observation:clone(row.next),count:row.count,confidence:row.count/(row.count+2),validated};
 }
 learn(before,action,after){
  if(this.frozen)throw new Error("observation model is frozen");
  const key=relationalStateKey(before)+"|"+action,next=encodeRelationalObservation(after),row=this.rows.get(key);
  if(row&&stable(row.next)!==stable(next))throw new Error("conflicting next-observation outcome");
  this.rows.set(key,{next,count:(row?.count??0)+1});this.writeCount++;
  return this.predict(before,action);
 }
 validate(before,action,actualAfter,{evidenceId}={}){
  if(typeof evidenceId!=="string"||!evidenceId)throw new TypeError("validation requires a unique evidenceId");
  const key=relationalStateKey(before)+"|"+action,row=this.rows.get(key);
  if(!row)return {evaluated:false,correct:false,accuracy:0};
  const correct=stable(row.next)===stable(encodeRelationalObservation(actualAfter));
  const old=this.validation.get(key)??{correctCount:0,total:0,evidenceIds:[]};
  if(old.evidenceIds.includes(evidenceId))throw new Error("duplicate validation evidenceId");
  const evidenceIds=[...old.evidenceIds,evidenceId],correctCount=old.correctCount+(correct?1:0),total=old.total+1;
  const next={correctCount,total,accuracy:correctCount/total,evidenceIds};
  this.validation.set(key,next);
  return {evaluated:true,correct,...next};
 }
 canUseForMultiStep(before,action){
  const prediction=this.predict(before,action);
  return prediction.supported&&prediction.validated&&prediction.observation!==null;
 }
 freeze(){this.frozen=true;return this;}
 snapshot(){return {schemaVersion:1,frozen:this.frozen,writeCount:this.writeCount,
  rows:[...this.rows].sort(([a],[b])=>a.localeCompare(b)),validation:[...this.validation].sort(([a],[b])=>a.localeCompare(b))};}
 get size(){return this.rows.size;}
}
export function restoreRelationalObservationModel(snapshot){
 if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.rows)||!Array.isArray(snapshot.validation))throw new TypeError("invalid relational observation model snapshot");
 return new RelationalObservationModel(snapshot);
}
