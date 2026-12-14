import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { SemanticIntelligence } from '../src/semantic-intelligence.mjs';
import { CrossTaskKnowledge } from '../src/cross-task-knowledge.mjs';
import { ReliableAutonomy } from '../src/reliable-autonomy.mjs';
import { GeneralIntelligenceRuntime } from '../src/general-intelligence-runtime.mjs';

function fixture(run) {
  const dir=mkdtempSync(join(tmpdir(),'brain-os-m10-')), kernel=new GeneralCognitiveKernel(join(dir,'brain.sqlite'));
  try { run(kernel); } finally { kernel.close(); rmSync(dir,{recursive:true,force:true}); }
}

test('M10.1 learns typed concept profiles from repeated observations',()=>{
  fixture(kernel=>{
    const m10=new SemanticIntelligence(kernel);
    for(let i=0;i<6;i++) m10.recordExample('energy-task',{battery:i*10,enabled:i>2,mode:'eco'},
      {episodeId:'e'+i,outcome:i>2?'success':'failure'});
    const summary=m10.summary('energy-task');
    assert.equal(summary.featureCount,3);
    assert.equal(summary.outcomeEvidence.success,3);
    assert.equal(summary.profiles.find(x=>x.feature_path==='battery').value_type,'number');
    assert.equal(m10.concepts('energy-task',{battery:30,enabled:true,mode:'eco'}).battery.state,'positive');
  });
});

test('M10.2 proposes evidence-backed goals but never marks them verified',()=>{
  fixture(kernel=>{
    const m10=new SemanticIntelligence(kernel,{minimumExamples:3,minimumConfidence:0.6});
    for(let i=0;i<8;i++){const success=i>=4;m10.recordExample('delivery',
      {delivered:success,distance:success?10+i:1+i,safe:true},
      {episodeId:'s'+i,outcome:success?'success':'failure'});}
    const result=m10.proposeGoals('delivery');
    assert.equal(result.status,'proposals-available');
    assert.ok(result.proposals.some(p=>p.feature==='delivered'&&p.candidate==='prefer true'));
    assert.ok(result.proposals.every(p=>p.status==='proposed-not-verified'));
  });
});

test('M10.3 records repeated co-changing feature relationships',()=>{
  fixture(kernel=>{
    const m10=new SemanticIntelligence(kernel);
    const first=m10.recordTransition('machine',{ready:false,output:0,noise:0},{ready:true,output:5,noise:0});
    assert.equal(first.relationUpdates,1);
    const relation=m10.relations('machine')[0];
    assert.deepEqual([relation.leftFeature,relation.rightFeature],['output','ready']);
    assert.equal(relation.evidence,1);
  });
});

test('M10.4 withholds goal proposals when labelled evidence is insufficient',()=>{
  fixture(kernel=>{
    const m10=new SemanticIntelligence(kernel,{minimumExamples:3});
    for(let i=0;i<4;i++)m10.recordExample('uncertain',{flag:i%2===0},{episodeId:'u'+i,outcome:i===0?'success':'failure'});
    assert.equal(m10.proposeGoals('uncertain').status,'insufficient-evidence');
  });
});

test('M10.5 rejects conflicting reuse of an episode identity',()=>{
  fixture(kernel=>{
    const m10=new SemanticIntelligence(kernel);
    m10.recordExample('task',{x:1},{episodeId:'same',outcome:'success'});
    assert.throws(()=>m10.recordExample('task',{x:2},{episodeId:'same',outcome:'success'}),/different evidence/);
  });
});


test('M10.6 integrates with the M8 runtime and enforces the shared SQLite store',()=>{
  fixture(kernel=>{
    const knowledge=new CrossTaskKnowledge(kernel);
    const reliableAutonomy=new ReliableAutonomy(kernel,knowledge);
    const semanticIntelligence=new SemanticIntelligence(kernel);
    const engine={reliableAutonomy,runReliableGoal(){
      return {status:'completed',actions:0,mismatches:0,abstentions:0,safetyRejections:0,
        stopReason:null,concepts:{},decisions:[]};
    }};
    const runtime=new GeneralIntelligenceRuntime({kernel,knowledge,reliableAutonomy,engine,semanticIntelligence});
    const adapter={taskId:'m10-integrated',observe:world=>world,
      actions:()=>[],concepts:()=>({}),operators:()=>({}),actionPolicy:()=>({safe:true,risk:0}),
      isGoal:()=>true};
    const report=runtime.submit({requestId:'m10-integrated-1',taskId:'m10-integrated',
      goal:'Verify M10 report integration',successCriteria:['adapter verifies goal'],maxActions:2},
      {ready:true},adapter);
    assert.equal(report.goalVerified,true);
    assert.equal(report.semanticIntelligence.taskId,'m10-integrated');
    assert.equal(report.semanticIntelligence.goalProposals.status,'insufficient-evidence');
    assert.throws(()=>new GeneralIntelligenceRuntime({kernel,knowledge,reliableAutonomy,engine,
      semanticIntelligence:{db:{}}}),/share the existing SQLite database/);
  });
});
