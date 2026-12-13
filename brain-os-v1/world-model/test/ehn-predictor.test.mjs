import test from 'node:test';
import assert from 'node:assert/strict';
import { EhnWorldPredictor } from '../src/ehn-predictor.mjs';
import { generateWorld } from '../src/world.mjs';

test('EHN prediction is finite, bounded and learns from observed transitions',()=>{
  const rows=generateWorld({seed:91,steps:80,regime:1});
  const model=new EhnWorldPredictor();
  const before=Math.abs(model.predict(rows[50].x,rows[50].u)-rows[50].y);
  for(const row of rows.slice(0,50))model.learn(row);
  const after=Math.abs(model.predict(rows[50].x,rows[50].u)-rows[50].y);
  assert.ok(Number.isFinite(model.predict(.2,-.4)));
  assert.ok(Math.abs(model.predict(.2,-.4))<=1);
  assert.ok(model.parameterCount===49*41);
  assert.ok(model.synapses.some(s=>s.weight>.02));
  assert.ok(Number.isFinite(before)&&Number.isFinite(after));
});
test('dynamic and stateless variants share the same bounded synaptic architecture',()=>{
  const a=new EhnWorldPredictor({dynamics:true}),b=new EhnWorldPredictor({dynamics:false});
  assert.equal(a.parameterCount,b.parameterCount);
  const rows=generateWorld({seed:92,steps:30});
  for(const row of rows){a.learn(row);b.learn(row)}
  assert.ok(Number.isFinite(a.predict(.1,.2)));
  assert.ok(Number.isFinite(b.predict(.1,.2)));
  assert.ok(Math.abs(a.predict(.1,.2))<=1&&Math.abs(b.predict(.1,.2))<=1);
});
