import { PlasticSynapse } from '../../ehn-1/src/engine.mjs';

const SEEDS = 20;
const STEPS = 2000;
const DELAYS = [1, 2, 4, 8, 16];
const DEFAULTS = Object.freeze({ weight: 0.1, minWeight: 0, maxWeight: 2, aPlus: 0.12, aMinus: 0.05, traceDecay: 0.8 });

function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function simulate(pattern, delay, seed) {
  const synapse = new PlasticSynapse('pre', 'post', DEFAULTS);
  const random = seededRandom(seed + 7919);
  let weightSum = 0, saturated = 0, minWeight = Infinity, maxWeight = -Infinity;
  const period = 40;
  const offset = seed % period;

  for (let t = 0; t < STEPS; t += 1) {
    let pre = false, post = false;
    if (pattern === 'correlated') {
      pre = (t - offset) % period === 0;
      post = (t - offset - delay) % period === 0;
    } else if (pattern === 'anti-correlated') {
      post = (t - offset) % period === 0;
      pre = (t - offset - delay) % period === 0;
    } else {
      pre = random() < 0.05;
      post = random() < 0.05;
    }
    const weight = synapse.update(pre, post);
    weightSum += weight;
    minWeight = Math.min(minWeight, weight);
    maxWeight = Math.max(maxWeight, weight);
    if (weight === synapse.minWeight || weight === synapse.maxWeight) saturated += 1;
  }

  return {
    pattern, delay, seed, finalWeight: synapse.weight,
    meanWeight: weightSum / STEPS, minWeight, maxWeight,
    saturationFraction: saturated / STEPS,
    netWeightChange: synapse.weight - DEFAULTS.weight
  };
}

export function runStdpDiscrimination() {
  const runs = [];
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    for (const delay of DELAYS) {
      runs.push(simulate('correlated', delay, seed));
      runs.push(simulate('anti-correlated', delay, seed));
    }
    runs.push(simulate('independent', null, seed));
  }

  const groups = [];
  for (const pattern of ['correlated', 'anti-correlated', 'independent']) {
    const delays = pattern === 'independent' ? [null] : DELAYS;
    for (const delay of delays) {
      const rows = runs.filter((r) => r.pattern === pattern && r.delay === delay);
      const mean = (key) => rows.reduce((sum, r) => sum + r[key], 0) / rows.length;
      groups.push({
        pattern, delay, seeds: rows.length,
        meanFinalWeight: mean('finalWeight'),
        meanWeight: mean('meanWeight'),
        meanSaturationFraction: mean('saturationFraction'),
        meanNetWeightChange: mean('netWeightChange'),
        minFinalWeight: Math.min(...rows.map((r) => r.finalWeight)),
        maxFinalWeight: Math.max(...rows.map((r) => r.finalWeight))
      });
    }
  }

  const failures = runs.filter((r) =>
    !Number.isFinite(r.finalWeight) || !Number.isFinite(r.meanWeight) ||
    r.finalWeight < DEFAULTS.minWeight || r.finalWeight > DEFAULTS.maxWeight
  );
  return { metadata: { seeds: SEEDS, steps: STEPS, delays: DELAYS, defaults: DEFAULTS }, runs, groups, failures };
}

export function renderStdpReport(result) {
  const lines = [
    '# EHN-2 STDP Discrimination Experiment',
    '',
    'Status: deterministic matched timing experiment; EHN-1 PlasticSynapse is used unchanged.',
    '',
    `- ${result.metadata.seeds} deterministic seeds; ${result.metadata.steps} updates per run.`,
    '- Correlated: presynaptic event precedes postsynaptic event by the listed delay; anti-correlated reverses the order.',
    '- Independent: independent seeded Bernoulli spike trains at 5% per channel; delay does not apply.',
    '- Every run starts from the same weight and STDP parameters; no labels or held-out information are used.',
    '',
    '| Pattern | Delay (steps) | Seeds | Mean final weight | Mean weight | Mean saturation fraction | Mean net change | Final-weight range |',
    '|---|---:|---:|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.groups) {
    lines.push(`| ${r.pattern} | ${r.delay ?? '—'} | ${r.seeds} | ${r.meanFinalWeight.toFixed(4)} | ${r.meanWeight.toFixed(4)} | ${r.meanSaturationFraction.toFixed(4)} | ${r.meanNetWeightChange.toFixed(4)} | ${r.minFinalWeight.toFixed(4)}–${r.maxFinalWeight.toFixed(4)} |`);
  }
  lines.push(
    '', '## Interpretation boundary', '',
    '- Weight clipping is expected; saturation is not automatically a failure. The key question is whether timing classes remain separable before and after repeated exposure.',
    '- Independent streams are a negative-control pattern, not a proof of biological independence or a universal null model.',
    '- This experiment measures the current pair-trace STDP rule only. It does not add a new mechanism or change EHN-1.',
    '- Any candidate stabilisation must be tested against the same schedules and seeds and must preserve correlated-versus-anti-correlated discrimination.'
  );
  return lines.join('\n') + '\n';
}
