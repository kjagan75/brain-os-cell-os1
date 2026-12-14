import { createHash } from "node:crypto";
export const CAPABILITIES=["compute","memory","communication","coordination","maintenance"];
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
export function runE001({population=100,epochs=100,seed=1001}={}){
 if(!Number.isInteger(population)||population<1||!Number.isInteger(epochs)||epochs<1)throw Error("population and epochs must be positive integers");
 const random=rng(seed),genomeHash=createHash("sha256").update("E001-identical-baseline-genome-v1").digest("hex");
 const cells=Array.from({length:population},()=>({energy:1,alive:true}));let scoreTotal=0,energyTotal=0;
 for(let t=0;t<epochs;t++){
  const raw=Array.from({length:5},()=>.2+random()),sum=raw.reduce((a,b)=>a+b,0),demand=raw.map(x=>x/sum),counts=Array(5).fill(0);
  for(const cell of cells){if(!cell.alive)continue;counts[Math.floor(random()*5)]++;cell.energy=Math.min(1.2,cell.energy+.008);}
  const active=Math.max(1,cells.filter(c=>c.alive).length),allocation=counts.map(x=>x/active);
  scoreTotal+=1-allocation.reduce((s,x,i)=>s+Math.abs(x-demand[i]),0)/2;
  energyTotal+=cells.reduce((s,c)=>s+c.energy,0)/population;
 }
 return {experiment:"E001",seed,population,epochs,genomeCount:1,genomeHash,learning:false,communication:false,meanAllocationScore:scoreTotal/epochs,meanEnergy:energyTotal/epochs,survivalRate:cells.filter(c=>c.alive).length/population,capabilities:CAPABILITIES};
}
if(process.argv[1]&&import.meta.url===new URL(`file://${process.argv[1]}`).href)console.log(JSON.stringify(runE001(),null,2));