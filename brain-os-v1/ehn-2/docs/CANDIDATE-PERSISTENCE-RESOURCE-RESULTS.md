# EHN-2 Candidate Persistence and Resource Results

Date: 2026-12-11  
Execution: [BRAIN-OS Core and Experiment Validation run #421](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48901134999)  
Status: full combined workflow passed; candidate SQLite restart and resource checks passed.

## SQLite persistence

- Candidate state is serialised through inherited `toJSON()`: pre/post IDs, weight bounds, STDP rates, trace decay, and both traces.
- `BalancedNeutralSynapseStore` writes the snapshot to SQLite and reconstructs the same EHN-2 candidate rule after restart.
- The persistence test compares the full restored state and then applies identical subsequent events to the restored and uninterrupted instances; state remains exactly equal.
- This is candidate-synapse persistence, not yet full-network persistence or integration into EHN-1's network snapshot format.

## Update-loop resource probe

Same deterministic pre/post schedules; no SQLite logging in the timed loop.

| Variant | Synapses | Ticks | Updates | Elapsed ms | Microseconds/update |
|---|---:|---:|---:|---:|---:|
| EHN-1 baseline | 10 | 1200 | 12000 | 1.373 | 0.1144 |
| Balanced-neutral candidate | 10 | 1200 | 12000 | 1.509 | 0.1257 |
| EHN-1 baseline | 100 | 1200 | 120000 | 2.291 | 0.0191 |
| Balanced-neutral candidate | 100 | 1200 | 120000 | 2.549 | 0.0212 |
| EHN-1 baseline | 500 | 1200 | 600000 | 5.166 | 0.0086 |
| Balanced-neutral candidate | 500 | 1200 | 600000 | 7.604 | 0.0127 |

All weights remained finite and inside [0, 2]; automated failures: 0.

## Interpretation

- The candidate has the same fixed scalar state fields as the EHN-1 synapse; it adds no per-synapse history buffer or extra learned state.
- Candidate update time was approximately 10% slower at 10 and 100 synapses, and about 47% slower at 500 in this hosted runner.
- Absolute time remained under 8 ms for 600,000 updates on this CI machine. Do not treat this as a home-PC performance promise.
- No reliable heap/memory measurement was made; previous process heap deltas were noisy and non-monotonic.
- SQLite persistence is exact for the candidate synapse, but full network snapshot integration remains unimplemented.

## Next gate

Run a controlled A→B→A association-retention task. Compare whether the candidate can acquire B while retaining/recovering A, against the unchanged EHN-1 baseline. Only after that should a decision be made about keeping the candidate as an optional EHN-2 mechanism. EHN-1 remains frozen.
