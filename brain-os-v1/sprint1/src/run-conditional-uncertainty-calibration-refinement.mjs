import { resolve } from "node:path";
import { Sprint1Agent } from "./agent.mjs";
import { createBootstrapSequence } from "./world.mjs";
import { runConditionalUncertaintyCalibrationRefinement } from "./conditional-uncertainty-calibration-refinement.mjs";

const databasePath = resolve(process.env.BRAIN_OS_SPRINT1_E121_DB ?? "./brain-os-sprint1-e121.sqlite");
const agent = new Sprint1Agent(databasePath);
let bootstrapped = false;
if (!agent.restore()) {
  agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 300 }));
  bootstrapped = true;
}
const startedAt = Date.now();
let result;
try {
  result = runConditionalUncertaintyCalibrationRefinement(agent);
} finally {
  agent.close();
}
console.log(JSON.stringify({
  sourceCommit: process.env.BRAIN_OS_SOURCE_COMMIT ?? null,
  experiment: "SPRINT-1.1.5-E1.2.1",
  databasePath,
  bootstrapped,
  elapsedMs: Date.now() - startedAt,
  result
}, null, 2));
