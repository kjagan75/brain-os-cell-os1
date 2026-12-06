import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const worker = path.join(here, "scale-worker.mjs");

export const SCALE_POPULATIONS = [100, 1000, 10000];
export const SCALE_PROFILE = Object.freeze({
  epochs: 180,
  phaseLength: 60,
  seed: 18029,
  environment: "stationary",
  policy: "selective_risk_aware",
  mcSamples: 4,
  futureHorizon: 8
});

export function validateScaleResults(results) {
  if (!Array.isArray(results) || results.length !== SCALE_POPULATIONS.length) {
    throw new Error("Expected results for 100, 1000 and 10000 cells");
  }
  for (let i = 0; i < SCALE_POPULATIONS.length; i++) {
    const row = results[i];
    const expectedPopulation = SCALE_POPULATIONS[i];
    if (row.population !== expectedPopulation) throw new Error("Unexpected population scale");
    if (row.observations !== row.population * row.epochs) throw new Error("Decision count mismatch");
    for (const key of ["elapsedSeconds", "decisionsPerSecond", "peakRssBytes", "heapUsedBytes", "meanReward", "meanRegret"]) {
      if (!Number.isFinite(row[key]) || row[key] < 0) throw new Error("Invalid " + key + " at population " + row.population);
    }
    if (row.elapsedSeconds <= 0 || row.decisionsPerSecond <= 0 || row.peakRssBytes <= 0) {
      throw new Error("Non-positive performance measurement");
    }
  }
  return true;
}

export function summarizeScaleResults(results) {
  validateScaleResults(results);
  const base = results[0];
  return results.map(row => ({
    ...row,
    populationScale: row.population / base.population,
    runtimeScale: row.elapsedSeconds / base.elapsedSeconds,
    memoryScale: row.peakRssBytes / base.peakRssBytes,
    throughputRelativeTo100: row.decisionsPerSecond / base.decisionsPerSecond
  }));
}

export function runScaleBenchmark(engineModule) {
  const results = [];
  for (const population of SCALE_POPULATIONS) {
    const config = { ...SCALE_PROFILE, population };
    const child = spawnSync(process.execPath, [worker, JSON.stringify(config)], {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      env: engineModule ? { ...process.env, BRAIN_OS_ENGINE_MODULE: engineModule } : process.env
    });
    if (child.error) throw child.error;
    if (child.status !== 0) throw new Error("Scale worker failed at " + population + " cells: " + child.stderr);
    let parsed;
    try { parsed = JSON.parse(child.stdout); }
    catch { throw new Error("Scale worker returned invalid JSON at " + population + " cells: " + child.stdout.slice(0, 1000)); }
    results.push(parsed);
  }
  validateScaleResults(results);
  return {
    experiment: "E002.18.5 memory and CPU optimisation comparison",
    engineModule: engineModule ?? "optimised working tree",
    profile: SCALE_PROFILE,
    populations: SCALE_POPULATIONS,
    measurements: summarizeScaleResults(results)
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = runScaleBenchmark();
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}
