import {createKeyLockWorld} from "./keylock-world.mjs";
const signature=world=>JSON.stringify(world.layout);
function take(count,start,used){
 const layouts=[];let seed=start,attempts=0;
 while(layouts.length<count&&attempts<200000){
  const world=createKeyLockWorld(seed++),key=signature(world);
  if(!used.has(key)){used.add(key);layouts.push({seed:world.seed,signature:key,layout:world.layout});}
  attempts++;
 }
 if(layouts.length!==count)throw new Error("insufficient unique Key-Lock layouts");
 return layouts;
}
export function createDisjointLayoutPartitions({testStart=5000}={}){
 const used=new Set();
 const training=take(100,1000,used),validation=take(30,2000,used),test=take(50,testStart,used);
 const all=[...training,...validation,...test];
 if(new Set(all.map(x=>x.signature)).size!==180)throw new Error("partition signatures overlap");
 return {training,validation,test,uniqueSignatures:used.size};
}
