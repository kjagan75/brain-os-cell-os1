# EHN-3 Evidence Record

Branch: `brain-os-ehn-3-homeostasis`  
Status: experimental research; no candidate accepted for core use.

## Preservation

- EHN-1 remains the frozen reference and was not edited.
- EHN-3.1 implementation remains unchanged.
- EHN-3.2 adds validation only; it does not change neuron dynamics or tune EHN-3.1.
- No changes to `main`; no merge or PR approval performed.

## EHN-3.1 evidence

GitHub Actions run #458, commit `86ab4f5e7c3ab1b9aaae18f62ab99050ae4a76f1`, completed successfully. EHN-3.1 unit tests passed 5/5 and the preliminary 20-seed firing-rate sweep completed.

| Scenario | EHN-1 | LIF | EHN-3.1 |
|---|---:|---:|---:|
| low | 0.1436 | 0.1928 | 0.1322 |
| nominal | 0.3330 | 0.3330 | 0.2571 |
| high | 0.5000 | 0.5000 | 0.3430 |
| low-to-high | 0.3220 | 0.3463 | 0.2404 |
| high-to-low | 0.3207 | 0.3461 | 0.2313 |

Interpretation: adaptive threshold reduces firing in all five scenarios, including low input. Lower firing is not evidence of better signal processing. EHN-3.1 acceptance was therefore not established. The prior run did not include signal detection, recovery, confidence intervals or resource measurements.

## EHN-3.2 protocol

See [EHN3-2-VALIDATION.md](EHN3-2-VALIDATION.md). The validation uses 20 development seeds and 30 separate held-out seeds, matched inputs, fixed parameters, signal detection, false-positive rate, post-high recovery, firing rate and descriptive resource metrics.

### Execution results

Pending GitHub Actions run. Do not decide on EHN-3.3 until the run is complete and held-out evidence has been reviewed.

## Current decision

EHN-3.1 remains an experimental candidate only. No change to EHN-1 is justified by current evidence. EHN-3.3 is not authorised or planned until EHN-3.2 results are reviewed.
