# R002 — Oja adaptive vs fixed reservoir

R002 is a CPU-only, dependency-free Node.js experiment. It compares the unchanged R001.2 fixed reservoir with an adaptive copy that receives the same inputs and starts from the exact same recurrent matrix.

## Run

```sh
npm --prefix r001 test
npm --prefix r001 run r002
```

The experiment uses the approved fresh seed set 63–72 and writes:

`r001/results/r002-adaptive-vs-fixed.json`

BRAIN-OS CI runs the same test and experiment and retains the JSON as the `r002-adaptive-vs-fixed` artifact.

## Frozen comparison

- 100 cells; symmetric sparse recurrent matrix; spectral radius 0.9.
- Fixed arm: R001.2 recurrent weights unchanged.
- Adaptive arm: exact copy of the same initial matrix and input projection.
- Oja-style local symmetric edge update, learning rate 0.001, during training sequences only.
- State resets at each training sequence; adapted weights persist between sequences.
- Adapted matrix is rescaled once to spectral radius 0.9, then frozen before readout replay and all test evaluation.
- Both arms use the same generated train/test sequences, five delays (1, 2, 5, 10, 20), ridge readout lambda 0.01 and common sample window.
- Ten paired seed-level replications; delay 5 is the predeclared primary endpoint.
- Report mean paired difference and two-sided 95% Student-t interval across the ten seed-level differences.

The adaptation rule receives only the current network state. It does not receive delayed-bit targets, readout errors, test inputs or test labels. The original sparse edge mask is preserved.

## Interpretation

CI success validates implementation and reproducibility, not scientific improvement. The primary result supports improvement only if the mean adaptive-minus-fixed difference at delay 5 is positive and its 95% seed-level confidence interval excludes zero. Otherwise the result is inconclusive or evidence of harm, as reported.

This is a narrow synthetic delayed-bit recall experiment. It does not establish semantic learning, transfer, general reasoning, AGI, ASI, consciousness or universal intelligence. No E005.3 held-out data, Qwen/LLM, database changes, physical hardware or BRAIN-OS integration is involved.
