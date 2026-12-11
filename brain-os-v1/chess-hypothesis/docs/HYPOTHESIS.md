# BRAIN-OS Chess Hypothesis Experiment

Status: first end-to-end chess task prototype  
Principle: learn move preferences from experience; do not encode chess strategy as a lookup table.

## Falsifiable hypothesis

A small CPU-first system can receive a structured environment state, activate a population of hybrid feature neurons, associate the active representation with actions, update those associations from reward, retain them in local memory, and use learned associations to bias legal decisions in a new but related position.

This is a deliberately narrow first test of experience-based learning. Chess is the task environment, not evidence of AGI.

## What is supplied versus learned

| Capability | Supplied by implementation | Learned from experience |
|---|---|---|
| Board state and legal moves | chess.js rules library | Nothing |
| Feature vocabulary | Basic piece/action descriptors | Feature weights and their usefulness |
| Candidate scoring | Sum of active feature association weights | Which features predict positive reward |
| Feedback | Material change after the agent move and opponent reply | Reward-to-feature associations |
| Long-term memory | SQLite storage mechanism | Persisted weights and experience records |
| Strategy | No opening book, minimax, engine evaluation or pretrained model | Only simple rewarded move preferences |

The feature vocabulary is intentionally small and hand-specified. This first experiment therefore tests reward-based association and transfer, not autonomous invention of representations.

## Architecture

1. **Environment:** chess.js supplies FEN parsing, legal move generation, move application and terminal rules.
2. **Perception:** legal moves and visible board attributes are converted into feature tokens (moving piece, captured piece, destination zone/file, check, castle and promotion).
3. **Hybrid cells:** each active feature is passed through a threshold/leak/adaptation neuron from EHN-1.
4. **Action selection:** active feature-to-action association weights score legal candidate moves. Epsilon exploration prevents early tie-breaking from hiding useful actions.
5. **Learning:** after an action and the opponent reply, material change supplies a bounded reward. The reward updates weights for the selected move's active features.
6. **Memory:** SQLite stores every experience and the current feature weights. A fresh process can reload the learned state.

## Full end-to-end experiment

- Run repeated self-play games against a random legal-move opponent from the standard initial position.
- Run a controlled capture-learning episode to ensure the learner experiences positive and neutral outcomes for a common capture feature.
- Evaluate a different board layout containing the same tactical feature.
- Reload SQLite into a fresh brain and repeat the held-out probe.
- Run tests for legal action selection, reward update, held-out transfer, self-play experience logging and persistence.

## Controls and interpretation

- Untrained brain: all association weights start at zero.
- Random opponent: provides legal environment interaction, not strategic expertise.
- Held-out position: changes the location of the target and the attacking rook, so the exact move/FEN is not memorised.
- SQLite reload: checks that learned state survives process reconstruction.
- Epsilon exploration: distinguishes learning from a fixed first-legal-move policy.

A successful held-out capture preference is evidence of a learned feature association. It is not evidence of general chess strength, planning, autonomous concept formation, language understanding or AGI. The reward currently uses material change, and the feature vocabulary is supplied by the experimenter.

## Next scientific tests after this prototype

1. Compare trained brain with untrained and random policies across a fixed held-out tactical suite.
2. Add adversarial/defended captures and test whether the learner can reverse a previously useful preference.
3. Shuffle reward labels and verify that learning advantage disappears.
4. Measure score improvement over experience on positions never used for updates.
5. Only then expand the representation vocabulary or neuron population.
