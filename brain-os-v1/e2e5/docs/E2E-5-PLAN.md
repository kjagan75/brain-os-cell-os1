# BRAIN-OS E2E-5 — Active Causal Learning and Mechanism Transfer
## Purpose
Test deliberate intervention selection, directed dependency estimation from intervention outcomes, and reuse of learned mechanisms when one causal relationship changes.
## Setup
- Two observed continuous state variables and two discrete intervention controls.
- Hidden transition equations contain cross-variable dependencies and action effects.
- Learner receives only `{x, action, y}`; no true coefficients or mechanism labels.
- Active policy chooses the least-tested action from a declared 3x3 intervention grid.
- Controls: uniform random actions and passive zero-action observations.
- Environment B changes one structural coefficient; compare warm-start and fresh models after equal adaptation data.
## Protocol
20 independent seeds; 600 causal-learning transitions; 200 held-out transitions; 60 transfer-adaptation transitions. Report causal coefficient RMSE, intervention coverage, and held-out transfer prediction error.
## Acceptance gates
1. Active intervention policy has lower mean causal-coefficient RMSE than passive observation.
2. Every permitted intervention is sampled at least 50 times per seed.
3. Warm-start transfer has lower mean held-out prediction error than cold-start after equal adaptation data.
4. Tests verify learner input isolation, intervention balancing, causal coefficient recovery, and benchmark outputs.
## Design correction
The first CI attempt used only five single-axis interventions. It failed causal coefficient recovery; the fixed-order scheduler also produced poor excitation. That negative result is retained in the run history. The experiment set was expanded to all nine combinations, and tie-breaking was made deterministic but pseudo-random to avoid a fixed action cycle. Random intervention remains a reported comparator; the predeclared acceptance comparison is against passive observation.
## Limitations
This is a small, known-family linear structural world, not general causal discovery. The action grid is supplied. State variables are directly observed; sensor disentanglement is not tested. Transfer changes one coefficient only. No AGI claim follows from a positive result.