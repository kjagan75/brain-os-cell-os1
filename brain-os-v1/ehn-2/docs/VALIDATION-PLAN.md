# EHN-2 Validation Plan

## Goal

Establish a reproducible mathematical and behavioural contract for EHN-1, without modifying it, then use that contract to evaluate the smallest justified EHN-2 improvement.

## Phase 1 — frozen reference validation

| ID | Test | Required evidence |
|---|---|---|
| V1 | Neuron recurrence | Exact expected potential and adaptation after each step |
| V2 | Threshold and reset | Below-threshold does not spike; threshold crossing resets |
| V3 | Refractory timing | Exact number of suppressed updates |
| V4 | Bounded-input behaviour | Finite bounded state under explicitly bounded current |
| V5 | STDP timing | Exact causal, anti-causal and coincident update amounts |
| V6 | Trace interval | Quantified decay with event separation |
| V7 | Weight clipping | Lower and upper bounds under repeated updates |
| V8 | Frozen inference | Weights and traces unchanged with learning disabled |
| V9 | Transmission timing | Prior-step spikes drive current on the next step |
| V10 | Persistence | State and predictions match after SQLite restore |

## Phase 2 — sensitivity and operating envelope

Run a deterministic one-factor parameter grid first; later baseline comparisons use multiple independent seeds. Record:
- spike rate and total spikes;
- mean, maximum absolute membrane potential;
- mean and maximum adaptation;
- mean, minimum and maximum synaptic weight;
- weight saturation fraction;
- stimulus-to-spike response and missed/extra spikes where a task defines an expected response;
- CPU time and memory for fixed network sizes.

Parameters to sweep:
- leak (\lambda);
- threshold (\theta);
- adaptation decay (\rho) and increment (\beta);
- refractory steps;
- potentiation/depression rates (A_+, A_-);
- trace decay (\gamma);
- event interval and input amplitude.

First sweep: 30 deterministic cases (three levels for each of ten controls), 2,400 steps per case. Neuron input is a nonnegative pulse train in [0, 2], with initial potential/adaptation 0 and reset potential 0. For this sweep, the positive membrane bound is 40; with maximum adaptation 10 and maximum leak 0.95, the conservative negative bound is −200, so the absolute-potential bound is 200. Synaptic pre/post events use a deterministic phase-offset pulse train. Resource probes cover 10, 100 and 500 neuron-synapse pairs; elapsed time and heap delta are descriptive only. Do not infer universal stability from one finite run or from this envelope.

## Phase 3 — baseline comparison

For each candidate task, compare under the same seeds and train/test splits:
1. fixed weights / no plasticity;
2. simple leaky integrate-and-fire without adaptation;
3. EHN-1 full dynamics and STDP;
4. candidate EHN-2 mechanism;
5. shuffled timing or shuffled reward control where applicable.

Match parameter counts where practical. Include held-out patterns and non-ceiling task difficulty. Report per-seed results, mean, standard deviation and confidence intervals; do not rely on a single best run.

## Phase 4 — candidate selection

Candidate mechanisms are tested one at a time:
- homeostatic firing-rate control;
- inhibitory competition;
- delayed reward-modulated eligibility;
- dendritic/nonlinear input compartments;
- recurrent temporal state.

A candidate is accepted only when it:
- passes unit and persistence tests;
- improves a predeclared held-out metric over EHN-1 and simpler baselines;
- does not cause unacceptable regressions in retention, stability or resource use;
- reproduces across independent seeds;
- has an ablation showing the new mechanism is responsible for the improvement.

## Stop conditions

- If no candidate beats simpler baselines, keep EHN-1 as the baseline and do not add neuron complexity.
- If a task reaches a performance ceiling, redesign the task before interpreting the result.
- If a model is unstable only outside its declared input envelope, document that envelope rather than claiming universal stability.
- Do not use training labels, hidden state, test outcomes or held-out examples to tune the model.

## Agile delivery order

1. Complete Phase 1 exact mathematical tests.
2. Add Phase 2 parameter-sensitivity runner and compact Markdown results.
3. Run matched STDP discrimination with correlated, anti-correlated and independent spike trains.
4. Compare the unchanged baseline with balanced A+/A− and balanced-plus-neutral-coincidence variants on identical seeds and schedules.
5. Accept a candidate only if it reduces independent-stream drift while preserving correlated-versus-anti-correlated discrimination.
6. Validate the candidate on a second held-out event distribution (independent rates 1%, 5%, 10%, 20%) and confirm correlated/anti-correlated separation at multiple delays.
7. If it passes, validate on a task requiring a synapse to discriminate useful from irrelevant input before considering integration; otherwise retain the unchanged baseline.
8. Candidate integration remains blocked until the task-level comparison passes across seeds and a review confirms no retention or resource regression.

The first useful end-to-end result is the Phase 1 test suite; do not wait for all candidate neuron types before producing evidence.
