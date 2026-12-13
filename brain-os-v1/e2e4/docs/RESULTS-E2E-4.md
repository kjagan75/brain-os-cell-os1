# E2E-4 — 20-Seed Results

## Status
**All four predeclared research acceptance gates passed.** Exact-head GitHub Actions run [#49038464555](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49038464555) completed successfully on commit `ba2ca02bed478a855062fd51c6974ea13c047cd0`. The automated test suite passed, the 20-seed held-out benchmark completed, the acceptance validator passed, and per-seed JSON evidence was retained as artifact [16644486071](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49038464555/artifacts/16644486071) (90-day retention).

## Aggregate results

| Metric | E2E-4 PCA latent model | Persistence | Raw-sensor linear |
|---|---:|---:|---:|
| Held-out next-observation MAE | **0.003116** (95% CI 0.002857–0.003374) | 0.064070 (0.063331–0.064808) | 0.003159 (0.002896–0.003422) |
| Learned model parameters | **18** | — | 54 |
| Discovered components | **3/3 in 20 seeds** | — | 6 input channels |

The discovered model's mean held-out MAE was about 0.986 times the raw-sensor linear model's MAE while using one-third as many parameters (66.7% fewer). Mean training-observation variance retained was 99.9853% (95% CI 99.9850%–99.9857%).

## Goal-directed action

| Metric | E2E-4 model-based planner | Random-action control |
|---|---:|---:|
| Mean goal-distance reduction after 30 actions | **99.8567%** (95% CI 99.8217%–99.8918%) | 23.4360% (17.2327%–29.6392%) |
| Median goal-distance reduction | **99.8773%** | 26.2702% |

The agent selected actions using its learned latent transition model and an observation-space goal. It updated from every resulting action outcome. Evaluator-only hidden state was used solely to measure goal distance and was not passed to the agent.

## Acceptance gates

- [x] Three-component discovery on at least 18/20 seeds: **20/20**.
- [x] Held-out prediction beats persistence on at least 18/20 seeds: **20/20**.
- [x] Mean PCA-model MAE no worse than 1.25× raw-linear MAE: **passed** (0.986×).
- [x] Median goal-distance reduction is positive and exceeds random control: **passed** (99.877% vs 26.270%).

## Protocol correction
The initial 97% PCA energy target selected only two components in the first training smoke test; the third training eigenvalue contributed about 0.92% of variance. Before the held-out benchmark, the target was amended to 99.5% to avoid discarding this low-variance factor. The correction was based on training-only representation evidence and is explicitly recorded in the experiment plan. All 20 benchmark seeds then selected three components.

## What this establishes
In this controlled synthetic environment, BRAIN-OS can:
- compress six unfamiliar sensor channels into a three-component representation using unsupervised PCA;
- learn multi-variable, action-conditioned dynamics from experience without receiving the hidden state or transition equation;
- predict an independent held-out trajectory better than persistence and competitively with a larger raw-sensor linear model;
- use its model to select actions toward an observation-space goal, substantially outperforming random action selection;
- continue updating and persist its representation, dynamics and experience records in SQLite; automated tests verify exact model prediction restoration after restart.

## Limitations and next research questions
- PCA and multi-output linear dynamics are established algorithm families, not a novel self-invented learning rule.
- The 99.5% variance target and two-action action space are supplied.
- The evaluator knows the synthetic generator; the learner does not.
- The environment has three latent variables and linear cross-variable dynamics. This does not demonstrate nonlinear causal discovery, autonomous concept invention or broad cross-domain transfer.
- The planner uses one-step receding-horizon action selection, not long-horizon hierarchical planning.
- The benchmark records model parameter count and experience count; dedicated CPU/RAM/energy profiling on a normal home machine remains pending.
- SQLite restart is validated by tests; broad continual-learning retention under multiple changing worlds is not yet established.

**Interpretation:** E2E-4 is a positive, reproducible result for compact representation discovery plus model-based control in a bounded multi-variable world. It is a meaningful step beyond the scalar E2E-3 loop, but it is not evidence that BRAIN-OS has reached AGI.
