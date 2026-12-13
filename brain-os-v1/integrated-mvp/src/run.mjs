import { resolve } from "node:path";
import { BrainOS } from "./brain.mjs";
import { createKeyLockWorld } from "./keylock-world.mjs";

const seed=Number(process.env.BRAIN_OS_SEED??42);
const databasePath=resolve(process.env.BRAIN_OS_DB??"./brain-os-integrated.sqlite");
const brain=new BrainOS(databasePath);
const result=brain.runEpisode(createKeyLockWorld(seed),{episode:brain.episode+1,maxSteps:100});
const report={experiment:"BRAIN-OS integrated Key-Lock MVP",seed,databasePath,
  success:result.success,steps:result.steps,hasKey:result.hasKey,finalPosition:result.position,
  discoveredCells:result.discoveredCells,learnedTransitions:result.learnedTransitions,
  persistedExperiences:brain.experienceCount,
  decisionTrace:result.trace.map(x=>({step:x.step,action:x.decision.action,reason:x.decision.reason,
    uncertainty:x.decision.uncertainty,position:x.position,hasKey:x.hasKey,
    predictionSupported:x.learned.prediction.supported,predictionCorrect:x.learned.predictionCorrect}))};
brain.close();
console.log(JSON.stringify(report,null,2));
if(!result.success)process.exitCode=1;
