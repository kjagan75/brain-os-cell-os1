import { PlasticSynapse } from '../../ehn-1/src/engine.mjs';

const SEEDS = 20;
const STEPS = 2000;
const DELAYS = [1, 2, 4, 8, 16];
const BASE = Object.freeze({ weight: 0.1, minWeight: 0, maxWeight: 2, aPlus: 0.12, aMinus: 0.05, traceDecay: 0.8 });
const BALANCED = Object.freeze({ ...BASE, aPlus: 0.05, aMinus: 0.05 });
const VARIANTS = ['baseline', 'balanced-rates', 'balanced-neutral-coincidence'];

function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function eventAt(pattern, t, delay, seed, random) {
  const period = 40;
  const offset = seed % period;
  if (pattern === 'correlated') {
    return { pre: (t - offset) % period === 0, post: (t - offset - delay) % period === 0 };
  }
  if (pattern === 'anti-correlated') {
    return { post: (t - offset) % period === 0, pre: (t - offset - delay) % period === 0 };
  }
  return { pre: random() < 0.05, post: random() < 0.05 };
}

function makeVariant(name) {
  if (name === 'baseline') return new PlasticSynapse('pre', 'post', BASE);
  if (name === 'balanced-rates') return new PlasticSynapse('pre', 'post', BALANCED);
  return { ...BALANCED, preTrace: 0, postTrace: 0 };
}

function updateNeutralCoincidence(synapse, pre, post) {
  synapse.preTrace *= synapse.traceDecay;
  synapse.postTrace *= synapse.traceDecay;
  if (pre && post) {
    // Preserve both traces, but do not assign an arbitrary causal direction to a tie.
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

function simulate(variant, pattern, delay, seed) {
  const synapse = makeVariant(variant);
  const random = seededRandom(seed + 7919);
  let weightSum = 0, saturated = 0;
  for (let t = 0; t < STEPS; t += 1) {
    const { pre, post } = eventAt(pattern, t, delay ?? 0, seed, random);
    const weight = variant === 'balanced-neutral-coincidence'
      ? updateNeutralCoincidence(synapse, pre, post)
      : synapse.update(pre, post);
    weightSum += weight;
    if (weight === synapse.minWeight || weight === synapse.maxWeight) saturated += 1;
  }
  return {
    variant, pattern, delay, seed, finalWeight: synapse.weight,
    meanWeight: weightSum / STEPS, saturationFraction: saturated / STEPS
  };
}

export function runStdpCandidateComparison() {
  const runs = [];
  for (const variant of VARIANTS) {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      for (const delay of DELAYS) {
        runs.push(simulate(variant, 'correlated', delay, seed));
        runs.push(simulate(variant, 'anti-correlated', delay, seed));
      }
      runs.push(simulate(variant, 'independent', null, seed));
    }
  }

  const groups = [];
  for (const variant of VARIANTS) {
    for (const pattern of ['correlated', 'anti-correlated', 'independent']) {
      const delays = pattern === 'independent' ? [null] : DELAYS;
      for (const delay of delays) {
        const rows = runs.filter((r) => r.variant === variant && r.pattern === pattern && r.delay === delay);
        const mean = (key) => rows.reduce((sum, r) => sum + r[key], 0) / rows.length;
        groups.push({
          variant, pattern, delay, seeds: rows.length,
          meanFinalWeight: mean('finalWeight'),
          meanWeight: mean('meanWeight'),
          meanSaturationFraction: mean('saturationFraction')
        });
      }
    }
  }

  const failures = runs.filter((r) =>
    !Number.isFinite(r.finalWeight) || !Number.isFinite(r.meanWeight) ||
    r.finalWeight < 0 || r.finalWeight > 2
  );
  return { metadata: { seeds: SEEDS, steps: STEPS, delays: DELAYS, variants: VARIANTS }, runs, groups, failures };
}

export function renderStdpCandidateReport(result) {
  const lines = [
    '# EHN-2 STDP Candidate Comparison',
    '',
    'Status: matched candidate experiment; all variants use identical event schedules and seeds.',
    '',
    `- ${result.metadata.seeds} seeds; ${result.metadata.steps} updates per run; ${result.runs.length} runs total.`,
    '- Baseline is unchanged EHN-1 PlasticSynapse.',
    '- Balanced rates changes A+ and A− to 0.05 but preserves EHN-1 coincident-event ordering.',
    '- Balanced-neutral-coincidence uses equal rates and makes simultaneous pre/post events update traces without changing weight.',
    '',
    '| Variant | Pattern | Delay | Seeds | Mean final weight | Mean weight | Mean saturation fraction |',
    '|---|---|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.groups) {
    lines.push(`| ${r.variant} | ${r.pattern} | ${r.delay ?? '—'} | ${r.seeds} | ${r.meanFinalWeight.toFixed(4)} | ${r.meanWeight.toFixed(4)} | ${r.meanSaturationFraction.toFixed(4)} |`);
  }
  lines.push(
    '', '## Acceptance criteria', '',
    '- Reduce independent-stream potentiation relative to the unchanged baseline.',
    '- Preserve positive correlated and negative anti-correlated learning at matched delays.',
    '- Keep all weights finite and inside [0, 2].',
    '- This is an EHN-2 candidate comparison only. No candidate is promoted by this report alone.'
  );
  return lines.join('\n') + '\n';
}
