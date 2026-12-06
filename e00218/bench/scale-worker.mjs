const engineModule = process.env.BRAIN_OS_ENGINE_MODULE ?? "../src/e00218.mjs";
const { runExperiment } = await import(engineModule);

const config = JSON.parse(process.argv[2] ?? "{}");
const started = process.hrtime.bigint();
const memoryBefore = process.memoryUsage();
const result = runExperiment(config);
const elapsedSeconds = Number(process.hrtime.bigint() - started) / 1e9;
const memoryAfter = process.memoryUsage();
const maxRssBytes = process.resourceUsage().maxRSS * 1024;

process.stdout.write(JSON.stringify({
  population: config.population,
  epochs: config.epochs,
  policy: config.policy,
  environment: config.environment,
  seed: config.seed,
  mcSamples: config.mcSamples,
  futureHorizon: config.futureHorizon,
  observations: result.observations,
  meanReward: result.meanReward,
  meanRegret: result.meanRegret,
  acquisitionRate: result.acquisitionRate,
  candidateEvaluations: result.candidateEvaluations,
  elapsedSeconds,
  decisionsPerSecond: result.observations / elapsedSeconds,
  memoryBeforeBytes: memoryBefore.rss,
  memoryAfterBytes: memoryAfter.rss,
  heapUsedBytes: memoryAfter.heapUsed,
  externalBytes: memoryAfter.external,
  peakRssBytes: maxRssBytes,
  node: process.version,
  platform: process.platform,
  arch: process.arch
}));
