# Sprint 1.1.4 — Model-driven planning

## Objective
Make the learned action-conditioned transition model influence decisions, use multi-step predictions where supported, and quantify exploration value and policy performance.

## Integrated design
The same Node.js runtime and SQLite store are retained. The cognitive loop remains observe → represent → predict → plan/act → learn → persist. No separate learner or planner service is introduced.

### Predictive planning
- A model state is position plus key possession, scoped to a layout ID.
- Each observed state/action pair stores its predicted next state and observation count.
- A breadth-first search traverses only supported model transitions to find a multi-step route to the known key or goal.
- The first action of that model-derived route is selected. If no supported model route exists, the agent falls back to its learned map and exploration policy.
- Unknown or unsupported transitions are not treated as known facts.

### Exploration value
For a candidate action, the implementation estimates information gain using:

IG_proxy(s,a) = 10 × U(s') + 3 × I[unknown(s')] + 2 / (1 + n(s,a))

Here U(s') is the number of unknown cells adjacent to the predicted/candidate next position, I[unknown(s')] is 1 when that next cell is not yet mapped, and n(s,a) is the number of observations for that state/action pair.

This is an explicitly weighted novelty/support heuristic, **not** Shannon entropy or a calibrated expected information gain. It is measured and logged so a later experiment can replace it with a better estimator.

### Layout isolation and holdout
Every generated world has a unique ID. Maps and transition keys are scoped to that ID, preventing one layout's coordinates from being silently reused as another layout's learned facts. Seeds vary the start row, key row and mandatory door row. Held-out seeds are evaluated from a clean database.

## Evaluation
The CI benchmark runs 20 held-out seeds with an equal 100-action budget for:
1. Learned policy: model-based multi-step route when supported, otherwise information-gain exploration.
2. Conventional baseline: observed-map shortest path plus nearest-frontier exploration.
3. Random baseline: deterministic pseudo-random valid action selection, without goal-directed routing.

The learned policy is additionally run a second time after closing and reopening SQLite. The report includes success rate, mean action count, max action count, information-gain proxy total, and number of model-driven decisions after restart.

The random baseline is allowed to fail; its failure rate is a meaningful comparison outcome. Learned and conventional planners must solve all held-out tasks within the budget. The benchmark does not assert that learned planning beats the conventional baseline; superiority must be established by the retained measurements, not assumed by the test.

## Acceptance
- 20/20 seed-varied layouts solved by the learned policy, with the mandatory door crossed.
- Restart restores supported predictions and produces model-driven multi-step decisions.
- Restarted learned run uses fewer actions than its own first learning run on the restart regression fixture.
- Equal-budget comparison report is retained by CI for 90 days.
- No changes to the earlier Sprint 1 experiments or estimator conclusions.

## Limitations
These are generated 5×5 deterministic grid tasks. The seed family varies task coordinates, not arbitrary topology or unknown physics. Transition planning is graph search over memorized deterministic transitions, not a learned general-purpose dynamics model. The information-gain score is a heuristic proxy. Results do not establish open-world representation learning, causal discovery, broad transfer, or AGI.
