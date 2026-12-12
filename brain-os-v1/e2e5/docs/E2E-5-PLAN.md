# BRAIN-OS E2E-5 — Active Causal Learning and Mechanism Transfer
## Purpose
Test deliberate intervention selection, directed dependency estimation from intervention outcomes, and reuse of learned mechanisms when one causal relationship changes.
## Setup
- Two observed continuous state variables and two discrete intervention controls.
- Hidden transition equations contain cross-variable dependencies and action effects.
- Learner receives only `{x, action, y}`; no true coefficients or mechanism labels.
- Active policy chooses the least-tested intervention from a declared five-action set; control selects uniformly from nine actions.
- Environment B changes one structural coefficient; compare warm-start and fresh models after equal adaptation data.
## Protocol
20 independent seeds; 600 causal-learning transitions; 200 held-out transitions; 60 transfer-adaptation transitions. Report causal coefficient RMSE, intervention coverage, and held-out transfer prediction error.
## Acceptance gates
1. Active intervention policy has lower mean causal-coefficient RMSE than random action control.
2. Each of four directional interventions is sampled at least 100 times per seed.
3. Warm-start transfer has lower mean held-out prediction error than cold-start after equal adaptation data.
4. Tests verify learner input isolation, intervention balancing, causal coefficient recovery, and benchmark outputs.
## Limitations
This is a small, known-family linear structural world, not general causal discovery. The action set is supplied. State variables are directly observed; sensor disentanglement is not tested. Transfer changes one coefficient only. No AGI claim follows from a positive result.