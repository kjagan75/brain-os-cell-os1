import { PlasticSynapse } from '../../ehn-1/src/engine.mjs';

const SEEDS = 20;
const STEPS = 2000;
const DELAYS = [1, 4, 8];
const RATES = [0.01, 0.05, 0.1, 0.2];
const BASE = Object.freeze({ weight: 0.1, minWeight: 0, maxWeight: 2, aPlus: 0.12, aMinus: 0.05, traceDecay: 0.8 });
const CANDIDATE = Object.freeze({ ...BASE, aPlus: 0.05, aMinus: 0.05 });

function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function updateCandidate(synapse, pre, post) {
  synapse.preTrace *= synapse.traceDecay;
  synapse.postTrace *= synapse.traceDecay;
  if (pre && post) {
    synapse.preTrace += 1;
    synapse.postTrace += 1;
  } else {
    if (pre) {
      synapse.weight -= synapse.aMinus * synapse.postTrace;
      synapse.preTrace += 1;
    }
    if (post) {
      synapse.weight += synapse.aPlus * synapse.preTrace;
      synapse.postTrace += 1;
    }
  }
  synapse.weight = Math.min(synapse.maxWeight, Math.max(synapse.minWeight, synapse.weight));
  return synapse.weight;
}

function simulate(variant, pattern, delay, rate, seed) {
  const synapse = variant === 'baseline'
    ? new PlasticSynapse('pre', 'post', BASE)
    : { ...CANDIDATE, preTrace: 0, postTrace: 0 };
  const random = seededRandom(seed + 7919);
  const period = 40;
  const offset = seed % period;
  let weightSum = 0, saturated = 0;

  for (let t = 0; t < STEPS; t += 1) {
    let pre = false, post = false;
    if (pattern === 'independent') {
      pre = random() < rate;
      post = random() < rate;
    } else if (pattern === 'correlated') {
      pre = (t - offset) % period === 0;
      post = (t - offset - delay) % period === 0;
    } else {
      post = (t - offset) % period === 0;
      pre = (t - offset - delay) % period === 0;
    }
    const weight = variant === 'baseline'
      ? synapse.update(pre, post)
      : updateCandidate(synapse, pre, post);
    weightSum += weight;
    if (weight === 0 || weight === 2) saturated += 1;
  }

  return {
    variant, pattern, delay, rate, seed,
    finalWeight: synapse.weight,
    meanWeight: weightSum / STEPS,
    saturationFraction: saturated / STEPS
  };
}

export function runStdpHeldoutValidation() {
  const runs = [];
  for (const variant of ['baseline', 'balanced-neutral-coincidence']) {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      for (const rate of RATES) runs.push(simulate(variant, 'independent', null, rate, seed));
      for (const delay of DELAYS) {
        runs.push(simulate(variant, 'correlated', delay, null, seed));
        runs.push(simulate(variant, 'anti-correlated', delay, null, seed));
      }
    }
  }

  const groups = [];
  for (const variant of ['baseline', 'balanced-neutral-coincidence']) {
    for (const rate of RATES) {
      const rows = runs.filter((r) => r.variant === variant && r.pattern === 'independent' && r.rate === rate);
      groups.push({
        variant, pattern: 'independent', rate, delay: null, seeds: rows.length,
        meanFinalWeight: rows.reduce((a, r) => a + r.finalWeight, 0) / rows.length,
        meanWeight: rows.reduce((a, r) => a + r.meanWeight, 0) / rows.length,
        meanSaturationFraction: rows.reduce((a, r) => a + r.saturationFraction, 0) / rows.length
      });
    }
    for (const pattern of ['correlated', 'anti-correlated']) {
      for (const delay of DELAYS) {
        const rows = runs.filter((r) => r.variant === variant && r.pattern === pattern && r.delay === delay);
        groups.push({
          variant, pattern, rate: null, delay, seeds: rows.length,
          meanFinalWeight: rows.reduce((a, r) => a + r.finalWeight, 0) / rows.length,
          meanWeight: rows.reduce((a, r) => a + r.meanWeight, 0) / rows.length,
          meanSaturationFraction: rows.reduce((a, r) => a + r.saturationFraction, 0) / rows.length
        });
      }
    }
  }

  const failures = runs.filter((r) =>
    !Number.isFinite(r.finalWeight) || !Number.isFinite(r.meanWeight) ||
    r.finalWeight < 0 || r.finalWeight > 2
  );
  return { metadata: { seeds: SEEDS, steps: STEPS, rates: RATES, delays: DELAYS }, runs, groups, failures };
}

export function renderStdpHeldoutReport(result) {
  const lines = [
    '# EHN-2 STDP Held-Out Event-Distribution Validation',
    '',
    'Status: second event-distribution validation; baseline and candidate use identical seeds and event schedules.',
    '',
    `- ${result.metadata.seeds} seeds; ${result.metadata.steps} updates per run; ${result.runs.length} runs total.`,
    '- Independent streams are tested at 1%, 5%, 10% and 20% per-channel event rates.',
    '- Correlated and anti-correlated paired streams are tested at delays 1, 4 and 8.',
    '- Candidate is balanced A+=A−=0.05 with neutral coincident-event handling; baseline is unchanged EHN-1.',
    '',
    '| Variant | Pattern | Independent rate | Delay | Seeds | Mean final weight | Mean weight | Mean saturation fraction |',
    '|---|---|---:|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.groups) {
    lines.push(`| ${r.variant} | ${r.pattern} | ${r.rate === null ? '—' : (r.rate * 100).toFixed(0) + '%'} | ${r.delay ?? '—'} | ${r.seeds} | ${r.meanFinalWeight.toFixed(4)} | ${r.meanWeight.toFixed(4)} | ${r.meanSaturationFraction.toFixed(4)} |`);
  }
  lines.push(
    '', '## Validation criteria', '',
    '- Candidate independent-stream mean final weight must remain below baseline at every tested rate.',
    '- Candidate correlated mean final weight must remain above anti-correlated at every tested delay.',
    '- Weights must remain finite and within [0, 2].',
    '- Passing this synthetic held-out distribution is necessary, not sufficient, for integration.'
  );
  return lines.join('\n') + '\n';
}
