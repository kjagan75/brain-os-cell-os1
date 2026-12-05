# E002.13 — Independent Knowledge Acquisition

E002.13 tests whether a cell can acquire experience, form a hypothesis, test it against an alternative, and retain validated knowledge for a later return to the same context. Cells have private experience and knowledge stores. There is no peer communication, shared reward, or central role assignment.

## Model

- 100 independent cells, each with a private capability profile.
- Five actions and three recurring contexts; each context appears twice across six windows.
- Cells observe only the outcome of the action they personally try.
- Each cell maintains context-specific action counts, reward estimates and private history.
- The hypothesis engine selects a candidate action and a current alternative after minimum evidence is available.
- It runs alternating candidate/incumbent trials. A candidate is retained only when its measured mean outcome exceeds the alternative by the configured margin.
- Retained knowledge is context-specific and can be reused when that context returns.
- The simulator knows the true expected outcome only for evaluation; cells never receive the oracle action or reward.

## Conditions

- `random`: random action selection; no learning.
- `local_ucb`: independent experience-based exploration and exploitation.
- `hypothesis_retention`: explicit hypothesis generation, comparative testing and retained context knowledge.
- `hypothesis_forgetting`: same lifecycle, but validated knowledge is discarded when the cell leaves that context.

## Metrics

Mean expected reward and regret against each cell's best possible action; per-context reward/regret; hypotheses generated, tested, accepted and rejected; retained knowledge count and accuracy; knowledge reuse and forgetting.

## Run

```bash
npm --prefix e00213 test
npm --prefix e00213 start
```

Root commands: `npm run test:e00213` and `npm run e00213`.

## Limits

This is a small synthetic contextual bandit with controlled, recurring contexts. Hypothesis acceptance uses a simple empirical margin, not a formal statistical significance test. It is an experiment in independent learning mechanics, not a model of biological cognition, consciousness or general intelligence.
