import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(here, "e005.3.4-detector-only-manifest.json"), "utf8"));
const reportPath = path.join(here, "output", "e005.3.4-detector-only-report.json");
const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
const [start, end] = manifest.data.developmentSeeds;
const expectedEpisodes = (end - start + 1) * manifest.data.scenarios.length;

if (report.status !== "development-diagnostic-complete") throw new Error("Report status is incomplete");
if (report.scope.seedRange[0] !== start || report.scope.seedRange[1] !== end) throw new Error("Report seed range mismatch");
if (report.scope.heldOutAcceptanceAccessed !== false) throw new Error("Held-out acceptance boundary violated");
if (report.scope.learningPoliciesExecuted !== false || report.scope.knowledgeRevisionsPossible !== false) {
  throw new Error("Detector-only scope violated");
}
if (report.scope.pairedEpisodes !== expectedEpisodes || report.scope.detectorEpisodeRuns !== expectedEpisodes * 2) {
  throw new Error("Paired episode completeness mismatch");
}
for (const scenario of manifest.data.scenarios) {
  if (!Array.isArray(report.episodeEvidence[scenario])
    || report.episodeEvidence[scenario].length !== manifest.data.episodesPerScenario) {
    throw new Error("Missing or incomplete scenario evidence: " + scenario);
  }
}
for (const [name, gate] of Object.entries(report.gates)) {
  if (typeof gate.passed !== "boolean") throw new Error("Gate status missing: " + name);
}
console.log(JSON.stringify({
  reportValidated: true,
  overallPass: report.overallPass,
  seedRange: report.scope.seedRange,
  pairedEpisodes: report.scope.pairedEpisodes,
  detectorEpisodeRuns: report.scope.detectorEpisodeRuns,
  gates: report.gates
}, null, 2));
