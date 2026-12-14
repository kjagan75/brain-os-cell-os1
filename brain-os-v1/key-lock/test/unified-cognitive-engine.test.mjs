import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CognitiveLoopAgent } from '../src/cognitive-loop.mjs';
import { KeyLockEnvironment, exploreEpisode } from '../src/key-lock.mjs';
import { GenericCognitiveAgent, ResourceManagementEnvironment } from '../src/resource-management.mjs';
import { KeyLockTaskAdapter } from '../src/task-adapter.mjs';
import { ResourceManagementTaskAdapter } from '../src/resource-management-adapter.mjs';
import { UnifiedCognitiveEngine, UnifiedGoalExecutor } from '../src/unified-cognitive-engine.mjs';

function withDatabase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m39-'));
  try { return run(join(dir, 'brain.sqlite')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test('one engine and goal executor run a non-spatial resource task end to end', () => {
  withDatabase(path => {
    const spatial = new CognitiveLoopAgent(path);
    const discrete = new GenericCognitiveAgent(path);
    const engine = new UnifiedCognitiveEngine({ spatialAgent: spatial, discreteAgent: discrete });
    const adapter = new ResourceManagementTaskAdapter();
    const executor = new UnifiedGoalExecutor(engine, spatial.store.db);
    const environment = new ResourceManagementEnvironment({ seed: 3901 });
    const result = executor.execute(environment, { adapter, goalId: 'm39-resource-3901', maxSteps: 80 });
    assert.equal(result.status, 'completed');
    assert.equal(result.progress.delivered, 2);
    assert.ok(result.steps > 0);
    assert.equal(result.history.length, result.steps);
    engine.close();
  });
});

test('same engine interface routes spatial tasks through the spatial adapter', () => {
  withDatabase(path => {
    const spatial = new CognitiveLoopAgent(path);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(spatial.agent, seed, 220);
    const discrete = new GenericCognitiveAgent(path);
    const engine = new UnifiedCognitiveEngine({ spatialAgent: spatial, discreteAgent: discrete });
    const adapter = new KeyLockTaskAdapter();
    const environment = new KeyLockEnvironment({ seed: 3902 });
    const result = engine.cycle(environment, { adapter });
    assert.equal(result.acted, true);
    assert.ok(result.action);
    assert.equal(result.taskType, 'spatial');
    engine.close();
  });
});

test('unified goal progress and cognitive memories persist across restart', () => {
  withDatabase(path => {
    let spatial = new CognitiveLoopAgent(path);
    let discrete = new GenericCognitiveAgent(path);
    let engine = new UnifiedCognitiveEngine({ spatialAgent: spatial, discreteAgent: discrete });
    let executor = new UnifiedGoalExecutor(engine, spatial.store.db);
    const adapter = new ResourceManagementTaskAdapter();
    const environment = new ResourceManagementEnvironment({ seed: 3903 });
    const partial = executor.execute(environment, { adapter, goalId: 'm39-resume-3903', maxSteps: 2 });
    assert.equal(partial.status, 'paused');
    assert.equal(partial.steps, 2);
    engine.close();

    spatial = new CognitiveLoopAgent(path);
    discrete = new GenericCognitiveAgent(path);
    engine = new UnifiedCognitiveEngine({ spatialAgent: spatial, discreteAgent: discrete });
    executor = new UnifiedGoalExecutor(engine, spatial.store.db);
    const resumed = executor.execute(environment, { adapter, goalId: 'm39-resume-3903', maxSteps: 80 });
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.progress.delivered, 2);
    assert.ok(resumed.steps > partial.steps);
    engine.close();
  });
});

test('unified engine returns a consistent terminal result for either task type', () => {
  withDatabase(path => {
    const spatial = new CognitiveLoopAgent(path);
    const discrete = new GenericCognitiveAgent(path);
    const engine = new UnifiedCognitiveEngine({ spatialAgent: spatial, discreteAgent: discrete });
    const adapter = new ResourceManagementTaskAdapter();
    const environment = new ResourceManagementEnvironment({ seed: 3904, delivered: 2 });
    const result = engine.cycle(environment, { adapter });
    assert.equal(result.acted, false);
    assert.equal(result.stopReason, 'goal-reached');
    engine.close();
  });
});
