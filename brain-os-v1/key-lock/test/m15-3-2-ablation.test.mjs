import test from 'node:test';
import assert from 'node:assert/strict';
import {compareM1532Ablation} from '../src/m15-3-2-ablation.mjs';
const report=(rows,switches,mismatches=0,bfs=25)=>({
 perEpisodeDiagnostics:rows.map(x=>({seed:x[0],steps:x[1],success:x[2]??true,safetyPassed:x[3]??true,
   planning:{targetSwitches:switches,targetDistanceMeasured:10,targetDistanceDecreases:8}})),
 policyDiagnostics:{predictionMismatches:mismatches},
 validation:{conventionalBaseline:{meanActions:bfs}}
});
test('M15.3.2 pairs identical seeds and reports action wins, safety and target-switch reduction',()=>{
 const zero=report([[1,30],[2,32],[3,31]],4,0);
 const one=report([[1,29],[2,32],[3,30]],1,0);
 const result=compareM1532Ablation(zero,one);
 assert.equal(result.pairedSeeds,3);
 assert.equal(result.pairedActionComparison.meanActionsSavedByCostOne,2/3);
 assert.equal(result.targetSwitchesReduced,true);
 assert.equal(result.decision,'candidate benefit observed in this paired batch; independent replication required');
});
test('M15.3.2 refuses incomplete or mismatched paired seed sets',()=>{
 assert.throws(()=>compareM1532Ablation(report([[1,30],[2,31]],2),report([[1,29]],1)),/identical, complete/);
});
test('M15.3.2 blocks promotion when target-switch cost causes a safety regression',()=>{
 const zero=report([[1,30,true,true],[2,31,true,true]],3);
 const one=report([[1,29,true,false],[2,30,true,true]],1);
 assert.equal(compareM1532Ablation(zero,one).decision,'no promotion: target-continuity benefit not established in this paired batch');
});
