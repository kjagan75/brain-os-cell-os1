# BRAIN-OS End-to-End Agent — Test Protocol

## Objective
Demonstrate one local Node.js system that learns from an environment, uses its learned model to choose actions, evaluates prediction error, and retains knowledge after process restart. No LLM, Qwen, network service or pretrained parameters are used.

## Environment
A deterministic scalar world has a hidden nonlinear transition: next = clamp(0.58 * state + 0.28 * action + 0.12 * state^3). The learner receives only current state, selected action and resulting next state. The equation and coefficients are not imported by the learner. The action set is -1, 0, +1.

## Learning and action
- A compact seven-parameter online polynomial predictor learns from 240 exploratory transitions.
- Each prediction is made before the outcome is observed.
- Normalized online LMS updates the model after each outcome.
- The agent predicts the next state for each candidate action and chooses the action whose predicted result is closest to the goal.
- It executes the chosen action, measures prediction error, then learns from the result.

## Persistence
SQLite stores model parameters/update count, each compact experience record and a key/value knowledge table. The local demo keeps brain-os.sqlite in the package directory by default (override with BRAIN_OS_DB). A new agent instance opens the same database and restores the model. Subsequent runs continue from the restored model and do not replay the bootstrap stream.

## Acceptance tests
1. Online prediction error decreases to a useful level during exploration.
2. Goal-directed action selection uses model predictions and reduces distance to the goal.
3. SQLite records all observed experiences.
4. After closing and reopening the database, model update count, parameters, predictions and knowledge are unchanged.
5. The system starts with zero learned updates when the database is empty.

## Boundaries
This is a small controlled end-to-end learning agent, not general intelligence. Its polynomial feature family and action set are supplied. It does not yet discover arbitrary representations, handle partial observability, or prove transfer to real environments. The world equation is used only by the environment implementation, never imported by the learner.
