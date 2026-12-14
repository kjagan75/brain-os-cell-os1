import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CognitiveLoopAgent } from '../src/cognitive-loop.mjs';
import { KeyLockEnvironment, exploreEpisode } from '../src/key-lock.mjs';

function withDatabase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m3-'));
  const path = join(dir, 'memory.sqlite');
  try { return run(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test('integrated cognitive cycle retrieves relevant episodes, predicts, acts, evaluates and persists provenance', () => {
  withDatabase(path => {
    const learner = new CognitiveLoopAgent(path);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(learner.agent, seed, 220);
    learner.close();

    const cognitive = new CognitiveLoopAgent(path);
    const environment = new KeyLockEnvironment({ seed: 1001 });
    let cycles = 0;
    while (!environment.done && cycles < 80) {
      const result = cognitive.cycle(environment);
      if (!result.acted) break;
      assert.ok(result.provenance.selectedAction);
      assert.equal(result.provenance.observedOutcome.nextHasKey,
        environment.observe().hasKey);
      cycles++;
    }
    assert.ok(cycles > 0);
    assert.equal(cognitive.decisionCount, cycles);
    assert.equal(cognitive.feedbackSummary.total, cycles);
    assert.equal(cognitive.feedbackSummary.evaluated, cycles);
    assert.ok(cognitive.retrievalCount > 0, 'expected retrieval of matching prior experiences');
    const stored = cognitive.store.db.prepare(
      'SELECT retrieved_ids_json, prediction_json, action, observed_json FROM cognitive_decisions ORDER BY id LIMIT 1'
    ).get();
    assert.ok(stored.action);
    assert.ok(JSON.parse(stored.retrieved_ids_json).length > 0);
    assert.ok(JSON.parse(stored.observed_json));
    cognitive.close();

    const restarted = new CognitiveLoopAgent(path);
    assert.equal(restarted.decisionCount, cycles);
    assert.equal(restarted.feedbackSummary.total, cycles);
    assert.ok(restarted.agent.model.contextCount > 0);
    restarted.close();
  });
});

test('retrieval ablation preserves the same shared planner and records empty retrieval provenance', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path, { retrievalEnabled: false });
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(cognitive.agent, seed, 220);
    const environment = new KeyLockEnvironment({ seed: 1002 });
    const result = cognitive.cycle(environment);
    assert.equal(result.acted, true);
    assert.equal(result.retrievedCount, 0);
    assert.equal(cognitive.retrievalCount, 0);
    assert.ok(cognitive.decisionCount > 0);
    cognitive.close();
  });
});


test('position-matched episodic memory resolves an ambiguous global transition for planning', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path);
    const add = (x, y, nextX, count) => {
      for (let step = 0; step < count; step++) {
        const observation = {
          seed: x * 10 + y, step, position: { x, y }, hasKey: false,
          goal: { x: 6, y: 0 }, grid: Array(7).fill('.......')
        };
        const nextObservation = {
          ...observation, position: { x: nextX, y }, step: step + 1
        };
        cognitive.store.record({
          observation, action: 'right', targetTile: '.', moved: nextX !== x,
          deltaX: nextX - x, deltaY: 0, nextObservation
        });
      }
    };
    add(2, 2, 3, 3);
    add(4, 4, 4, 3);

    const prediction = cognitive.agent.model.predict({
      targetTile: '.', hasKey: false, action: 'right', position: { x: 2, y: 2 }
    });
    assert.equal(prediction.supported, true);
    assert.equal(prediction.source, 'episodic-memory');
    assert.equal(prediction.deltaX, 1);
    assert.equal(prediction.confidence, 1);
    assert.equal(prediction.support, 3);
    cognitive.close();
  });
});


test('prediction feedback records mismatches and aggregates accuracy by prediction source', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path);
    const prediction = {
      supported: true, source: 'episodic-memory', confidence: 1,
      deltaX: 1, deltaY: 0, nextHasKey: false
    };
    const decision = cognitive.insertDecision.run(
      9001, 0, '2|2|0|.|right', '[]', JSON.stringify(prediction),
      'right', JSON.stringify({ deltaX: 0, deltaY: 0, nextHasKey: false }), 1
    );
    cognitive.insertFeedback.run(
      Number(decision.lastInsertRowid), 'episodic-memory', 1, 1, 0,
      JSON.stringify(prediction),
      JSON.stringify({ deltaX: 0, deltaY: 0, nextHasKey: false })
    );
    const summary = cognitive.feedbackSummary;
    assert.equal(summary.total, 1);
    assert.equal(summary.evaluated, 1);
    assert.deepEqual(summary.sources.map(row => ({ ...row })), [{
      source: 'episodic-memory', predictions: 1, matches: 0,
      mismatches: 1, meanError: 1, evaluated: 1
    }]);
    cognitive.close();
  });
});


test('disabling episodic retrieval also disables episodic predictions inside the planner', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path, { retrievalEnabled: false });
    for (let step = 0; step < 3; step++) {
      const observation = {
        seed: 777, step, position: { x: 2, y: 2 }, hasKey: false,
        goal: { x: 6, y: 0 }, grid: Array(7).fill('.......')
      };
      const nextObservation = {
        ...observation, position: { x: 3, y: 2 }, step: step + 1
      };
      cognitive.store.record({
        observation, action: 'right', targetTile: '.', moved: true,
        deltaX: 1, deltaY: 0, nextObservation
      });
    }
    const prediction = cognitive.agent.model.predict({
      targetTile: '.', hasKey: false, action: 'right',
      position: { x: 2, y: 2 }
    });
    assert.equal(prediction, null);
    cognitive.close();
  });
});
