# BRAIN-OS Core Learning Model v0.1

**Status:** Mathematical architecture proposal for review.  
**Implementation status:** No code changes are authorised by this specification.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Baseline:** Existing world-model experiments on `brain-os-world-model-generalisation`; existing general cognitive engine, E004 memory/retrieval, and task-engine work remain separate preserved workstreams.

## 1. Purpose

Define one small, domain-neutral learning cycle that BRAIN-OS can run on an ordinary CPU:

**observe → represent → predict → act → compare → learn → remember → reuse**

The objective is not to invent another isolated learner. It is to define contracts that connect the already demonstrated online predictors, representation experiments, context memory, action selection, and SQLite persistence.

The model must distinguish:
- learning a predictive relationship from an observed outcome;
- discovering or adapting an internal representation;
- retaining compact learned state and evidence;
- selecting an action using predictions;
- transferring a learned relationship to a new combination or context.

A successful implementation is evidence for the tested capability only. It is not, by itself, evidence of AGI.

## 2. Existing evidence to preserve

The following are existing experimental baselines, not proposed replacements:

1. **End-to-end scalar agent:** a seven-parameter online predictor learns from 240 exploratory transitions, chooses 12 goal-directed actions, reduces goal distance from 0.65 to 0.00391, and restores 252 model updates and 252 compact experience records after SQLite restart. Integrated workflow #268 passed 38 world-model tests, 16 end-to-end checks, and the demo.
2. **Causal composition:** an online additive learner trained on isolated action interventions predicted held-out two-action and three-action combinations with MAE 0.01681 and 0.02105 respectively, across 20 seeds. It used 32 scalar parameters and retained zero observation rows.
3. **Nonlinear interaction:** a separate 12-parameter pairwise residual learner improved held-out pair prediction after a small number of joint outcomes while preserving single-action prediction in the tested synthetic world.
4. **Streaming representation:** incremental covariance statistics learned a compact PCA basis from observations without retaining the observation dataset. The tested basis was materialized after the stream and then frozen for readout fitting.
5. **Context memory:** a bounded context bank sometimes reused previously learned regime-specific predictors, but context creation and selection were imperfect. It remains experimental.
6. **EHN:** the tested dynamic EHN predictor did not beat the simpler online linear baseline. EHN-3 homeostasis and EHN-3.3 evidence pathways remain separate experiments; they are not prerequisites for this learning model.

Keep all original protocols, source, results, and negative findings unchanged.

## 3. Mathematical interface

At time step (t):

- (x_t \in \mathbb{R}^{n}): observation available before acting.
- (a_t \in \mathcal{A}): selected action.
- (y_t=x_{t+1}\in\mathbb{R}^{n}): outcome observed after the action.
- (g_t): explicit task goal or target, when the task has one.
- (c_t): selected memory context, if context memory is enabled.
- (z_t\in\mathbb{R}^{k}): internal representation derived from the observation.

The learner receives (x_t,a_t,y_t), not the hidden transition equation, hidden regime label, or future observation. The environment may know its own generator; the learner must not import it.

The time ordering is mandatory:

1. construct a prediction using only information available before the outcome;
2. choose and execute the action in the environment;
3. receive (y_t);
4. calculate prediction error;
5. update the model and memory;
6. persist the updated state.

No target (y_t), held-out label, or future observation may influence the prediction or action that precedes it.

## 4. Representation layer

A representation function maps observations to a compact internal vector:

[
z_t=\phi_{\psi_t}(x_t)
]

where (psi_t) is the representation state.

The representation interface must be replaceable. The current evidence does **not** justify claiming that one representation learner works for every input domain.

### 4.1 Existing representation candidates

- **Supplied feature basis:** the scalar end-to-end agent uses a fixed polynomial feature family. This is a useful transparent baseline, not autonomous feature invention.
- **Additive state/action basis:** the causal-composition experiment uses a supplied linear factorisation. It demonstrated composition of learned isolated action effects in an additive world.
- **Streaming covariance/PCA:** for multichannel observations, maintain online sufficient statistics. For observation count (m), mean \(\mu_m\), and unnormalised covariance accumulator \(C_m\):

[
\delta_m=x_m-\mu_{m-1}
]
[
\mu_m=\mu_{m-1}+\frac{\delta_m}{m}
]
[
C_m=C_{m-1}+\delta_m(x_m-\mu_m)^T
]

For (m>1), covariance is (S_m=C_m/(m-1)). A bounded eigensolver derives a selected basis from (S_m). The basis-selection rule and retained-variance threshold must be fixed before evaluation.

The existing incremental PCA experiment materializes its basis after the observation stream. It does not yet demonstrate a stable, immediately updated representation on every observation. Do not silently describe it as such.

### 4.2 Representation safeguards

- Fit representation statistics using training observations only.
- Do not use actions, outcomes, hidden states, or held-out data in an observation-only representation stage unless the experiment explicitly defines a supervised representation variant.
- Freeze a representation before fitting a downstream readout when moving coordinates would invalidate that readout.
- If the representation changes online, the downstream predictor must be updated or aligned under a separately tested rule.
- Keep raw observations available as an auditable input; a compact representation must not erase source evidence.

## 5. Predictive world model

The first general-purpose predictor is a compact multi-output model:

[
\hat y_t=W_t\,\varphi(z_t,a_t)
]

where:
- \(\varphi\) is the explicitly versioned predictor feature map;
- (W_t\in\mathbb{R}^{n\times d}) contains learned parameters;
- (d) is the feature count.

The prediction is made before (y_t) is observed.

### 5.1 Prediction error

[
e_t=y_t-\hat y_t
]

A simple per-observation loss is:

[
\ell_t=\frac{1}{n}e_t^Te_t
]

This error measures mismatch on the observed transition. It is not automatically a probability, confidence score, novelty label, or measure of semantic importance.

### 5.2 Online normalized-LMS update

A compact baseline update is:

[
W_{t+1}=W_t+
\eta\frac{e_t\varphi_t^T}
{\epsilon+\varphi_t^T\varphi_t}
]

where (eta\in(0,1]) is the learning rate and (epsilon>0) prevents division by zero.

This is a conventional online adaptive linear predictor. It is included because it is already implemented and has measurable evidence, not because it is claimed to be a novel learning law.

The update occurs only after the actual outcome is observed. Model version, learning rate, feature-map version, update count, and prediction error must be inspectable.

## 6. Compositional and nonlinear learning

The model should first learn reusable individual effects, then test whether combinations can be predicted from those effects.

For an additive world, a factorised feature map can represent:

[
\hat y_t=b+A z_t+B a_t
]

This can compose action effects that were learned separately, provided the underlying world is sufficiently additive and the factorisation is appropriate.

When a predeclared test shows systematic interaction error, add a separate residual component:

[
\hat y_t=W_t\varphi_t+V_t\chi_t
]

where (chi_t) represents a candidate interaction family. Keep the additive base (W_t) frozen while testing the residual learner (V_t), as in the existing pairwise interaction experiment.

Important boundary: the current pairwise experiment supplied the interaction feature family. It showed learning of a supplied interaction, not autonomous discovery of arbitrary new features. Feature proposal and selection remain an open research problem.

Do not add higher-order terms or expand the feature family merely to improve a known benchmark. Require a predeclared hypothesis and a held-out test.

## 7. Prediction-error monitoring and context memory

Prediction error can signal that the current model is no longer explaining observations well. It does not, by itself, identify why the mismatch occurred.

Potential causes include:
- a changed environment or dynamics regime;
- observation noise or a transient disturbance;
- an unsuitable representation;
- an omitted interaction;
- a poor action/outcome association.

A context bank can retain multiple compact predictors and select among them by predictive performance. The existing context-memory experiment provides a candidate design, but its duplicate context creation and imperfect recurrence selection are known limitations.

Therefore v0.1 defines only this contract:

- each context owns a versioned predictor and its compact state;
- candidate predictions are computed before the next outcome;
- context scores are updated only after the outcome;
- the selected context is used for the next prediction;
- context creation is bounded by an explicit memory limit;
- context creation, selection, and reuse are measured independently.

Do not freeze the current context-creation threshold or selection equation as the final model. It requires a separate mathematical review and controlled comparison before adoption.

## 8. Action selection

For a one-step goal-directed task, score each permitted action using its predicted outcome:

[
a_t^*=\arg\min_{a\in\mathcal A}
\left[
(\hat y(x_t,a)-g_t)^TQ(\hat y(x_t,a)-g_t)
+\lambda\,c(a)
\right]
]

where:
- (Q\succeq0) weights the goal dimensions;
- (c(a)) is a declared action cost;
- (lambda\ge0) controls the cost trade-off.

For a scalar goal, this reduces to choosing the candidate action whose predicted next state is closest to the target, as in the existing end-to-end agent.

This is a one-step model-based policy, not multi-step planning or a learned value function. Competing goals require an explicit goal-priority or utility contract; the learner must not invent user priorities.

## 9. Memory and persistence

Separate three kinds of state:

1. **Predictive state:** representation parameters/statistics, predictor weights, residual heads, update counts, feature-map versions, and any active context identifiers.
2. **Experience evidence:** compact records of observations, actions, pre-outcome predictions, outcomes, errors, timestamps/sequence identifiers, and provenance. Experience records are evidence, not automatically trusted semantic facts.
3. **Reusable knowledge:** validated relationships, context associations, task outcomes, and provenance-bearing knowledge records exposed through the existing BRAIN-OS memory/retrieval interfaces.

Persistence requirements:
- preserve the existing E004.1P SQLite knowledge store and E004.2B associative retrieval; do not create a competing production knowledge database;
- retain the current world-model SQLite implementation as an experimental harness until an explicit integration step replaces its adapter;
- save model state and the corresponding update/evidence boundary atomically;
- on restart, restore the same model version, predictions, update count, and knowledge;
- never silently overwrite conflicting knowledge; preserve provenance and confidence/status distinctions;
- avoid requiring full observation replay for ordinary continuation when sufficient learned state is available.

The storage adapter is an integration boundary. This specification does not authorise a storage migration or a second production memory system.

## 10. Stability, homeostasis, and learning are separate

- **Homeostasis** regulates operating range or activity.
- **Adaptation** changes response to recent input or environmental change.
- **Learning** updates predictive or relational knowledge from outcomes.
- **Memory** retains learned state and evidence.
- **Prediction** uses current learned state to anticipate outcomes.

Do not use a firing-rate reduction as evidence of learning. EHN can later provide an optional signal-processing component, but the core learning cycle must work and be measured independently of EHN.

## 11. Resource constraints

The design target is an ordinary home computer CPU, not a datacentre or mandatory LLM.

For the first multi-variable increment:
- bounded observation dimension and action count;
- bounded representation rank and feature count;
- bounded number of contexts;
- online updates with work proportional to the active feature count;
- compact model state; no mandatory replay buffer;
- SQLite persistence;
- no LLM/Qwen in the prediction, learning, or action-selection path.

Qwen may remain an optional external acquisition or language-interface capability under the existing BRAIN-OS provider boundary. It must not supply the answer that the core learner is being evaluated on.

## 12. What v0.1 does not claim

This model does not yet establish:
- autonomous invention of arbitrary representations;
- general semantic understanding;
- robust causal discovery in open environments;
- multi-step planning under uncertainty;
- calibrated predictive confidence;
- reliable continual learning without forgetting;
- language understanding or translation without acquired language evidence;
- AGI.

These are future research questions, not assumptions embedded in the model.

## 13. Mathematical review checklist

Before implementation, review and approve:

1. Whether the representation interface and its training boundaries are mathematically consistent.
2. Whether the normalized-LMS update is appropriate for the selected multi-variable feature scaling and target dimensions.
3. Whether additive and residual learning remain identifiable and avoid double-counting.
4. Whether prediction-error monitoring can distinguish persistent model failure from noise without leaking outcomes into prior predictions.
5. Whether context creation/selection is stable under recurrence, duplicate regimes, gradual drift, and memory limits.
6. Whether action scoring handles competing goals without hiding priority assumptions.
7. Whether persistence captures all state required for exact continuation.
8. Whether the chosen resource bounds are measured on a normal CPU.

No neuron-code changes, model implementation, held-out evaluation, tuning, merge, or promotion are part of this mathematical proposal.
