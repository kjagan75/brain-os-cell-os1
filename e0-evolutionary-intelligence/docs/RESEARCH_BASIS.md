# E0 research basis and design decisions

This note records the research foundations used to select the first E0 mechanisms. It is not a claim that the prototype implements the full theories.

## 1. Homeostasis as a computational control problem

Hulme, Morville and Gutkin, "Neurocomputational theories of homeostatic control", Physics of Life Reviews (2019), DOI: https://doi.org/10.1016/j.plrev.2019.07.005

Design implication:
- Represent internal variables explicitly.
- Define acceptable operating bounds.
- Derive needs from deviations rather than inventing arbitrary task rewards.
- Treat homeostatic control as predictive regulation, not simply a fixed scalar reward.

E0 status: internal state variables and a basic integrity/resource guard exist. Predictive homeostatic control is not implemented.

## 2. Intrinsic motivation and learning progress

Aubret, Matignon and Hassas, "An Information-Theoretic Perspective on Intrinsic Motivation in Reinforcement Learning: A Survey", Entropy 25(2), 327 (2023), DOI: https://doi.org/10.3390/e25020327

Design implication:
- Distinguish novelty, surprise/prediction error, information gain and skill learning.
- Do not equate raw novelty with useful learning.
- Track learning progress and transfer, not only accumulated observations.
- Evaluate exploration under sparse feedback.

E0 status: a transparent uncertainty/knowledge-gap drive exists. Information gain, prediction-error learning progress and skill transfer are future work.

## 3. Intrinsic metacognitive learning

Liu and Van Der Schaar, "Position: Truly Self-Improving Agents Require Intrinsic Metacognitive Learning", ICML 2025, PMLR 267, pp. 81714–81727:
https://proceedings.mlr.press/v267/liu25cw.html

The paper separates metacognition into:
- Metacognitive knowledge: assess capabilities, tasks and learning strategies.
- Metacognitive planning: decide what and how to learn.
- Metacognitive evaluation: assess learning outcomes and improve future learning.

Design implication:
- E0 should progress from caller-supplied gaps to self-assessed capability gaps.
- Strategy selection should use evidence about prior outcomes.
- The system should measure whether its learning method improved, not merely whether it completed a toy task.

E0 status: autonomous selection from a finite synthetic concept inventory is implemented. Intrinsic capability assessment and adaptive learning-strategy selection are not yet implemented.

## 4. Competence awareness in unfamiliar environments

Valiente and Pilly, "Metacognition for Unknown Situations and Environments (MUSE)", Neural Networks 194 (2026), article 108131, DOI: https://doi.org/10.1016/j.neunet.2025.108131

Design implication:
- Estimate competence on a task rather than assume competence.
- Use self-assessment to guide strategy selection.
- Evaluate performance on unfamiliar or out-of-distribution tasks.

E0 status: reserved as a design direction; no MUSE implementation is copied.

## Engineering decision

Build in this order:
1. Persistent experience and knowledge records with provenance.
2. Measurable prediction and outcome evaluation.
3. Capability estimates with uncertainty.
4. Metacognitive planning and strategy selection.
5. Controlled candidate strategy evolution with held-out evaluation.

The first synthetic environment is deliberately finite and deterministic. It proves only that the code can discover a missing concept from an exposed inventory, query a bounded environment, store evidence, and resume after restart. It does not prove open-ended curiosity, broad knowledge acquisition, general reasoning, or AGI.
