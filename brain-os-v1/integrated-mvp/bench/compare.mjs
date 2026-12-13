import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {BrainOS} from "../src/brain.mjs";
import {createKeyLockWorld} from "../src/keylock-world.mjs";

const seeds=Array.from({length:20},(_,i)=>300+i);
const rows=[];
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
for(const seed of seeds){
  const row={seed};
  for(const policy of ["learned","shortest-path","random"]){
    const dir=mkdtempSync(join(tmpdir(),"brain-os-bench-")),db=join(dir,"brain.sqlite");
    try{
      const brain=new BrainOS(db),first=brain.runEpisode(createKeyLockWorld(seed),{maxSteps:100,policy});
      row[policy]={success:first.success,steps:first.steps,informationGain:first.totalInformationGain};
      if(policy==="learned"){
        brain.close();
        const restarted=new BrainOS(db),second=restarted.runEpisode(createKeyLockWorld(seed),{maxSteps:100,episode:2,policy:"learned"});
        row.learned.restart={success:second.success,steps:second.steps,modelDrivenDecisions:second.modelDrivenDecisions};
        restarted.close();
      }else brain.close();
    }finally{rmSync(dir,{recursive:true,force:true});}
  }
  rows.push(row);
}
const summary={seedCount:seeds.length,meanSteps:{
  learned:mean(rows.map(x=>x.learned.steps)),
  shortestPath:mean(rows.map(x=>x["shortest-path"].steps)),
  random:mean(rows.map(x=>x.random.steps)),
  learnedAfterRestart:mean(rows.map(x=>x.learned.restart.steps))
},successRate:{
  learned:rows.filter(x=>x.learned.success).length/seeds.length,
  shortestPath:rows.filter(x=>x["shortest-path"].success).length/seeds.length,
  random:rows.filter(x=>x.random.success).length/seeds.length,
  learnedAfterRestart:rows.filter(x=>x.learned.restart.success).length/seeds.length
},meanModelDrivenDecisionsAfterRestart:mean(rows.map(x=>x.learned.restart.modelDrivenDecisions))};
const report={experiment:"Key-Lock equal-action-budget policy comparison",layoutSeeds:seeds,actionBudget:100,summary,rows};
console.log(JSON.stringify(report,null,2));
if(summary.successRate.learned!==1||summary.successRate.shortestPath!==1||summary.successRate.learnedAfterRestart!==1)process.exitCode=1;
