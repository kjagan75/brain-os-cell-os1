# EHN-3.3.1 — Separate Evidence Pathways and Common-Mode Analysis

Status: user-approved mathematical revision; isolated development implementation authorised. Scientific validation remains pending.
Branch: `brain-os-ehn-3-homeostasis`.
Parent: EHN-3.3 mathematical model v0.1.
Evidence basis: EHN-3.3 development smoke workflow run #17.

Evidence basis: EHN-3.3 development smoke workflow run #17.

## 1. Decision and objective

Replace the single weighted evidence gate in EHN-3.3 v0.1 with four explicitly separate mechanisms:

1. **Single-channel evidence** — preserve a meaningful signal carried by one afferent.
2. **Multi-channel evidence** — represent support from more than one afferent without treating agreement as proof of independence.
3. **Temporal evidence** — represent meaningful changes and repeated events over time, rather than strength or simultaneity alone.
4. **Common-mode analysis** — identify activity shared across many channels as a separate ambiguity/risk feature.

The first three pathways provide positive evidence. Common-mode analysis is a separate diagnostic/context signal. It must not automatically veto or suppress a response because genuine signals can also be correlated across channels.

The design target remains bounded state and O(N) work per tick for N afferents. EHN-1 response dynamics remain unchanged.

## 2. Preservation and boundaries

This document does not modify or replace:
- EHN-1 frozen reference source;
- EHN-3.1 implementation or its negative validation result;
- EHN-3.2 protocol, results or historical implementation;
- existing EHN-3.3 v0.1 source, tests, smoke runner or mathematical specification.

The v0.1 design and implementation remain available as a historical comparator. This document proposes a new evidence-model revision only. It does not authorise source-code changes, parameter tuning, held-out evaluation, merge or promotion.

The model remains a computational hypothesis, not a claim of biological equivalence, learned semantics or AGI.

## 3. Inputs and shared bounded traces

At tick t, N non-negative normalized afferent activities are observed:

- x_i(t) in [0,1];
- fixed non-negative input weights w_i with sum_i w_i = 1;
- a(t) = sum_i w_i x_i(t);
- I_scale > 0, fixed identically across model comparisons.

Maintain one bounded activity trace per afferent:

z_i(t+1) = lambda_z z_i(t) + (1-lambda_z)x_i(t)

where 0 <= lambda_z < 1 and z_i(0)=0 unless a background-only warm-start is explicitly specified.

All evidence features for tick t are computed from state available at the start of tick t. No future input or spike outcome may be used.

## 4. Pathway A — single-channel evidence

Purpose: remove the structural dependence on the afferent's share of the aggregate input weight.

Define:

S(t) = max_i z_i(t)

S is the strongest individual channel's bounded recent activity. Unlike the v0.1 weighted temporal score T=sum_i w_i z_i, it is not capped at 1/N for one active channel when weights are equal.

Convert it to a bounded pathway score:

G_S(t) = clamp((S(t)-theta_S_low)/(theta_S_high-theta_S_low), 0, 1)

with 0 <= theta_S_low < theta_S_high <= 1.

Interpretation and risk:
- A single-channel meaningful signal can independently produce evidence.
- Persistent noise on one channel can also produce evidence.
- This pathway does not distinguish meaning from noise by itself.
- A dedicated persistent-single-channel-noise test is mandatory.
- The thresholds must be selected on development data and frozen before held-out evaluation.

The max operation is O(N). No learned per-channel semantic label is assumed.

## 5. Pathway B — multi-channel evidence

Purpose: quantify activity supported by channels beyond the strongest channel, while keeping this pathway independent of the single-channel score.

Let i* be an index of a strongest-trace channel. For N >= 2:

M(t) = clamp((sum_i z_i(t) - z_i*(t))/(N-1), 0, 1)

For N=1, M(t)=0.

Add an explicit participation measure:

P(t) = (1/N) sum_i 1[z_i(t) >= theta_P]

where theta_P is a fixed development-calibrated participation threshold.

Define:

G_M(t) = M(t) * clamp(P(t)/P_min, 0, 1)

where 0 < P_min <= 1 is the minimum participating-channel fraction for full participation support.

Interpretation and risk:
- M measures the average trace outside the strongest channel.
- P prevents a diffuse low-level residual alone from being treated as broad participation.
- Neither measure establishes statistical independence, causal relevance or usefulness.
- Synchronous correlated noise can score highly on this pathway.
- Common-mode analysis in Section 7 is therefore reported separately; multi-channel agreement must never be described as proof of independent corroboration.

The sum, max and participation count are all O(N).

## 6. Pathway C — temporal event evidence

Purpose: distinguish changes and repeated events from an unchanging level of activity.

For each channel, retain the previous input x_i_prev(t). Define positive onset activity:

o_i(t) = max(0, x_i(t) - x_i_prev(t))

Aggregate onset activity:

O(t) = (1/N) sum_i o_i(t)

Maintain a bounded onset/repetition trace:

R(t+1) = lambda_R R(t) + (1-lambda_R) O(t)

where 0 <= lambda_R < 1.

Define:

G_T(t) = clamp(R(t)/R_min, 0, 1)

where R_min > 0 is fixed using development data.

This pathway responds to repeated rising events because each onset contributes to R and prior events decay over time. A constant plateau produces onset evidence mainly at its transition, rather than receiving unlimited temporal credit merely for remaining high.

Interpretation and risk:
- This is a deliberately small temporal feature, not a general sequence model.
- Falling edges, pulse intervals, order-sensitive patterns and cross-channel delays are not fully represented in this first revision.
- A repeated noise pulse train can also score highly.
- Test meaningful pulse trains against noise pulse trains with matched amplitude and event rate.
- For analogue inputs, onset sensitivity depends on normalization and noise; the input encoding must be fixed before calibration.

State cost is O(N) for previous inputs plus O(1) for R; update cost is O(N).

## 7. Pathway D — common-mode analysis (separate)

Purpose: identify when much of the activity is shared across channels, so the system can recognise an ambiguity that the multi-channel pathway alone cannot resolve.

Compute unweighted cross-channel mean and mean absolute deviation:

C_mu(t) = (1/N) sum_i x_i(t)

C_dev(t) = (1/N) sum_i |x_i(t)-C_mu(t)|

Define instantaneous common-mode dominance:

K_inst(t) = C_mu(t)/(C_mu(t)+C_dev(t)+epsilon)

where epsilon > 0 is a small fixed numerical stabilizer.

Maintain a bounded persistence trace:

K(t+1) = lambda_K K(t) + (1-lambda_K)K_inst(t)

where 0 <= lambda_K < 1.

K is a common-mode indicator, not a noise probability. High K means the current input is relatively shared and persistent across channels. It does not establish that the input is noise.

**Critical design rule:** K is kept separate from the positive evidence pathways in this revision. It is not multiplied into the gate as an automatic penalty, and it is not used as a hard veto. Such a veto would suppress genuine coordinated signals as well as common-mode noise.

Instead:
- report K alongside G_S, G_M and G_T;
- stratify development results by low/high K;
- test common-mode noise and genuine correlated signals separately;
- only propose a suppressive or learned interpretation of K if an additional source of context, supervision or discriminating temporal structure is specified and validated.

If two inputs have identical observed values and histories but different external meanings, this neuron-only model cannot distinguish them. That is an information limitation, not a parameter-tuning problem.

Common-mode calculations are O(N) time and O(1) additional aggregate state.

## 8. Evidence integration

Keep the three positive pathways separately observable. For a first scalar signal-support gate, use a bounded probabilistic-OR-style combination:

G(t) = 1 - (1-G_S(t))(1-G_M(t))(1-G_T(t))

Thus any one pathway can independently raise G; no pathway is forced to contribute only a fraction of a shared weighted sum. This expression is a bounded engineering combination, **not** a calibrated probability and not an independence claim.

Retain and expose all four raw features (G_S, G_M, G_T, K) in diagnostics. Do not retain only G, because doing so would hide which pathway caused a gate activation.

Known trade-off:
- The OR combination can increase false positives when any pathway is noisy.
- Thresholds and pathway ablations are therefore essential.
- Common-mode K remains an independent diagnostic and must be included in the result tables, not silently folded into G.

No learned-relevance pathway is added. Learned relevance requires a specified teaching/outcome signal and a separate experiment.

## 9. Background and recovery mechanisms

For this revision, preserve the v0.1 separation between slow background estimation B and fast recovery load H. Their equations remain unchanged initially:

If G(t) < tau_G:
  B(t+1) = clamp(B(t) + eta_up max(0,a(t)-B(t))
                          - eta_down max(0,B(t)-a(t)), 0, 1)
Else:
  B(t+1) = B(t)

u(t) = (1-G(t)) max(0,a(t)-B(t)-delta_H)

If u(t) > 0:
  H(t+1) = min(H_max,H(t)+eta_load*u(t))
Else:
  H(t+1) = rho_release*H(t)

I_eff(t) = I_scale * max(0, a(t) - (1-G(t))(B(t)+H(t)))

The EHN-1 membrane, adaptation, threshold, reset and refractory dynamics remain unchanged. The only EHN-1 input is I_eff.

This is a provisional modularity choice: first isolate and evaluate the revised evidence features while holding the background/recovery equations fixed. If tests show these equations interact badly with the new gate, propose that as a separate, explicit revision rather than silently changing several mechanisms at once.

## 10. Deterministic per-tick order

1. Read x_i(t), compute a(t).
2. Compute S(t), M(t), P(t), O(t), C_mu(t), C_dev(t), K_inst(t) from current inputs and start-of-tick traces.
3. Compute G_S(t), G_M(t), G_T(t), K(t), and combined G(t).
4. Compute I_eff(t) using B(t), H(t), G(t).
5. Advance the unchanged EHN-1 core once using I_eff(t).
6. Update z_i(t+1), previous inputs, R(t+1), and K(t+1).
7. Update B(t+1) and H(t+1) using the specified current-tick values.

Specify exact initialization, serialization version and update order in implementation tests if this design is approved. No look-ahead is permitted.

## 11. Complexity and state budget

For N afferents:
- S, M, P, O, C_mu and C_dev: O(N) time;
- per-channel z_i and previous-input updates: O(N) time and O(N) state;
- R and K updates: O(1);
- evidence integration, B and H: O(1);
- total additional compute: O(N) per tick;
- total additional state: O(N).

No pairwise channel matrix, neural network, embedding table, external LLM, database call or large history buffer is introduced into the neuron tick.

Benchmark multiple N values. Report per-neuron/tick runtime and additional bytes per afferent separately from logging and persistence overhead.

## 12. Required development tests and ablations

Use identical input streams and seeds for all compared models. At minimum test:

1. Single-channel weak meaningful pulses.
2. Single-channel persistent noise.
3. Single-channel repeated noise pulses.
4. Independent background noise.
5. Partially correlated noise.
6. Fully correlated common-mode noise.
7. Genuine multi-channel coordinated pulses.
8. Genuine coordinated sustained signal.
9. Matched-rate signal/noise pulse trains.
10. Weak and irregular meaningful signals.
11. Sustained high stimulation followed immediately by weak probes.
12. Mixed signal and changing background.
13. Input channel-count scaling.

Required ablations:
- EHN-1 frozen reference.
- Existing EHN-3.3 v0.1 comparator.
- Revised single-channel pathway only.
- Revised multi-channel pathway only.
- Revised temporal pathway only.
- Single + multi.
- Single + temporal.
- Multi + temporal.
- All three positive pathways.
- All three pathways with common-mode analysis recorded (same response gate as all-three model).
- Background-only and recovery-load-only controls where feasible.

The common-mode analysis must be evaluated both as a diagnostic feature and for its ability to stratify false positives. Do not claim that it improves output behaviour until a separate, predeclared mechanism uses it and an ablation demonstrates benefit.

## 13. Metrics and decision gates

Report by scenario and by seed:
- signal recall/detection rate;
- false-positive rate per background opportunity;
- precision at a declared signal prevalence;
- weak, irregular and single-channel recall;
- correlated-signal recall;
- false positives under independent, partial and fully correlated noise;
- post-stimulation weak-probe recall and first-hit recovery delay;
- response latency;
- firing rate (diagnostic only);
- G_S, G_M, G_T and K distributions for signal and noise windows;
- CPU time per neuron/tick and additional bytes per afferent.

Before held-out evaluation, freeze:
- input encoding and normalization;
- all equations, initial states and parameter ranges;
- development calibration procedure;
- numerical non-inferiority margins for signal and post-stimulation recall;
- maximum false-positive increase;
- minimum required background reduction;
- resource budgets;
- seed split and analysis method.

Do not reuse held-out data for tuning. Do not run held-out evaluation until the design and acceptance thresholds are approved and the development candidate is frozen.

A candidate is not accepted merely because total firing falls. It must preserve meaningful single-channel and coordinated signals while reducing background false positives without unacceptable recovery or resource cost.

## 14. Known limitations and unresolved choices

- S=max_i z_i protects single-channel evidence but also admits persistent single-channel noise.
- Multi-channel participation is not statistical independence; common-mode analysis flags shared activity but cannot infer meaning.
- Onset/repetition evidence is not a general temporal sequence model.
- A repeated noise pattern can resemble a repeated meaningful signal.
- A constant genuine common-mode signal and constant common-mode noise are indistinguishable without additional context or a differing temporal signature.
- The probabilistic-OR-style combination can amplify false positives; it is a bounded heuristic, not a probability.
- The model remains limited to non-negative excitatory inputs.
- No learned semantic relevance, network-level representation formation, biological realism or AGI capability is established.

## 15. Approval requested

Approve or request changes to the following design decisions before implementation:

1. Three independent positive evidence pathways: strongest-channel activity, multi-channel participation, and temporal onset/repetition.
2. A separate common-mode persistence indicator K that is diagnostic only and does not automatically veto signals.
3. A bounded OR-style combination of the three positive pathway scores.
4. Retention of the v0.1 background and recovery equations for the first isolated comparison.
5. O(N) time and O(N) additional state.
6. Development-only calibration and predeclared acceptance margins before any fresh held-out evaluation.

## 16. Approval and implementation record

The user explicitly approved this mathematical revision. That approval authorised an isolated development implementation of the specified pathways, while preserving all earlier implementations and withholding held-out evaluation, merge and promotion approval.

Implementation:
- `src/separate-evidence-neuron.mjs`: independent single-channel, multi-channel and temporal evidence pathways; separate common-mode diagnostic; bounded OR-style evidence integration; unchanged v0.1 background/recovery equations; unchanged EHN-1 response core.
- `test/separate-evidence-neuron.test.mjs`: seven focused tests for pathway behaviour, common-mode separation, bounds, input validation and deterministic state restoration.
- `package.json`: `npm run test:ehn331`.
- `.github/workflows/ehn-3-validation.yml`: adds the EHN-3.3.1 tests after the historical EHN-3.3 v0.1 checks.

Dedicated workflow run #26 completed successfully: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48961345067. Existing EHN-3.1 regression, baseline experiment, EHN-3.2 historical validation, EHN-3.3 v0.1 tests and smoke experiment all passed in this run, followed by the EHN-3.3.1 pathway tests.

This establishes implementation/test execution only. It does not establish scientific benefit, noise discrimination, acceptance against EHN-1, or permission to access held-out data. Coefficients remain provisional. The next step is development-only scenario validation and model comparison, followed by predeclared acceptance margins before any fresh held-out evaluation.
