import { PlasticSynapse } from '../../ehn-1/src/engine.mjs';
import { BalancedNeutralPlasticSynapse } from './candidates/balanced-neutral-stdp.mjs';

const SIZES = [10, 100, 500];
const TICKS = 1200;

function measure(variant, size) {
  const synapses = Array.from({ length: size }, (_, i) =>
    variant === 'baseline'
      ? new PlasticSynapse(`pre${i}`, `post${i}`)
      : new BalancedNeutralPlasticSynapse(`pre${i}`, `post${i}`));
  const start = process.hrtime.bigint();
  for (let t = 0; t < TICKS; t += 1) {
    for (let i = 0; i < size; i += 1) {
      const pre = (t + i) % 19 === 0;
      const post = (t + i + 3) % 23 === 0;
      synapses[i].update(pre, post);
    }
  }
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  const invalid = synapses.filter((s) =>
    !Number.isFinite(s.weight) || s.weight < s.minWeight || s.weight > s.maxWeight
  ).length;
  return {
    variant, synapses: size, ticks: TICKS, updates: size * TICKS,
    elapsedMs: Number(elapsedMs.toFixed(3)),
    microsecondsPerUpdate: Number((elapsedMs * 1000 / (size * TICKS)).toFixed(4)),
    invalid
  };
}

export function runCandidateResourceProbe() {
  const rows = SIZES.flatMap((size) => ['baseline', 'balanced-neutral-candidate'].map((variant) => {
    const result = measure(variant === 'baseline' ? 'baseline' : 'candidate', size);
    return { ...result, variant };
  }));
  return { metadata: { sizes: SIZES, ticks: TICKS }, rows, failures: rows.filter((r) => r.invalid > 0) };
}

export function renderCandidateResourceReport(result) {
  const lines = [
    '# EHN-2 Candidate Synapse Resource Probe',
    '',
    'Status: local-operation microbenchmark; no SQLite logging in the timed loop.',
    '',
    `- Fixed state per synapse; sizes ${result.metadata.sizes.join(', ')}; ${result.metadata.ticks} ticks each.`,
    '- Baseline is unchanged EHN-1 PlasticSynapse; candidate is BalancedNeutralPlasticSynapse.',
    '- Same deterministic pre/post event schedule is used for both.',
    '- This measures update-loop runtime only. It is not a full-network throughput or memory benchmark.',
    '',
    '| Variant | Synapses | Ticks | Updates | Elapsed ms | Microseconds/update | Invalid weights |',
    '|---|---:|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.rows) {
    lines.push(`| ${r.variant} | ${r.synapses} | ${r.ticks} | ${r.updates} | ${r.elapsedMs} | ${r.microsecondsPerUpdate} | ${r.invalid} |`);
  }
  lines.push('', `Automated resource/invariant failures: **${result.failures.length}**.`, '');
  return lines.join('\n');
}
