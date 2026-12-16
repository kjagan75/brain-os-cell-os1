/**
 * Bridge from the learned M13/M15 mechanism model into the explicit RE v1 fact contract.
 * Only the observed/persisted transition estimate is imported. The rule derives a local
 * planning consequence; it does not assert universal truth.
 */
export function buildM16ReasoningInput(evidence) {
  if (!evidence || typeof evidence !== 'object') throw new TypeError('learned mechanism evidence is required');
  const prediction = evidence.learnedConveyorPrediction;
  if (!prediction || prediction.supported !== true ||
      !Number.isInteger(prediction.deltaX) || !Number.isInteger(prediction.deltaY)) {
    throw new Error('M16 requires a supported learned conveyor prediction');
  }
  if (typeof evidence.source !== 'string' || !evidence.source.trim()) {
    throw new TypeError('M16 evidence source is required');
  }
  const facts = [
    { id: 'm16:learned-transition', predicate: 'observed_transition',
      args: ['conveyor', 'right', prediction.deltaX, prediction.deltaY],
      status: 'observed', sourceRef: evidence.source },
    { id: 'm16:declared-movement-prior', predicate: 'declared_default_displacement',
      args: ['right', 1, 0], status: 'validated', sourceRef: 'fkm:basic-grid-movement-v1' }
  ];
  if (prediction.deltaX !== 1 || prediction.deltaY !== 0) {
    facts.push({ id: 'm16:changed-transition-context',
      predicate: 'transition_differs_from_declared_prior',
      args: ['conveyor', 'right'], status: 'observed', sourceRef: evidence.source });
  }
  return {
    facts,
    rules: [{
      id: 'm16:changed-transition-requires-replanning',
      premises: [
        { predicate: 'transition_differs_from_declared_prior', args: ['$tile', '$action'] },
        { predicate: 'observed_transition', args: ['$tile', '$action', '$dx', '$dy'] }
      ],
      conclusion: { predicate: 'planner_requires_replanning', args: ['$tile', '$action', '$dx', '$dy'] }
    }]
  };
}
