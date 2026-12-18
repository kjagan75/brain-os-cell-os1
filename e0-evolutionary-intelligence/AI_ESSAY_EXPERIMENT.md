# E0 AI essay bridge — bounded language-generation experiment

This experiment connects the E0 autonomous gap-discovery loop to a small, auditable
language realiser. It is intentionally separate from the EN-001 JavaScript prototype.

## Run

```bash
python -m e0_foundation.essay_demo --db e0_ai_essay.sqlite3
pytest
```

The E0 agent discovers seven missing proposition keys, queries the benchmark
environment, and stores the structured values in SQLite. A small SVO grammar is
inferred from labelled role-order examples. The realiser retrieves the learned
propositions and applies that grammar to produce a 100-word paragraph. A generation
record stores the output, fact IDs, evidence sources, word count, grammar and
learning-step IDs.

## Boundaries

- No LLM or ChatGPT API is called by this implementation.
- No complete essay or target sentence is supplied to the realiser.
- The seven AI propositions are structured benchmark-fixture inputs. They are
  **not** independently discovered from the web and are not an externally verified
  knowledge corpus.
- Grammar induction is deliberately narrow: it identifies SVO role order from
  labelled examples. The sentence realiser is rule-based and uses explicit phrase
  fields; it is not general English understanding.
- This is evidence that E0 can acquire structured propositions, persist them,
  retrieve them after restart, and compose a constrained paragraph. It is not
  evidence of open-ended essay writing, independent factual research, or AGI.
- The E0 project currently disables genetic evolution; "evolutionary-intelligence"
  is the project name, not a claim that this essay was produced by genetic evolution.

The output must be treated as a prototype sample until the branch's exact-head
GitHub Actions validation and an independent review pass.
