# E5 — Autonomous Knowledge Discovery, Abstraction and Open-World Learning

**Status:** E5.6.7 independent re-review passed for bounded prototype closure. Review record: `e5/E5_6_INDEPENDENT_REVIEW.md`. Code review target: `217175fa0d53ed5b89665ba557e7cac2ac6876ad`. Documentation-only review/plan commits follow that code candidate; exact-head CI and Release Validation are being rerun on the final documentation head. PR remains draft and unmerged; no protected-branch changes.
**Parent:** E4 scoped developmental-learning prototype.
**Architecture:** Extend the shared BRAIN-OS knowledge lifecycle. No separate domain engine, external LLM, supplied ontology, or second persistent knowledge store.

## Objective

Learn useful structure from observations when the environment progressively withholds vocabulary, object categories, relation names, task labels and explanatory hints. The system must discover candidate entities, feature regularities, object families, relational patterns and reusable abstractions; distinguish observed regularity from semantic interpretation; track novelty and uncertainty; and seek discriminating observations rather than silently promoting guesses.

## Required learning progression

| Gate | Environment support | Required learner behaviour |
|---|---|---|
| E5.1 | Stable object IDs and opaque feature/relation tokens | Discover feature signatures, recurring families and relation patterns without a predefined ontology |
| E5.2 | New object identities and feature-value combinations | Reuse abstractions on held-out entities; retain uncertainty for partial matches |
| E5.3 | Opaque/renamed relation tokens and optional/missing features | Discover new relation schemas and tolerate vocabulary growth without hard-coded domain names |
| E5.4 | No object categories, task labels or semantic descriptions | Form candidate abstractions from structural evidence; expose support, counterevidence and unknowns |
| E5.5 | Sparse observations and hidden environment changes | Detect novelty/shift, choose informative probes, revise abstractions append-only and avoid false certainty |
| E5.6 | Unfamiliar compositional worlds | Independently evaluate transfer, abstraction reuse, discovery efficiency and failure recognition |

Each gate uses disjoint training and held-out worlds. Confidence diagnostics are descriptive measurements; no calibrated probability model is claimed. Reduce hints between gates, not the underlying evidence integrity or evaluation quality.

## Prototype contract

The first implementation accepts only raw snapshots:
- opaque entity identifiers;
- arbitrary feature-key/value maps;
- opaque typed relations between entities;
- a mandatory caller-supplied stable observationId for every evidence snapshot.

No ontology, class list, predicate list, action vocabulary, hidden scenario label or semantic answer is passed to the learner. Opaque tokens are treated as identifiers, not as meanings.

The prototype discovers:
1. recurring entity signatures and similarity-based families;
2. feature regularities with explicit support and observed alternatives;
3. relation patterns between discovered families;
4. vocabulary novelty and structural uncertainty;
5. independent observation support (duplicate entities/edges and reused observation IDs do not mature a hypothesis);
6. held-out evaluator with hidden latent truth isolated from learner input, exact-signature and identity-memorisation baselines, and separate relational metrics;
7. bounded information-gain probe selection that proposes probes but does not execute external actions;
8. an adapter to the existing E004.1P shared SQLite knowledge store and E005 append-only revision repository. Persisted outputs remain hypotheses and are never auto-validated.

The learner must not claim that co-occurrence proves causation or that an opaque token has a human semantic meaning.

## Evaluation protocol

Compare against:
- no-abstraction identity memorisation;
- feature-key-only and key/value signature clustering;
- graph-role-only and nearest-neighbour baselines;
- a combined simple-structural-cues baseline;
- shuffled-label and shuffled-feature negative controls;
- the E5 learner.

Measure by gate and held-out world:
- family assignment precision/recall against evaluator-only latent classes;
- relation-pattern precision/recall;
- transfer to unseen entity identities and novel token combinations;
- discovery sample cost and useful abstraction reuse;
- false merges and false splits;
- abstention rate, selective accuracy, descriptive confidence calibration (Brier score / expected calibration error), and novelty detection;
- false-merge and false-split pair counts;
- evidence trace completeness and deterministic reproducibility.

The evaluator owns latent classes and truth. Learner inputs must never include latent class IDs, hidden labels, future changes or scoring metadata. Publish raw counts and denominators; do not collapse results into one headline score.

## Safety and epistemic rules

- A discovered family or relation is a candidate abstraction, not an asserted real-world concept.
- Keep observations, hypotheses and validated knowledge distinct.
- Require independent evidence before promotion; correlated copies do not count as independent support.
- Preserve contradictory observations and unresolved alternatives.
- Never overwrite earlier evidence or abstraction versions.
- No autonomous external actions or live-web dependency.
- Keep SQLite/shared BRAIN-OS persistence integration for a later gate; do not create a parallel memory store.
- Do not use an LLM as an oracle or source of truth.

## Delivery sequence and current implementation

1. **E5.0 — Structural discovery prototype:** implemented with deterministic unit tests.
2. **E5.0.1 — Evidence independence:** implemented; maturity is based on distinct observation IDs, with separate entity/edge counts and regression tests for duplicate evidence.
3. **E5.1 — Hidden-label world and independent evaluator:** implemented as separate generator/evaluator modules. Latent truth is returned separately and never appears in learner snapshots. Evaluation includes held-out identities, family pairwise precision/recall/F1, relation-pattern metrics, exact-signature baseline, identity-memorisation baseline, and multi-seed aggregation.
4. **E5.2 — Identity/vocabulary transfer:** unseen identities and held-out value combinations are tested. Complete feature-token replacement is an explicit stress case: the learner should discover new candidate families rather than falsely claim cross-vocabulary transfer. Missing-feature tests require conservative splitting rather than unsupported merging.
5. **E5.3 — Relational/compositional abstraction:** relation patterns are grouped by discovered source/target families, not relation-token names; synthetic worlds vary opaque relation tokens across observations and evaluate relation-pattern transfer separately.
6. **E5.4 — Reduced environmental hints:** no object labels, class names, semantic descriptions, task labels or ontology are passed to the learner. Opaque feature/relation tokens are the only evidence. Full token replacement is treated as an identifiability limit, not a solved semantic generalisation problem.
7. **E5.5 — Active discovery and shared persistence:** a Bayesian expected-information-gain probe selector uses explicit hypothesis priors and outcome likelihoods to propose informative probes without executing them. SharedKnowledgeAdapter targets the existing E004.1P shared SQLite store and E005 append-only revision repository through injected interfaces; persisted items remain unvalidated hypotheses with observation provenance.
8. **E5.6 — Independent closure:** E5.6.1–E5.6.6 remove generator shortcuts and use overlapping compositional feature combinations, compare against stronger baselines and shuffled-feature controls, require explicit evidence provenance, implement Bayesian information gain, publish novelty/abstention/calibration/evidence diagnostics, and align Release Validation dependency setup. E5.6.7 independently re-reviewed the corrected generator, learner, evaluator, probe selector, tests, persistence integration and workflows; inspected raw denominators and evidence traces; and confirmed exact-head CI plus Release Validation. R1–R6 pass for the bounded synthetic prototype. The independent review record preserves the remaining semantic, real-world and probability-calibration limitations.

### Required closure gates

- No same-observation multiplicity can satisfy independent evidence thresholds.
- Held-out entity family and relation metrics are reported separately, with raw pair/pattern denominators.
- The learner must beat identity memorisation on recall and must not silently claim to outperform the exact-signature baseline where it does not.
- Vocabulary replacement and missing-feature tests must expose limits and avoid false certainty.
- Active probe selection must be deterministic and validate probability distributions.
- Shared persistence must be append-only, idempotent for unchanged evidence, revision-safe, and preserve hypothesis status.
- CI and Release Validation must run against the exact final commit; independent evaluation must use seeds and held-out observations not used to tune the learner.

Work autonomously through implementation and validation iterations. A gate closes only on exact-head CI plus independent review of code, protocol and evidence. Keep changes on this feature branch and PR draft/unmerged; no merge or protected-branch mutation without explicit user approval.

## Honest completion statement

E5 completion would establish bounded, reproducible open-world structure discovery and abstraction in the tested environments. It would not by itself establish human-level semantics, general causal understanding, real-world autonomy, consciousness or AGI.
