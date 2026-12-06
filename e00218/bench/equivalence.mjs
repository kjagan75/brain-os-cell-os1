import { pathToFileURL } from "node:url";
import { runExperiment as optimisedRun } from "../src/e00218.mjs";

const baselinePath=process.env.BRAIN_OS_BASELINE_MODULE;
if(!baselinePath)throw new Error("BRAIN_OS_BASELINE_MODULE must point to the exact baseline source");
const {runExperiment:baselineRun}=await import(pathToFileURL(baselinePath).href);
const policies=["random","fixed_exploration","ucb","selective_acquisition","selective_no_opportunity_cost","selective_risk_aware","adaptive_horizon_only","adaptive_risk_only","adaptive_acquisition"];
const environments=["stationary","context_shift","high_noise"];
let comparisons=0;
for(const environment of environments)for(const policy of policies){
 const config={population:16,epochs:180,phaseLength:60,seed:18029,environment,policy,mcSamples:8,futureHorizon:8};
 const baseline=baselineRun(config),optimised=optimisedRun(config);
 if(JSON.stringify(baseline)!==JSON.stringify(optimised)){
  throw new Error("Exact output mismatch: "+environment+" / "+policy+"\nBaseline: "+JSON.stringify(baseline)+"\nOptimised: "+JSON.stringify(optimised));
 }
 comparisons++;
}
console.log(JSON.stringify({functionalEquivalence:"exact",comparisons,policies:policies.length,environments:environments.length,population:16,epochs:180,mcSamples:8}));
