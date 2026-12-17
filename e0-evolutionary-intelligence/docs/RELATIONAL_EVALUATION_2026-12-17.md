# E0 held-out relational graph evaluation — 2026-12-17

## Purpose

Compare direct recall of an asserted target relation with the explicit two-edge composition rule on fresh graph instances. The benchmark randomises entity labels and fact ordering, and includes disconnected edges and wrong-relation noise.

## Protocol

- Each seed creates independent positive two-edge paths and negative queries whose second edge uses a different relation.
- Entity labels are seeded opaque identifiers, not a fixed training vocabulary.
- Facts are shuffled before insertion.
- The inference rule is fixed in advance: two asserted `link` edges sharing an intermediate entity derive `two_hop`.
- Direct recall searches only asserted `two_hop` facts.
- Inference searches the asserted graph and derives candidate `two_hop` conclusions.
- Positive and negative query labels are used only for scoring; they are not passed into the inference rule.
- Every seed uses a separate temporary SQLite database.

## Metrics

The evaluator reports precision, recall, specificity and F1 for direct asserted recall and two-hop inference, with confusion-matrix counts.

The default design uses 20 independent seeds and 8 positive plus 8 negative queries per seed (160 positive and 160 negative queries).

## Interpretation limits

A successful result demonstrates structural reuse of an explicitly supplied rule over unseen labels and resistance to the particular disconnected/wrong-relation noise included in this generator. It does not show that the system learned the rule, understands relation meanings, resolves ambiguity, handles arbitrary graph distributions, or generalises semantically. The synthetic generator is deliberately narrow; perfect scores are expected when implementation matches the declared rule.

This is a sanity gate before richer tests, not evidence of general reasoning or AGI.
