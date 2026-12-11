# R002 Independent Technical Review — Oja Adaptive vs Fixed Reservoir

**Decision:** the frozen R002 candidate shows evidence of harm relative to the unchanged R001.2 fixed reservoir on the predeclared five-step delayed-bit task. Do not promote this adaptive variant or integrate it into BRAIN-OS.

**Exact-head validation:** BRAIN-OS CI [#48755686107](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48755686107) passed on commit `a8875c348cd357bcd76ade0e1ead138db56b5c86`. The shared-core regression suite, R001/R001.1/R001.2 checks, R002 tests, ten-seed R002 run and artifact upload all succeeded. Artifact: `r002-adaptive-vs-fixed` (workflow artifact ID `16506845765`).

## 1. Frozen protocol verified

- Approved fresh seed-level replications: 63–72, ten paired seeds.
- 100-cell symmetric sparse reservoir, same initial recurrent matrix and input projection for both arms.
- Fixed arm retains the R001.2 recurrent matrix unchanged.
- Adaptive arm applies the symmetric local Oja-style update with eta 0.001 during training inputs only; state resets per training sequence while learned weights persist between sequences.
- Adaptation receives the current reservoir state only. It receives no delayed-bit labels, readout error, test inputs or test labels.
- Adapted weights are rescaled once to spectral radius 0.9, then frozen before readout-feature replay and all test evaluation.
- Both arms use identical generated train/test sequences, five delays (1, 2, 5, 10, 20), 3,360 training samples and 1,680 test samples per delay and seed, ridge lambda 0.01.
- Primary endpoint remains paired adaptive-minus-fixed accuracy at delay 5. No tuning or seed changes were made.

Source inspection confirms the adaptation function is passed only the training sequence seed list, input projection, current matrix and fixed configuration. Test sequence generation is confined to the later feature/evaluation pass. The fixed and adaptive arms are separately evaluated with the same readout implementation and paired data schedule.

## 2. Results

| Delay | Fixed mean | Adaptive mean | Adaptive − fixed | Seeds adaptive beats fixed |
|---:|---:|---:|---:|---:|
| 1 | 100.00% | 100.00% | 0.00 pp | 0/10 |
| 2 | 98.16% | 80.11% | −18.05 pp | 0/10 |
| 5 (primary) | 73.05% | 70.29% | **−2.76 pp** | **0/10** |
| 10 | 65.23% | 62.89% | −2.34 pp | 0/10 |
| 20 | 60.63% | 59.01% | −1.62 pp | 1/10 |

Primary seed-level paired differences (percentage points):
`-2.4405, -3.1548, -1.7262, -2.8571, -3.4524, -3.6905, -2.0238, -2.3214, -2.7381, -3.2143`.

- Mean paired difference: **−2.7619 pp**.
- Seed-level sample SD: **0.6344 pp**.
- Independently recalculated two-sided 95% Student-t interval (df=9): **[−3.2158, −2.3081] pp**.
- The interval is wholly below zero; all ten seeds have a negative primary difference.

The independent calculation from the ten seed-level paired differences agrees with the JSON artifact's mean and confidence interval (rounding to six decimal places). Time steps within sequences were not treated as independent replications.

## 3. Adaptation stability and diagnostics

The additional diagnostics run was added before the final exact-head CI so that the adaptation phase itself was measured, not just the frozen replay:

- All 10 seeds preserved the symmetric matrix and original sparse edge mask.
- All 10 adapted matrices measured final spectral radius 0.9 within numerical tolerance.
- Mean pre-rescaling spectral radius: **9.8839**; mean post-rescaling factor: **0.09136**.
- During the 432,000 adaptation cell-state updates per seed, the mean fraction of activations with absolute value at least 0.99 was **45.69%** (range **31.65%–56.87%**).
- No non-finite adaptation states or weights occurred.
- During frozen feature replay, neither arm showed activation saturation or non-finite states.

The adaptation phase therefore drove the recurrent matrix far above the target radius before the required final rescaling and produced substantial state saturation. This is a material diagnostic, not merely a runtime detail. The final replay was numerically finite and non-saturated, but the learned matrix performed worse.

## 4. Independent review and decision

The software/CI gate passed. The scientific gate did not pass: the confidence interval is entirely negative at the predeclared primary endpoint. The adaptive candidate also underperformed at delays 2, 10 and 20; delay 1 is at ceiling for both arms.

**Decision: R002 completed; candidate rejected for promotion.** The result is evidence that this exact Oja-style rule, learning rate, adaptation schedule and post-training rescaling combination harms this delayed-bit recall task relative to the fixed reservoir. It does **not** show that all adaptive reservoirs or all Oja-style rules are harmful.

Do not change eta, substitute another update rule, or rerun seeds 63–72 under the same R002 label. A different adaptive candidate requires a separately versioned protocol and fresh explicit approval. The fixed R001.2 reservoir remains the best-supported software baseline from these experiments.

No R003, SQLite integration, Qwen/LLM, physical hardware, E005.3 held-out data or BRAIN-OS cognitive-core integration was performed or is justified by this result. The evidence remains limited to synthetic delayed-bit recall and does not establish semantic learning, transfer, general reasoning, AGI, ASI, consciousness or universal intelligence.
