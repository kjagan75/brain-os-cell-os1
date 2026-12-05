# E002.9 — Confidence-Weighted Local Reservations Results

**Successful CI run:** [47571256129](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47571256129)  
**Benchmark:** 25 deterministic seeds (9029–9053), 100 cells, 360 epochs, three changing demand phases. All nine E002.9 tests passed and the full repository workflow completed successfully.

## Results

| Condition | Mean allocation score | Within-cell specialization | Population role diversity | Combined specialization quality |
|---|---:|---:|---:|---:|
| Independent | 0.90135 | 0.03405 | 0.77755 | 0.02645 |
| Naive expiring commitments | **0.90484** | 0.02788 | 0.68297 | 0.01906 |
| Confidence + damped deficit + acknowledgement | 0.75602 | 0.08419 | 0.52964 | 0.04456 |
| Confidence + damped deficit, no acknowledgement | 0.84826 | 0.05752 | 0.54647 | 0.03143 |

## Interpretation

- The naive commitment condition scored 0.90484 versus 0.90135 for independent cells, a small difference (+0.00349). Without variance or significance analysis, this is not evidence of a reliable improvement.
- The full confidence/acknowledgement protocol scored 0.75602. Acknowledgements occurred at about 9.1% of neighbour messages. The acknowledgement and deficit mechanism appears to over-correct local decisions and damage allocation.
- Removing acknowledgements improved the score to 0.84826, but it remained below the independent baseline.
- Both confidence variants increased within-cell action consistency while reducing population role diversity. More specialization did not mean better collective performance.
- Confidence commitments expired as designed: the benchmark recorded an average of about 30,941 expired neighbour advertisements per 25-seed batch in the confidence condition. Other modes refreshed commitments every epoch, so their expiry count was zero.
- The conservative conclusion is that this design does not establish a useful advantage for confidence-weighted reservations. The independent baseline remains the reliable reference.

## Next research direction

E002.10 should isolate the acknowledgement rule from deficit estimation and test a much smaller, bounded adjustment with hysteresis. It should also report per-seed variance and paired differences against the independent condition before claiming any improvement.

## Limits

This is a simplified agent-based simulation with a fixed ring neighbourhood, synthetic resource demands and abstract capability values. It is not a biologically faithful model and does not demonstrate consciousness or general intelligence.
