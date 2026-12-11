# EHN-2 Relevant-versus-Distractor Association Results

Date: 2026-12-11  
Execution: [BRAIN-OS Core and Experiment Validation run #384](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48900065148)  
Status: 60 matched runs completed; full combined workflow passed.

## Method

- 20 deterministic seeds; 2,000 updates per seed and variant.
- Relevant source fires every 40 steps and precedes the target teaching spike by one step.
- Distractor source fires independently at 5% per step; it has no intentional temporal pairing with the target.
- Static control receives the same events but does not update weights.
- Baseline uses unchanged EHN-1 PlasticSynapse.
- Candidate uses balanced potentiation/depression rates (0.05 each) and neutral coincident-event handling.

## Results

| Variant | Seeds | Mean relevant weight | Mean distractor weight | Mean margin | Margin range | Positive-margin rate |
|---|---:|---:|---:|---:|---:|---:|
| Static | 20 | 0.1000 | 0.1000 | 0.0000 | 0.0000–0.0000 | 0.0% |
| EHN-1 baseline | 20 | 2.0000 | 1.1603 | 0.8397 | 0.4438–1.5048 | 100.0% |
| Balanced-neutral candidate | 20 | 2.0000 | 0.1627 | 1.8373 | 1.6528–1.9789 | 100.0% |

## Interpretation

- The candidate preserved relevant-signal learning: mean relevant weight remained 2.0, matching the EHN-1 baseline.
- It reduced the independent distractor's mean weight from 1.1603 to 0.1627.
- Mean relevant-minus-distractor margin improved from 0.8397 to 1.8373, with positive margin in all 20 seeds.
- The static control remained at zero margin, confirming that the separation depended on learning.
- This is a small controlled synthetic task. It does not establish general causal learning, broad generalisation, biological realism or AGI.

## Decision

The balanced-neutral rule passed the current synthetic task-level gate. It is now eligible to be represented as a reusable EHN-2 candidate synapse rule and subjected to persistence, resource and additional-task checks. EHN-1 remains unchanged; no merge or promotion into the frozen reference is authorised by this result.
