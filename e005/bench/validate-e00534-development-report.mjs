import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const reportPath = process.argv[2];
if (!reportPath) throw new Error("usage: node validate-e00534-development-report.mjs <report-path>");
const report = JSON.parse(await readFile(reportPath, "utf8"));
const firstSeed = Number(process.env.BRAIN_OS_EXPECTED_FIRST_SEED);
const lastSeed = Number(process.env.BRAIN_OS_EXPECTED_LAST_SEED);
const expectedCommit = process.env.BRAIN_OS_SOURCE_COMMIT;

assert.equal(report.status, firstSeed === 9000 ? "smoke-test" : "development-complete");
assert.deepEqual(report.seedRange, [firstSeed, lastSeed], "report seed range mismatch");
assert.equal(report.scenarioCount, 7, "unexpected scenario count");
assert.equal(report.episodesPerScenario, lastSeed - firstSeed + 1, "episode count mismatch");
assert.equal(report.policyCount, 5, "unexpected policy count");
const expectedEpisodes = report.scenarioCount * report.episodesPerScenario * report.policyCount;
assert.equal(report.totalPolicyEpisodes, expectedEpisodes, "total policy episode count mismatch");
assert.equal(report.rawResults?.length, expectedEpisodes, "raw episode results are incomplete");
assert.equal(report.summaries?.length, report.scenarioCount * report.policyCount, "scenario/policy summaries are incomplete");
assert.equal(typeof report.overallPass, "boolean", "overallPass is missing");
assert.equal(typeof report.developmentGates?.reliableContradictionDetectionRecall, "number");
assert.equal(typeof report.developmentGates?.moderateShiftDetectionRecall, "number");
assert.equal(typeof report.developmentGates?.returnToBaselineChangeDetectionRecall, "number");
for (const gate of ["falseRevisionPass", "auditPass", "controlParityPass", "regressionPass"]) {
  assert.equal(typeof report.developmentGates[gate], "boolean", `development gate ${gate} is missing`);
}
if (expectedCommit) assert.equal(report.sourceCommit, expectedCommit, "report source commit mismatch");
process.stdout.write(JSON.stringify({
  reportValidated: true,
  status: report.status,
  seedRange: report.seedRange,
  totalPolicyEpisodes: report.totalPolicyEpisodes,
  overallPass: report.overallPass
}) + "\\n");
