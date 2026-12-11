import { PlasticSynapse } from '../../ehn-1/src/engine.mjs';

const SEEDS = 20;
const STEPS = 2000;
const BASE = Object.freeze({ weight: 0.1, minWeight: 0, maxWeight: 2, aPlus: 0.12, aMinus: 0.05, traceDecay: 0.8 });
const CANDIDATE = Object.freeze({ ...BASE, aPlus: 0.05, aMinus: 0.05 });
const VARIANTS = ['static', 'baseline', 'balanced-neutral-coincidence'];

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
}

function makeSynapse(variant) {
  if (variant === 'baseline') return new PlasticSynapse('pre', 'post', BASE);
  const config = variant === 'static' ? BASE : CANDIDATE;
  return { ...config, preTrace: 0, postTrace: 0 };
}

function train(variant, seed) {
  const relevant = makeSynapse(variant);
  const distractor = makeSynapse(variant);
  const random = seededRandom(seed + 7919);
  const offset = seed % 40;

  for (let t = 0; t < STEPS; t += 1) {
    const relevantPre = (t - offset) % 40 === 0;
    const targetPost = (t - offset - 1) % 40 === 0;
    const distractorPre = random() < 0.05;

    if (variant === 'baseline') {
      relevant.update(relevantPre, targetPost);
      distractor.update(distractorPre, targetPost);
    } else if (variant === 'balanced-neutral-coincidence') {
      updateCandidate(relevant, relevantPre, targetPost);
      updateCandidate(distractor, distractorPre, targetPost);
    }
    // Static control intentionally receives the same stream but does not learn.
  }

  return {
    variant, seed,
    relevantWeight: relevant.weight,
    distractorWeight: distractor.weight,
    margin: relevant.weight - distractor.weight
  };
}

export function runAssociationDiscrimination() {
  const runs = [];
  for (const variant of VARIANTS) {
    for (let seed = 1; seed <= SEEDS; seed += 1) runs.push(train(variant, seed));
  }
  const groups = VARIANTS.map((variant) => {
    const rows = runs.filter((r) => r.variant === variant);
    const mean = (key) => rows.reduce((sum, r) => sum + r[key], 0) / rows.length;
    return {
      variant, seeds: rows.length,
      meanRelevantWeight: mean('relevantWeight'),
      meanDistractorWeight: mean('distractorWeight'),
      meanMargin: mean('margin'),
      minMargin: Math.min(...rows.map((r) => r.margin)),
      maxMargin: Math.max(...rows.map((r) => r.margin)),
      positiveMarginRate: rows.filter((r) => r.margin > 0).length / rows.length
    };
  });
  const failures = runs.filter((r) =>
    !Number.isFinite(r.margin) || r.relevantWeight < 0 || r.relevantWeight > 2 ||
    r.distractorWeight < 0 || r.distractorWeight > 2
  );
  return { metadata: { seeds: SEEDS, steps: STEPS, distractorRate: 0.05 }, runs, groups, failures };
}

export function renderAssociationReport(result) {
  const lines = [
    '# EHN-2 Relevant-versus-Distractor Association Task',
    '',
    'Status: small controlled synaptic discrimination task; all variants receive the same inputs and target events.',
    '',
    `- ${result.metadata.seeds} seeds; ${result.metadata.steps} updates per seed and variant.`,
    '- Relevant source fires periodically and precedes the target teaching spike by one step.',
    '- Distractor source fires independently at 5% per step; it has no intentional temporal pairing with the target.',
    '- Static control receives the same events but does not update weights.',
    '- Baseline uses unchanged EHN-1 PlasticSynapse; candidate uses balanced rates and neutral coincident-event handling.',
    '',
    '| Variant | Seeds | Mean relevant weight | Mean distractor weight | Mean margin | Margin range | Positive-margin rate |',
    '|---|---:|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.groups) {
    lines.push(`| ${r.variant} | ${r.seeds} | ${r.meanRelevantWeight.toFixed(4)} | ${r.meanDistractorWeight.toFixed(4)} | ${r.meanMargin.toFixed(4)} | ${r.minMargin.toFixed(4)}–${r.maxMargin.toFixed(4)} | ${(r.positiveMarginRate * 100).toFixed(1)}% |`);
  }
  lines.push(
    '', '## Interpretation boundary', '',
    '- This is a deliberately small synthetic association task, not general learning or causal discovery.',
    '- A positive margin means the relevant synapse is stronger than the irrelevant one after training.',
    '- Candidate acceptance requires a positive margin across seeds and a material improvement over baseline without reducing relevant-signal learning.',
    '- EHN-1 remains unchanged.'
  );
  return lines.join('\n') + '\n';
}
