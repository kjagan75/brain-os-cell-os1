# E005 — Knowledge Improvement

**Status:** Active — experiment design baseline.
**Branch:** `e005-knowledge-improvement`
**Architecture:** One shared BRAIN-OS cognitive system. E005 extends the existing knowledge, evidence, prediction, activation and memory lifecycle; it must not create a domain-specific intelligence engine or a parallel memory.

## 1. Research question

Can BRAIN-OS detect that an existing belief has become unreliable, distinguish genuine contradiction from noise or a change in measurement context, compare competing explanations, seek discriminating evidence, and revise knowledge in a traceable way?

This experiment tests bounded knowledge improvement. Passing it is not evidence of general intelligence.

## 2. Core cycle

1. **Retrieve:** Load existing typed beliefs, confidence, provenance, evidence references, revision lineage and relevant prior predictions from the shared knowledge store.
2. **Predict:** Record the prediction and confidence before revealing the observation.
3. **Observe:** Receive an observation with source, timestamp, context and integrity metadata.
4. **Detect:** Identify prediction error, contradiction, stale evidence, distribution shift or a possible measurement-definition mismatch.
5. **Generate alternatives:** Compare a bounded set of candidate explanations, including the current belief, a revised belief, a context-specific explanation and an explicit unknown/insufficient-evidence option.
6. **Select verification:** Choose a discriminating check or evidence request using expected information gain or a deterministic disagreement score. Do not treat repeated copies of one source as independent evidence.
7. **Evaluate:** Apply the existing evidence/provenance and confidence gates. Weak, noisy, unauthenticated or conflicting evidence must not become validated knowledge.
8. **Revise:** Append a new revision or mark a belief as challenged, superseded or refuted. Never silently overwrite the previous record; preserve the full audit trail.
9. **Measure:** Score prediction quality, calibration, decision quality, correction quality, false confidence and regressions against controls.

## 3. First bounded benchmark (E005.1)

Use a deterministic, reproducible benchmark before connecting live external sources.

### Knowledge scenarios

- **Stationary:** A previously supported relationship remains valid with observation noise.
- **Contradiction:** A reliable new observation conflicts with the stored belief.
- **Distribution shift:** The environment changes and the old relationship is no longer predictive.
- **Transient noise:** One or a small number of anomalous observations occur, but the underlying relationship is unchanged.
- **Misleading evidence:** A plausible but low-quality or dependent source supports an incorrect alternative.
- **Context/definition mismatch:** Two values appear inconsistent but refer to different measures or contexts; preserve both scoped claims rather than falsely refuting either.

Use held-out seeds and hidden scenario parameters. Keep scenario generation and scoring independent from the learner implementation.

## 4. Baselines

Compare the same episodes against:

- **No-update baseline:** Retain the original belief regardless of observations.
- **Naive overwrite baseline:** Replace the current belief with the latest observation.
- **Majority/recency baseline:** Use a simple predeclared vote or recency rule without evidence lineage.
- **BRAIN-OS E005:** Shared cognitive lifecycle with prediction records, competing hypotheses, verification selection, evidence gating and append-only revision history.

All methods receive the same observations and evaluation budget. No method may see hidden scenario labels.

## 5. Metrics

Report per scenario and in aggregate:

- Held-out prediction loss and prediction accuracy, as appropriate to the task.
- Calibration using Brier score for probabilistic predictions; include reliability bins and sample counts.
- Decision utility under a predeclared cost matrix.
- Correction precision and recall for genuinely invalidated beliefs.
- False-revision rate on stationary and transient-noise episodes.
- False-confidence rate: high-confidence conclusions that are wrong or insufficiently supported.
- Regression rate: previously correct held-out predictions made worse by a revision.
- Detection delay and number/cost of verification steps.
- Evidence quality: independent source lineages, freshness, integrity and contradiction handling.
- Audit completeness: every revision links to the prior version, triggering observation, evidence decision and reason.

Do not collapse these into one score. Publish raw counts, denominators, confidence intervals and scenario-level results.

## 6. Pre-registered acceptance gates

Before running the final held-out benchmark, freeze the scenario generator, seeds, scoring code, baselines and thresholds in the experiment manifest.

E005.1 is accepted only if all of the following hold:

1. BRAIN-OS improves held-out prediction loss and decision utility over both no-update and naive-overwrite controls on the combined contradiction and distribution-shift conditions; paired 95% confidence intervals for the improvements must exclude zero.
2. It reduces false revisions versus naive overwrite on stationary and transient-noise conditions, with paired confidence intervals reported.
3. It does not promote misleading or dependent evidence as independent validation; insufficient evidence remains explicitly unresolved.
4. It preserves context-distinct claims in the definition-mismatch condition rather than manufacturing a contradiction.
5. Every accepted revision has complete provenance and append-only lineage; restart/reload preserves the same revision history and retrieval outcome.
6. It reports calibration, false-confidence and regression rates, with no hidden scenario labels or test-set leakage.
7. Dedicated tests, root regression tests and the configured BRAIN-OS CI workflow pass.

Thresholds for minimum practical effect size, maximum false-revision rate and maximum regression rate must be frozen in the benchmark manifest before final evaluation; they must not be tuned after viewing held-out results.

## 7. Integration constraints

- Reuse E004 typed knowledge, provenance, evidence references and persistence.
- Reuse the shared cognitive orchestrator, activation/retrieval substrate and existing evidence gate.
- Use the existing controlled learning/revision lifecycle where applicable.
- Treat A1.3 web acquisition and A1.4 claim validation as optional replaceable evidence providers. E005 must run fully offline with deterministic fixtures; it must not depend on A1.5 or a live Brave key.
- Keep external LLMs optional. They cannot validate their own output, set ground truth, or bypass the native evidence gate.
- Preserve uncertainty and conflicting claims. Do not silently convert hypotheses into validated knowledge.
- No production data, proprietary employer code or consequential autonomous actions.

## 8. Delivery sequence

- **E005.1 — Benchmark contract and baseline:** scenario generator, hidden held-out configurations, metric definitions, pre-registration manifest and baseline implementations.
- **E005.2 — Native correction lifecycle:** integrate prediction-error/contradiction detection, competing explanations, verification choice and append-only belief revision with shared memory.
- **E005.3 — Independent validation:** held-out, shift, noise, misleading-source and context-mismatch tests; compare all baselines and retain reproducible evidence.
- **E005.4 — Integrated regression:** restart/reload, evidence-gate, cross-application and full BRAIN-OS regression checks; publish limitations and acceptance decision.

Each substage requires its own test/evidence review. Do not claim E005 complete until all acceptance gates pass.
