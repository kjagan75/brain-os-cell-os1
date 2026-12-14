import { resolve } from "node:path";
import { Sprint1Agent } from "./agent.mjs";
import { createBootstrapSequence } from "./world.mjs";
import { runGoalRelativeProductionComparison } from "./goal-relative-production-comparison.mjs";

const databasePath=resolve(process.env.BRAIN_OS_SPRINT1_E1_DB??"./brain-os-sprint1-e1.sqlite");
const agent=new Sprint1Agent(databasePath);
let bootstrapped=false;
if(!agent.restore()){
  agent.bootstrap(createBootstrapSequence({seed:41,steps:260}));
  bootstrapped=true;
}
const startedAt=Date.now();
let result;
try{
  result=runGoalRelativeProductionComparison(agent);
}finally{
  agent.close();
}
const elapsedMs=Date.now()-startedAt;
console.log(JSON.stringify({
  sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??null,
  experiment:"SPRINT-1.1.5-E1",
  databasePath,
  bootstrapped,
  elapsedMs,
  result
},null,2));
