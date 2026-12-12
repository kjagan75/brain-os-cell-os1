import { PlasticSynapse } from '../../ehn-1/src/engine.mjs';
import { BalancedNeutralPlasticSynapse } from './candidates/balanced-neutral-stdp.mjs';

const SEEDS = 20;
const STEPS_PER_PHASE = 3000;
const PHASES = ['A', 'B', 'A-return'];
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

function makeSynapse(variant, id) {
  if (variant === 'baseline') return new PlasticSynapse(`pre${id}`, 'target', BASE);
  if (variant === 'balanced-neutral-coincidence') {
    return new BalancedNeutralPlasticSynapse(`pre${id}`, 'target', CANDIDATE);
  }
  return { ...BASE, preId: `pre${id}`, postId: 'target', preTrace: 0, postTrace: 0 };
}

function train(variant, seed) {
  const synapses = { A: makeSynapse(variant, 'A'), B: makeSynapse(variant, 'B') };
  const checkpoints = [];
  for (let phaseIndex = 0; phaseIndex < PHASES.length; phaseIndex += 1) {
    const phase = PHASES[phaseIndex];
    const relevantId = phase === 'B' ? 'B' : 'A';
    const distractorId = relevantId === 'A' ? 'B' : 'A';
    const random = seededRandom(seed + 7919 + phaseIndex * 10000);
    const offset = seed % 40;

    for (let t = 0; t < STEPS_PER_PHASE; t += 1) {
      const targetPost = (t - offset - 1) % 40 === 0;
      const relevantPre = (t - offset) % 40 === 0;
      const distractorPre = random() < 0.05;
      if (variant === 'baseline') {
        synapses[relevantId].update(relevantPre, targetPost);
        synapses[distractorId].update(distractorPre, targetPost);
      } else if (variant === 'balanced-neutral-coincidence') {
        synapses[relevantId].update(relevantPre, targetPost);
        synapses[distractorId].update(distractorPre, targetPost);
      }
    }
    checkpoints.push({
      phase,
      weightA: synapses.A.weight,
      weightB: synapses.B.weight,
      margin: phase === 'B' ? synapses.B.weight - synapses.A.weight : synapses.A.weight - synapses.B.weight
    });
  }

  return { variant, seed, checkpoints };
}

export function runAssociationRetention() {
  const runs = [];
  for (const variant of VARIANTS) {
    for (let seed = 1; seed <= SEEDS; seed += 1) runs.push(train(variant, seed));
  }

  const groups = [];
  for (const variant of VARIANTS) {
    const rows = runs.filter((r) => r.variant === variant);
    for (let index = 0; index < PHASES.length; index += 1) {
      const phaseRows = rows.map((r) => r.checkpoints[index]);
      const mean = (key) => phaseRows.reduce((sum, r) => sum + r[key], 0) / phaseRows.length;
      groups.push({
        variant, phase: PHASES[index],
        meanWeightA: mean('weightA'),
        meanWeightB: mean('weightB'),
        meanRelevantMargin: mean('margin'),
        minMargin: Math.min(...phaseRows.map((r) => r.margin)),
        positiveMarginRate: phaseRows.filter((r) => r.margin > 0).length / phaseRows.length
      });
    }
  }

  const candidateRuns = runs.filter((r) => r.variant === 'balanced-neutral-coincidence');
  const retention = candidateRuns.map((r) => r.checkpoints[1].weightA / Math.max(r.checkpoints[0].weightA, 1e-12));
  const bAcquisition = candidateRuns.map((r) => r.checkpoints[1].weightB - r.checkpoints[0].weightB);
  const aRecovery = candidateRuns.map((r) => r.checkpoints[2].weightA - r.checkpoints[1].weightA);
  const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
  const failures = runs.filter((r) => r.checkpoints.some((c) =>
    !Number.isFinite(c.weightA) || !Number.isFinite(c.weightB) ||
    c.weightA < 0 || c.weightA > 2 || c.weightB < 0 || c.weightB > 2
  ));

  return {
    metadata: { seeds: SEEDS, stepsPerPhase: STEPS_PER_PHASE, phases: PHASES },
    runs, groups, failures,
    candidateSummary: {
      meanARetentionFraction: mean(retention),
      meanBAcquisition: mean(bAcquisition),
      meanAReturnRecovery: mean(aRecovery)
    }
  };
}

export function renderAssociationRetentionReport(result) {
  const lines = [
    '# EHN-2 A→B→A Association Retention',
    '',
    'Status: controlled sequential association task; EHN-1 baseline and candidate use identical seeds and event schedules.',
    '',
    `- ${result.metadata.seeds} seeds; ${result.metadata.stepsPerPhase} steps per phase; sequence A → B → A-return.`,
    '- During each phase, the active source is paired with the target at a one-step delay; the other source is independent at 5% per step.',
    '- Synapse state is carried across phases; no reset or replay occurs between A, B and A-return.',
    '- Static control, unchanged EHN-1 and balanced-neutral candidate are compared.',
    '',
    '| Variant | Phase | Mean A weight | Mean B weight | Mean relevant margin | Minimum margin | Positive-margin rate |',
    '|---|---|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.groups) {
    lines.push(`| ${r.variant} | ${r.phase} | ${r.meanWeightA.toFixed(4)} | ${r.meanWeightB.toFixed(4)} | ${r.meanRelevantMargin.toFixed(4)} | ${r.minMargin.toFixed(4)} | ${(r.positiveMarginRate * 100).toFixed(1)}% |`);
  }
  lines.push(
    '', '## Candidate retention summary', '',
    `- Mean A retention fraction after learning B: ${result.candidateSummary.meanARetentionFraction.toFixed(4)}.`,
    `- Mean B acquisition during phase B: ${result.candidateSummary.meanBAcquisition.toFixed(4)}.`,
    `- Mean A recovery from B phase to A-return: ${result.candidateSummary.meanAReturnRecovery.toFixed(4)}.`,
    '', '## Interpretation boundary', '',
    '- This is a small synthetic two-association retention test, not broad continual learning.',
    '- Positive relevant margin in each phase means the currently paired source is stronger than the independent source.',
    '- No phase resets or replay are used; both synapses persist across the full sequence.',
    '- Candidate acceptance still requires no unacceptable resource or persistence regression and further task coverage.'
  );
  return lines.join('\n') + '\n';
}
