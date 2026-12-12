# E2E-6 Results

## Initial validation attempt
The first exact-head GitHub Actions benchmark passed all five unit tests and both mean-error comparisons, but failed the predeclared per-seed consistency gate: information gain won on 12/20 seeds versus least-tested and 14/20 versus random. The initial result is retained in Actions history. This showed that greedy posterior selection needed a minimum coverage phase.

## Revised design
Added a five-observation-per-intervention coverage floor (45 transitions) before switching to posterior information gain. This is a fixed, declared exploration safeguard, not a threshold tuned per seed. The exact-head CI run must validate whether the revision meets all gates.

## Final evidence
- Validated commit and run:
- Mean coefficient RMSE at 50/100/200/400/600 transitions:
- 600-transition wins versus least-tested and random:
- All acceptance gates:
- Artifact:
- Failed seeds and limitations:
