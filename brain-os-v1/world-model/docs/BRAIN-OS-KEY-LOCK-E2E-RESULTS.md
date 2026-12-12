# BRAIN-OS Key/Lock End-to-End Results

**Status:** Technical and narrow transfer demonstration passed  
**Learner:** Frozen CLM v0.1.1 `OnlineFeatureDiscovery`  
**Branch:** `brain-os-key-lock-e2e-v0-1`  
**CI:** [Run #48996354801](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48996354801)  
**Validation:** 2/2 focused tests passed; benchmark artifact uploaded.

## 1. What ran

The benchmark completed this lifecycle:

`numeric observation → compatibility prediction → prediction error → online update → SQLite save → fresh learner instance → exact prediction recovery → held-out transfer → post-restart update`

- 4 key identities and 4 lock identities.
- 12 training pairings, repeated over 20 feedback episodes: 240 learner updates.
- 4 held-out pairings, balanced across 2 positive and 2 negative outcomes.
- The learner received only eight numeric sensor values, a fixed numeric probe action and the revealed scalar outcome. Pair IDs and the hidden evaluator rule were not passed into the learner.
- The learner retained sufficient statistics/model state, not raw observation rows.

## 2. Results

| Measure | Result |
|---|---:|
| Training prequential MAE | 0.07208 |
| Selected feature count | 12 (11 base + 1 nonlinear) |
| Selected nonlinear feature | 15 (sensor channel 0 × sensor channel 4) |
| Held-out MAE | 0.000000521 |
| Held-out policy decisions | **4/4 correct (100%)** |
| Always-interact control | 2/4 (50%) |
| Always-wait control | 2/4 (50%) |
| Linear-only held-out MAE | 0.50 |
| Shuffled-outcome held-out MAE | 0.66667 |
| Count-matched random-feature held-out MAE | 0.50 |
| Exact SQLite prediction recovery | Yes; max difference 0 |
| Learner updates after restart | 241 |
| Raw observation rows retained | 0 |
| SQLite file | 16,384 bytes |
| Elapsed time (runner) | 33.47 ms |
| CPU user/system (runner) | 42.02 / 4.17 ms |
| Heap delta (runner) | +1.23 MB |

These are single deterministic benchmark measurements on a GitHub-hosted runner, not home-machine performance guarantees or multi-seed confidence intervals.

## 3. Interpretation

**What this demonstrates**
- The frozen learner selected a nonlinear sensor-pair feature from its existing candidate grammar.
- It learned a compatibility relation from feedback and correctly applied it to four withheld key/lock combinations, including unseen positive and negative pairings.
- The learned model survived SQLite persistence and a fresh learner instance with exact probe-prediction recovery.
- The restored learner accepted another observation and updated its state.

**What it does not demonstrate**
- The environment supplies a numeric bit representation in which the first bit identifies the hidden family. The learner discovers the equality relationship over those supplied numeric channels; it does not invent the sensor encoding or discover arbitrary semantic concepts.
- Four held-out pairings are a small deterministic demonstration, not broad statistical validation.
- This is not chess competence, long-horizon planning, language understanding, arbitrary representation invention or AGI.
- It does not validate CLM v0.1.2/v0.1.3, the FISTA solver, or the v0.1.3 calibration/confirmatory protocol.

## 4. Next scientific step

Keep this working vertical slice unchanged as a baseline. The next stronger experiment should vary or permute the numeric sensor encoding between training and transfer, while keeping the hidden relation fixed and preventing the evaluator's mapping from entering the learner. That will test whether the system can adapt its representation rather than merely reuse a supplied family bit.

Full chess remains deferred until the sensor-permutation transfer test passes.
