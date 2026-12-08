# A1.0 — Controlled learning from feedback

## Objective

Demonstrate a complete learn-and-recall loop inside the existing shared BRAIN-OS chat application. Feedback is an observation that can trigger review of a proposed revision; it is never ground truth or evidence for its own correction.

## Lifecycle

1. A chat request runs through the A0.7 shared cognitive orchestrator and E004.1P/E004.2B/P3 memory path.
2. The user records `useful`, `incorrect` or `incomplete` feedback. BRAIN-OS stores it as a scoped `observation`, with `user_input` provenance, `hypothesis` status and no evidence references.
3. The user submits a proposed revised answer through `learnFromFeedback` (CLI: `/learn <proposed answer>`).
4. BRAIN-OS resolves the feedback record by ID within the authenticated application/principal/partition scope. Missing, malformed or cross-scope observations are rejected.
5. The proposed answer is passed to the configured independent candidate validator with the original query. The feedback comment and rating are deliberately not passed as evidence or as validator context.
6. Promotion requires validator status `validated`, at least one evidence reference not equal to the feedback record (and not a `chat-feedback:` reference), and confidence >= 0.8. Otherwise the candidate remains a hypothesis with no evidence references.
7. A revision is stored in the same E004.1P database, with lineage to the feedback observation. A repeated attempt using the same feedback observation is idempotently rejected as a duplicate.
8. Exact validated-memory retrieval checks the newest matching record first. After SQLite close/reopen, the newer validated revision can be reused; a hypothesis cannot be reused as a direct answer.

## Shared architecture boundaries

- No second learning engine, memory database, or application-specific intelligence runtime is introduced.
- The chat adapter delegates to the existing shared cognitive runtime and scoped E004.1P/E004.2B/P3 memory adapter.
- The independent validator is injected through the existing shared validation port. Qwen is not an evidence authority and is not required for this feedback-learning path.
- Feedback and proposed revisions remain in the same principal/application/partition scope.
- The feedback text is treated as untrusted user input. It is not executed and is not supplied to the evidence validator.

## Running

- `npm run brain-os:chat`
- Ask a question.
- Enter `/feedback incorrect <comment>` or `/feedback incomplete <comment>`.
- Enter `/learn <proposed corrected answer>`.

The default development CLI does not configure a live independent evidence resolver. In that configuration, a proposed correction is retained as a hypothesis and is not promoted. A host must inject a properly authenticated evidence resolver, verifier and evaluator before promotion can occur.

## Validation

The A1.0 tests use real temporary E004.1P SQLite databases for persistence, scoped lookup, restart and latest-version reuse. Deterministic injected validator test doubles exercise the policy wiring; they do not prove real-world source authenticity or the truth of a correction.

Coverage includes:
- validated correction supersedes the older exact answer and is reused after reopen;
- feedback comments are not passed to the validator;
- feedback cannot serve as its own evidence;
- missing validator and validator failure retain only hypotheses;
- hypotheses are not reused as direct answers;
- cross-principal/partition feedback lookup is denied;
- replaying an already processed feedback observation does not create another revision.

## Security and correctness limits

- A passing test double proves the pipeline wiring only. Production promotion depends on a real resolver/verifier/evaluator that independently authenticates sources, checks relevance and contradictions, and evaluates the domain-specific claim.
- The current CLI uses local development identity. It is not a production multi-user authentication boundary.
- The current revision policy allows one processed revision per feedback observation; submit new feedback to request a later revision.
- This increment does not implement automatic model training, Qwen fine-tuning, generalisation, autonomous learning, or AGI.
- It does not yet provide a general contradiction-resolution policy across independently sourced facts or automatic rollback. The previous record remains in history; newest validated exact match is preferred.
