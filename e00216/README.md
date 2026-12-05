# E002.16 — Active Information Acquisition and Curiosity

## Question
Can a cell improve what it learns by actively selecting observations that reduce uncertainty, rather than following a fixed exploration schedule?

## Design
- 100 independent cells, five actions/resources and three recurring contexts.
- Each cell has private action-value estimates and a finite per-cell energy/observation budget.
- Every policy receives the same budget ceiling and action costs.
- Policies: random control, fixed epsilon exploration, uncertainty-driven sampling, expected information-gain sampling, and information-gain-per-cost sampling.
- Environments: stationary rewards, a context-specific reward shift, and persistently higher observation noise.
- Twenty-five paired seeds are used per environment.

Information gain is the expected reduction in Gaussian posterior uncertainty for the selected action. It is an information proxy, not a claim that the cell has human-like curiosity. The cost-aware policy divides expected information gain by the action's fixed acquisition cost.

## Run
```bash
npm test
npm start
```

## Interpretation cautions
This is a contextual bandit abstraction. It does not model biological neurons, DNA, consciousness or general intelligence. A policy can gain information without improving reward; both information efficiency and decision quality must be considered.