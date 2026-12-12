# Dynamics-Only Adaptation — Results

## Validation
- Integrated CI run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48877940720
- Job 150311531754 completed successfully. Unit tests and all 20-seed experiment steps passed.
- 20 seeds; 700 A training transitions; 400 sequential B updates; 250 held-out transitions per regime.
- A and B share the same sensor mixing matrix (mapping seed 101); only latent transition equations change.
- Online learners update once per B transition and retain zero observation rows.

## Held-out B prediction (MAE; lower is better)

| B observations | Frozen A | Dual-timescale | Persistent Oja | Checkpoint refit |
|---:|---:|---:|---:|---:|
| 50 | 0.02436 | 0.02435 | 0.02290 | 0.01542 |
| 100 | 0.02436 | 0.02435 | 0.01970 | 0.00798 |
| 200 | 0.02436 | 0.02435 | 0.01662 | 0.00552 |
| 400 | 0.02436 | 0.02435 | 0.01361 | 0.00525 |

Dual B at 400: 0.02435 (95% CI 0.02410–0.02460), effectively unchanged from frozen A model 0.02436 (95% CI 0.02411–0.02460).

## Held-out A retention

| B observations | Original A | Dual-timescale | Persistent Oja | Checkpoint refit |
|---:|---:|---:|---:|---:|
| Before shift | 0.00516 | 0.00516 | 0.00516 | 0.00516 |
| 50 | — | 0.00519 | 0.00940 | 0.02534 |
| 100 | — | 0.00520 | 0.00908 | 0.02316 |
| 200 | — | 0.00520 | 0.01198 | 0.02277 |
| 400 | — | 0.00521 | 0.01660 | 0.02273 |

Dual A at 400: 0.00521 (95% CI 0.00518–0.00524), close to original A 0.00516 (95% CI 0.00514–0.00518).

## Novelty gate diagnostic
At every checkpoint, average activation was:
- Held-out A: 0.00377
- Held-out B: 0.00072

The gate was, if anything, less active on B than A. It therefore did not detect the dynamics change. Because the gate remained effectively closed, the fast residual learner could not adapt.

## Interpretation
1. **Falsified generality of the current novelty gate:** it worked for sensor remapping but failed when only dynamics changed and sensor mapping stayed fixed.
2. **Dual-timescale result:** old A knowledge was retained very well, but new B accuracy did not improve over the frozen model (0.02435 versus 0.02436).
3. **Persistent Oja result:** it adapted gradually to B (0.01361 at 400) but degraded A retention to 0.01660.
4. **Checkpoint refit:** best B accuracy (0.00525) but poor A retention (0.02273).
5. The benchmark exposes a real limitation: sensor reconstruction novelty is not a general change detector. A system must also notice when its predictions become wrong despite familiar observations.

This is a controlled synthetic result, not evidence of AGI. It motivates prediction-error-based change detection as the next candidate, while keeping the slow model protected and avoiding full-history replay.
