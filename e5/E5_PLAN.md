# E5 — Autonomous Knowledge Discovery, Abstraction and Open-World Learning

**Status:** Prototype implementation started on `e5-open-world-learning`, based on the E4 closure commit. Draft-only; no merge or protected-branch changes.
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

Each gate uses disjoint training, calibration and held-out worlds. Reduce hints between gates, not the underlying evidence integrity or evaluation quality.

## Prototype contract

The first implementation accepts only raw snapshots:
- opaque entity identifiers;
- arbitrary feature-key/value maps;
- opaque typed relations between entities;
- optional sequence/observation identifiers.

No ontology, class list, predicate list, action vocabulary, hidden scenario label or semantic answer is passed to the learner. Opaque tokens are treated as identifiers, not as meanings.

The prototype discovers:
1. recurring entity signatures and similarity-based families;
2. feature regularities with explicit support and observed alternatives;
3. relation patterns between discovered families;
4. vocabulary novelty and structural uncertainty.

The learner must not claim that co-occurrence proves causation or that an opaque token has a human semantic meaning.

## Evaluation protocol

Compare against:
- no-abstraction memorisation;
- exact-signature-only clustering;
- shuffled-feature/relation negative control;
- the E5 learner.

Measure by gate and held-out world:
- family assignment precision/recall against evaluator-only latent classes;
- relation-pattern precision/recall;
- transfer to unseen entity identities and novel token combinations;
- discovery sample cost and useful abstraction reuse;
- false merges and false splits;
- abstention/unknown calibration and novelty detection;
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

## Delivery sequence

1. **E5.0:** contract, isolated learner prototype, deterministic unit tests and benchmark fixture.
2. **E5.1:** hidden-label synthetic world generator and evaluator-only latent truth; compare baseline policies.
3. **E5.2:** held-out identity/vocabulary transfer and missing-feature stress.
4. **E5.3:** relational abstraction and compositional transfer under opaque tokens.
5. **E5.4:** sparse/no-hint discovery and active probe selection.
6. **E5.5:** append-only integration with shared BRAIN-OS knowledge/evidence lifecycle.
7. **E5.6:** independent evaluation, adversarial controls, regressions and closure review.

Work autonomously through implementation and validation iterations. A gate closes only on exact-head CI plus independent review of code, protocol and evidence. Keep changes on this feature branch and PR draft/unmerged; no merge or protected-branch mutation without explicit user approval.

## Honest completion statement

E5 completion would establish bounded, reproducible open-world structure discovery and abstraction in the tested environments. It would not by itself establish human-level semantics, general causal understanding, real-world autonomy, consciousness or AGI.
