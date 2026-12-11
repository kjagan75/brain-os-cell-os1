# R001.2 — Independent technical review

**Experiment:** `R001.2-recurrent-control-and-temporal-memory-profile`  
**Approved seeds:** 53–62  
**Experiment CI:** [BRAIN-OS CI #48739605876](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48739605876) — completed successfully, including R001.2 execution and artifact upload.  
**Artifact:** `r001.2-control-profile` (workflow artifact ID `16497963025`).  
**Review scope:** R001.2 source, tests, protocol and the complete ten-seed artifact. No E005.3 held-out data accessed.

## 1. Protocol and implementation checks

- The recurrent and control arms use the same deterministic input projection and the same generated train/test sequence schedules for each seed.
- The recurrent arm uses a symmetric 100-cell sparse matrix and a leaky nonlinear state update.
- The control arm is stateless and input-only. Recurrent weights and state carry-over are both disabled, so the leak term cannot act as an undisclosed memory path.
- Each arm/delay readout is fitted only on its training samples. Test sequences are separate and identical between arms.
- All delays use the same 140 time positions per sequence (after washout plus the maximum delay), yielding 3,360 training and 1,680 test samples per seed, arm and delay.
- The five delays (1, 2, 5, 10, 20), ten seeds (53–62), 100 cells and ridge lambda 0.01 match the approved protocol.
- The symmetric matrix is scaled with Jacobi eigenvalue rotations. Independent reconstruction of the seeded matrices and NumPy symmetric-eigenvalue calculations confirmed a measured spectral radius of 0.9 for all ten seeds.
- The result artifact reports finite activations, maximum absolute state, saturation fraction and execution time. No activation reached the declared saturation threshold (absolute value >= 0.99).

## 2. Results

Mean accuracy and paired recurrent-minus-control difference are calculated across ten seed-level replications. Time steps within each generated sequence are correlated and are not independent replications.

| Delay | Recurrent mean | Stateless control mean | Persistence mean | Paired improvement | Seed SD of paired improvement | Seeds recurrent > control |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 100.00% | 50.39% | 50.07% | +49.61 pp | 1.31 pp | 10/10 |
| 2 | 96.43% | 50.20% | 49.69% | +46.23 pp | 2.55 pp | 10/10 |
| 5 | 73.33% | 50.39% | 49.87% | +22.94 pp | 1.69 pp | 10/10 |
| 10 | 65.58% | 50.06% | 49.81% | +15.52 pp | 1.47 pp | 10/10 |
| 20 | 59.91% | 50.64% | 50.06% | +9.27 pp | 1.24 pp | 10/10 |

Exploratory 95% t intervals for the mean seed-level paired improvement (n=10; not a substitute for broader replication):
- Delay 1: +48.67 to +50.55 percentage points.
- Delay 2: +44.40 to +48.05 percentage points.
- Delay 5: +21.73 to +24.15 percentage points.
- Delay 10: +14.47 to +16.58 percentage points.
- Delay 20: +8.38 to +10.15 percentage points.

Mean measured spectral radius was 0.9 (sample SD 0). Maximum recurrent activation across seeds was 0.806; no saturation was observed. Mean execution time on the CI runner was approximately 168 ms for the recurrent arm and 81 ms for the stateless control arm. These timings are environment-specific and should not be generalized to other hardware.

## 3. Interpretation and limits

The predeclared five-step primary comparison passed: all ten seeds favored recurrence, with a mean paired advantage of +22.94 percentage points over the stateless input-only control. The advantage decreased with longer delays but remained positive at delay 20 in all ten seeds.

This is evidence that recurrent state provides useful delayed-input information on this particular synthetic iid binary-sequence task, beyond the same input projection without temporal state. It is not evidence of semantic understanding, transfer to other tasks, continual learning, general reasoning, AGI, ASI, consciousness or universal intelligence.

The result does not test adaptive connections, noise robustness, a second task, transfer, or integration into BRAIN-OS. It also does not establish that the symmetric topology or spectral radius 0.9 is optimal.

## 4. Decision

- R001.2 implementation and the exact-head CI experiment passed.
- The approved scientific gate at delay 5 passed: recurrent arm beat the paired control in 10/10 seeds.
- The full five-delay profile is positive and degrades smoothly with increasing delay.
- No state saturation or non-finite activation was observed.
- R002 adaptive connections may now be designed as a separate, predeclared comparison. Keep the fixed R001.2 reservoir as the control and require fresh explicit seed approval before execution.
- Do not integrate this result into the general BRAIN-OS cognitive core yet; first test adaptation on the same task and then a distinct task.

No held-out E005.3 data, Qwen/LLM, database changes or physical hardware were used.
