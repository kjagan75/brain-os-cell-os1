import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnlabelledSensorTask, scoreUnlabelledSensorTask, SENSOR_TOPOLOGIES } from '../src/unlabelled-sensor-environment.mjs';

const program={rules:[
  {archetype:0,actionToken:'u0',fact:'latent-a',requires:[],effectChannel:0},
  {archetype:1,actionToken:'u1',fact:'latent-b',requires:['latent-a'],effectChannel:1},
  {archetype:2,actionToken:'u2',fact:'latent-c',requires:['latent-b'],effectChannel:2}
]};

test('C.5.1 observations expose anonymous numeric sensors, not semantic categories or hidden programs',()=>{
  const task=createUnlabelledSensorTask({seed:71,program});
  const observation=task.observe(),serialized=JSON.stringify(observation);
  assert.equal(serialized.includes('archetype'),false);
  assert.equal(serialized.includes('latent-a'),false);
  assert.equal(serialized.includes('requires'),false);
  assert.equal(serialized.includes('targetId'),false);
  assert.ok(observation.objects.every(object=>!Object.hasOwn(object,'type')&&!Object.hasOwn(object,'label')&&!Object.hasOwn(object,'rule')));
  assert.ok(observation.objects.every(object=>object.features.length===8&&object.features.every(Number.isFinite)));
  assert.ok(observation.objects.every(object=>object.state.length===3));
});

test('C.5.1 environment is deterministic by seed and varies nuisance transforms across seeds',()=>{
  const a=createUnlabelledSensorTask({seed:72,program});
  const b=createUnlabelledSensorTask({seed:72,program});
  const c=createUnlabelledSensorTask({seed:73,program});
  assert.deepEqual(a.observe(),b.observe());
  assert.notDeepEqual(a.observe().objects[0].features,c.observe().objects[0].features);
});

test('C.5.1 anonymous action interventions reveal effects but not latent fact names',()=>{
  const task=createUnlabelledSensorTask({seed:74,program});
  const truth=scoreUnlabelledSensorTask(task);
  const [a,b]=truth.criticalEntityIds;
  const before=task.step({entityId:b,actionToken:'u1'});
  assert.equal(before.changed,false,'dependent action must fail before prerequisite');
  assert.equal(JSON.stringify(before).includes('latent-a'),false);
  const enabled=task.step({entityId:a,actionToken:'u0'});
  assert.equal(enabled.changed,true);
  assert.equal(enabled.observation.objects.find(object=>object.entityId===a).state[0],1);
  const dependent=task.step({entityId:b,actionToken:'u1'});
  assert.equal(dependent.changed,true);
  assert.equal(dependent.goalReached,false);
});

test('C.5.1 evaluator-only scorer remains separate and all topology families are available',()=>{
  assert.equal(SENSOR_TOPOLOGIES.length,4);
  const task=createUnlabelledSensorTask({seed:75,program,topology:'bridge'});
  const report=scoreUnlabelledSensorTask(task);
  assert.equal(report.topology,'bridge');
  assert.equal(report.criticalEntityIds.length,3);
  assert.equal(Object.hasOwn(task,'program'),false);
});

test('C.5.1 reset clears sensor state and permits a fresh episode',()=>{
  const task=createUnlabelledSensorTask({seed:76,program});
  const truth=scoreUnlabelledSensorTask(task);
  task.step({entityId:truth.criticalEntityIds[0],actionToken:'u0'});
  assert.ok(task.observe().objects.some(object=>object.state[0]===1));
  assert.ok(task.reset().objects.every(object=>object.state.every(value=>value===0)));
});
