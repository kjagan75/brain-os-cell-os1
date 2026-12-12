# BRAIN-OS End-to-End Learning Benchmark — Key/Lock Transfer

**Status:** Implemented and validated as a narrow integration/transfer demonstration; see [Key/Lock Results](BRAIN-OS-KEY-LOCK-E2E-RESULTS.md)  
**Date:** 2026-12-12

## 1. Purpose

The BRAIN-OS objective is a low-resource learner that can acquire reusable relationships from experience, remember them, predict outcomes, correct itself using prediction errors, and transfer knowledge to unfamiliar cases without an LLM supplying the answer.

The first integrated benchmark should expose this entire lifecycle:

**observe → represent → predict → act → outcome → prediction error → update → persist → restart → transfer**

A pipeline pass proves the components are connected. A held-out transfer pass is narrow evidence of relational generalisation, not proof of AGI or arbitrary representation invention.

## 2. Why not full chess first?

Full chess mixes legal move generation, long-horizon planning, search, opponent modelling and sparse terminal rewards. If a chess library or engine supplies rules, search or evaluations, the result may measure those supplied components rather than BRAIN-OS learning. Building all of chess first would delay the simpler question: can the learner learn, retain and transfer one relationship end to end?

Chess remains a useful later challenge, beginning with a small fixed-piece endgame and explicit accounting for supplied rules and search depth.

## 3. First environment: numeric Key/Lock family world

A deterministic environment contains keys and locks with four key and four lock identities. The learner receives eight numeric sensor values and the established two-value action interface:
- two numeric bits encode key identity and two encode lock identity;
- four remaining channels are inactive, preserving the existing eight-sensor interface;
- the learner receives a fixed numeric compatibility-probe action [1,0];
- a separate policy maps the predicted compatibility score to interact or wait.

The hidden environment rule is: compatibility is true when the least-significant numeric identity bits of key and lock are equal. The learner sees only numeric sensor values and a scalar outcome, not semantic family labels or the rule. The feature grammar must learn the reusable pairwise relationship from outcomes. The numeric bit representation is supplied by the environment, so this is not evidence that BRAIN-OS invents its own sensor encoding.

The existing feature grammar contains pairwise sensor interactions, so this is deliberately a test of relationship selection inside the current supplied grammar—not proof that the learner invents an unrestricted representation.

## 4. Train / held-out split

Generate all 16 key/lock pairings deterministically. Train on 12 pairings for 20 feedback episodes and hold out a balanced set of two positive and two negative family pairings: key 0/lock 2 and key 3/lock 1 are positive; key 1/lock 0 and key 2/lock 3 are negative. Verify every key and lock identity appears in both outcome classes during training and in held-out evaluation. This prevents an always-interact or always-wait policy from passing. Freeze the split before execution.

This tests whether the learner transfers a learned bit-equality relationship to unseen positive and unseen negative pairings. The numeric bit representation is supplied by the environment, so this is constrained relational transfer—not arbitrary representation invention.

## 5. Integrated lifecycle

1. Environment adapter emits numeric observations and a fixed compatibility-probe action.
2. Learner predicts a compatibility score.
3. A simple deterministic policy interacts when the score is at least 0.5 and otherwise waits.
4. The environment reveals the compatibility outcome; evaluator calculates prediction error.
5. Learner updates its sufficient statistics/model from the revealed training outcome.
6. SQLite persists model state and experiment metadata/provenance.
7. Stop the process; create a fresh learner instance and reload from SQLite.
8. Verify exact pre-restart predictions, then evaluate held-out combinations without feeding their outcomes back.
9. Use a separate revealed feedback stream for online adaptation; evaluate on a second untouched stream.

If the current learner returns a regression score rather than a calibrated probability, report it as a score. Do not call it a probability without a training-only calibration procedure.

## 6. Metrics and controls

Report:
- held-out MAE and action success / balanced accuracy;
- transfer accuracy on unseen pairings;
- examples needed to reach a predeclared performance threshold;
- prediction equality before and after restart;
- online error reduction after feedback;
- false-positive interaction rate;
- CPU time, heap delta, SQLite bytes and model parameter count.

Controls: always-interact, always-wait, action-blind, linear-only, shuffled-outcome and count-matched random-feature models. Report seed-level results and uncertainty. Only the evaluator sees hidden semantic labels and held-out outcomes; the learner sees numeric inputs and outcomes only when training feedback is revealed.

## 7. What it proves—and does not prove

A pass demonstrates an integrated, persistent, feedback-driven learner that transfers a narrow relation to withheld combinations without an LLM in the loop. It does not establish language understanding, long-horizon planning, chess strategy, arbitrary self-invented representations or AGI.

Because the feature grammar is fixed, the result must be described as constrained relational learning. A later test should permute sensor-channel mappings or change the latent structure to test whether representations are genuinely discovered.

## 8. Agile delivery

1. Implement deterministic environment and split/coverage tests.
2. Add a thin adapter to an existing learner; keep labels outside the learner.
3. Demonstrate one complete observe/predict/outcome/error/update cycle.
4. Demonstrate SQLite persistence, process restart and exact prediction recovery.
5. Run held-out transfer with frozen splits and controls.
6. Record performance and resource use.
7. Add a channel-permutation variant.
8. Later, attempt a small chess endgame task with legal move validation and explicit limits on supplied search/rules.

This is a proposed integration workstream. It does not authorise CLM v0.1.3 calibration or confirmatory execution.
