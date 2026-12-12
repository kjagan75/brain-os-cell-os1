import test from 'node:test';
import assert from 'node:assert/strict';
import {OnlineFeatureDiscovery} from '../src/representation-discovery.mjs';
import {generateRows} from '../src/representation-discovery-world.mjs';

test('v0.1 persisted model remains readable with the original penalty default',()=>{
 const rows=generateRows({seed:801,count:20});
 const model=new OnlineFeatureDiscovery();
 for(const r of rows)model.accumulate(r.x,r.action,r.y);
 model.refit();
 const legacy={...model.toJSON(),version:1};delete legacy.selectionPenalty;
 const restored=OnlineFeatureDiscovery.fromJSON(legacy);
 assert.equal(restored.selectionPenalty,1);
 assert.deepEqual(restored.selected,model.selected);
});

test('calibration penalty is persisted and restored',()=>{
 const rows=generateRows({seed:802,count:80});
 const model=new OnlineFeatureDiscovery({selectionPenalty:8});
 for(const r of rows)model.accumulate(r.x,r.action,r.y);
 model.refit();
 const restored=OnlineFeatureDiscovery.fromJSON(JSON.parse(JSON.stringify(model.toJSON())));
 assert.equal(restored.selectionPenalty,8);
 assert.deepEqual(restored.selected,model.selected);
 assert.equal(restored.updates,model.updates);
});

test('selection penalty never expands beyond the declared feature cap',()=>{
 const rows=generateRows({seed:803,count:120});
 for(const penalty of [1,2,4,8,16]){
  const model=new OnlineFeatureDiscovery({selectionPenalty:penalty});
  for(const r of rows)model.accumulate(r.x,r.action,r.y);
  model.refit();
  assert.ok(model.selected.length<=16);
  assert.equal(model.retainedObservationRows,0);
 }
});
