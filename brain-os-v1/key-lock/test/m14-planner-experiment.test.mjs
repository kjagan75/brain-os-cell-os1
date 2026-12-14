import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runM14PlannerExperiment} from '../src/m14-planner-experiment.mjs';

test('M14 compares first-frontier control with goal-directed exploration on paired unseen layouts',()=>{
  const root=mkdtempSync(join(tmpdir(),'brain-os-m14-'));
  try {
    const report=runM14PlannerExperiment({
      controlDatabasePath:join(root,'control.sqlite'),
      treatmentDatabasePath:join(root,'treatment.sqlite'),
      trainingCases:Array.from({length:8},(_,i)=>({seed:8401+i,stratum:'train-'+i})),
      validationCases:Array.from({length:8},(_,i)=>({seed:9401+i,stratum:'valid-'+i}))
    });
    assert.equal(report.design.identicalSeedsAcrossArms,true);
    assert.equal(report.design.disjointTrainingValidation,true);
    assert.equal(report.design.separatePersistentDatabases,true);
    assert.equal(report.design.validationModelFrozen,true);
    assert.equal(report.validation.control.episodes,8);
    assert.equal(report.validation.goalDirected.episodes,8);
    assert.equal(report.validation.conventionalBaseline.episodes,8);
    assert.equal(report.comparison.pairedPairs,8);
    assert.equal(report.validation.goalDirected.safetyFailures,0);
    assert.equal(report.validation.control.safetyFailures,0);
    assert.ok(report.validation.goalDirected.successes>=0);
    assert.ok(Number.isFinite(report.comparison.meanActionsSaved));
  } finally {rmSync(root,{recursive:true,force:true});}
});
