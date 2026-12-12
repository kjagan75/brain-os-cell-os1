import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {OnlineFeatureDiscovery,candidateFeatures} from '../src/representation-discovery.mjs';
import {generateRows} from '../src/representation-discovery-world.mjs';
import {ClmSqliteStore} from '../src/clm-sqlite-store.mjs';

test('candidate grammar is bounded and uses only observable sensors and actions',()=>{
 const row=generateRows({seed:1,count:1})[0];
 assert.equal(candidateFeatures(row.x,row.action).length,64);
 assert.equal(Object.keys(row).sort().join(','),'action,x,y');
});
test('online learner discovers predictive nonlinear features without retaining rows',()=>{
 const mapSeed=20;
 const rows=generateRows({seed:21,mapSeed,count:700,actionMode:'isolated'}).concat(generateRows({seed:22,mapSeed,count:40,actionMode:'joint'}));
 const held=generateRows({seed:23,mapSeed,count:300,actionMode:'joint'});
 const model=new OnlineFeatureDiscovery();
 for(const row of rows)model.observe(row.x,row.action,row.y);
 const mae=held.reduce((s,r)=>s+Math.abs(r.y-model.predict(r.x,r.action)),0)/held.length;
 assert.ok(model.selected.length<=16);
 assert.ok(model.selected.length>11);
 assert.equal(model.retainedObservationRows,0);
 assert.ok(mae<0.15,`held-out MAE ${mae}`);
});
test('SQLite restart preserves selected representation and predictions exactly',()=>{
 const dir=mkdtempSync(join(tmpdir(),'clm-discovery-')),path=join(dir,'clm.sqlite');
 try{
  const model=new OnlineFeatureDiscovery();
  for(const row of generateRows({seed:31,count:500,actionMode:'isolated'}))model.observe(row.x,row.action,row.y);
  const probe=generateRows({seed:32,count:1})[0],expected=model.predict(probe.x,probe.action);
  const store=new ClmSqliteStore(path);store.save(model);store.close();
  const reopened=new ClmSqliteStore(path),restored=reopened.load();
  assert.deepEqual(restored.selected,model.selected);
  assert.equal(restored.predict(probe.x,probe.action),expected);
  assert.equal(restored.updates,model.updates);
  const next=generateRows({seed:33,count:1})[0];
  restored.observe(next.x,next.action,next.y);
  assert.equal(restored.updates,model.updates+1);
  assert.equal(restored.retainedObservationRows,0);
  reopened.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('null world does not require nonlinear feature selection',()=>{
 const rows=generateRows({seed:41,mapSeed:40,count:700,gamma:0,actionMode:'isolated'}).concat(generateRows({seed:42,mapSeed:40,count:40,gamma:0,actionMode:'joint'}));
 const model=new OnlineFeatureDiscovery();for(const r of rows)model.observe(r.x,r.action,r.y);
 assert.ok(model.selected.length<=16);
 assert.equal(model.retainedObservationRows,0);
});
