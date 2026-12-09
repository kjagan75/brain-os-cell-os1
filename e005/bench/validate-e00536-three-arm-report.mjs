import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.join(here,"e005.3.6-three-arm-manifest.json"),"utf8"));
const reportPath=path.join(here,"output","e005.3.6-three-arm-58000-58019.json");
const report=JSON.parse(fs.readFileSync(reportPath,"utf8"));
const [start,end]=manifest.data.developmentSeeds;
if(report.status!=="development-diagnostic-complete") throw new Error("Report is incomplete");
if(report.scope.seedRange[0]!==start||report.scope.seedRange[1]!==end) throw new Error("Seed range mismatch");
if(report.scope.pairedEpisodes!==100||report.scope.detectorEpisodeRuns!==300) throw new Error("Three-arm episode count mismatch");
if(report.scope.heldOutAcceptanceAccessed!==false||report.scope.learningPoliciesExecuted!==false
  ||report.scope.knowledgeRevisionsPossible!==false||report.scope.tuningDuringRun!==false
  ||report.scope.rerunsOrSeedReplacement!==false) throw new Error("Approved scope/guardrail violation");
if(report.provenance.runAttempt!==1) throw new Error("One-shot run attempt must equal 1");
if(report.provenance.priorDetectorCommit!=="0878c56") throw new Error("Prior detector provenance mismatch");
for(const scenario of manifest.data.scenarios){
  if(!Array.isArray(report.episodeEvidence[scenario])||report.episodeEvidence[scenario].length!==20)
    throw new Error("Missing episode evidence for "+scenario);
  for(const episode of report.episodeEvidence[scenario]){
    if(episode.arms.legacy.signals===undefined||episode.arms.priorConfirmed.signals===undefined
      ||episode.arms.sequential.signals===undefined) throw new Error("Missing arm evidence");
  }
}
for(const [name,gate] of Object.entries(report.gates)){
  if(typeof gate.passed!=="boolean") throw new Error("Missing gate status: "+name);
}
console.log(JSON.stringify({reportValidated:true,overallPass:report.overallPass,seedRange:report.scope.seedRange,
  pairedEpisodes:report.scope.pairedEpisodes,detectorEpisodeRuns:report.scope.detectorEpisodeRuns,gates:report.gates},null,2));
