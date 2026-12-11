# Prediction-Error-Driven Dual-Timescale — Results

## Status
Benchmark implementation added. Awaiting integrated CI run; do not treat any result as validated until the 20-seed workflow completes.

## Design
An immutable slow regime-A representation and predictor are paired with a fast Oja/residual-LMS pathway. A prequential normalized prediction-error EMA opens the fast pathway when observed consequences depart from calibrated A behaviour. Unlike the prior sensor-novelty gate, this detector responds to prediction error, not reconstruction novelty.

Threshold calibration uses a separate 300-row A stream and changes no model weights. Every online row is predicted before its target is observed. The target may then update the detector and fast pathway. Held-out rows are evaluation-only. The benchmark includes B→A switch-back.

See PREDICTION-ERROR-DUAL-TEST.md for the full protocol.
