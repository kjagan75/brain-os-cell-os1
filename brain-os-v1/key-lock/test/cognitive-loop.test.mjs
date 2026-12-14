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
