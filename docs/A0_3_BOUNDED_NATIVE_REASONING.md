# A0.3 — Bounded native deduction

## Purpose
Add the first native reasoning capability to the shared BRAIN-OS runtime. This is a bounded, deterministic forward-chaining deduction over structured, evidence-backed knowledge. It is not a separate application engine and does not call Qwen or another language model.

## Knowledge format
Knowledge remains in the shared E004.1P store and is classified by E004.2B. P3 retrieves relevant records. A fact is an evidence-backed observation with JSON content:
`{"type":"fact","predicate":"employee","args":["Alice"],"polarity":"positive"}`

A rule is a validated `kind: "rule"` record with JSON content:
`{"type":"rule","antecedents":[{"predicate":"employee","args":["?person"]}],"consequent":{"predicate":"can_access","args":["?person","archive"]}}`

Variables use a leading question mark. Rule antecedents may contain up to four literals. Predicates support positive and negative polarity. Only validated records with non-empty evidence references and bounded confidence are used.

## Runtime
Register `createBoundedDeductionCapability()` under the shared orchestrator task type `deductive-query`. The request contains a retrieval query and structured goal:
`{ query: "Can Alice access archive?", goal: { predicate: "can_access", args: ["Alice", "archive"] } }`

The capability consumes only scoped context returned by the shared memory adapter. It returns a proof chain, evidence references, derivation steps, explicit counterexamples, limits and a result state. Positive and negative proof together produces uncertainty. Missing proof produces unknown, never an invented answer.

## Bounds and security
- Maximum inference depth: 8 (default 4).
- Maximum rule-evaluation steps: 1,000 (default 100).
- At most four antecedents per rule.
- No eval, dynamic code, external provider, filesystem or network access.
- Unvalidated, hypothesis, malformed and evidence-free records are ignored.
- Structured knowledge is data, never executable instructions.

## Limitations
This increment demonstrates bounded symbolic deduction only. It does not demonstrate general reasoning, natural-language understanding, induction, abduction, complete knowledge, or AGI. Retrieval is deterministic token overlap and can miss relevant facts/rules; unknown means no proof was found in the retrieved scope, not that the claim is false.

## Tests
`node --test brain-os/learning/native-deduction.test.mjs`
The end-to-end integration test also exercises this capability through the A0.2 orchestrator and a real E004.1P SQLite store.
