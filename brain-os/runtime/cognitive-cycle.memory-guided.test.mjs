import { createGoalTask } from "./goal-task.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { runCognitiveCycle } from "./cognitive-cycle.mjs";
const task = createGoalTask({id:"cognitive-reasoning-1",goal:"Explain the photosynthesis process",constraints:["Use supplied knowledge only"],successCriteria:["Identify the role of chlorophyll","Explain the role of sunlight"],createdAt:"2026-12-10T12:00:00.000Z"});
const provenance={sourceType:"experiment",sourceRef:"fixture:test",recordedAt:"2026-12-10T10:00:00.000Z"};
const records=[
{id:"chlorophyll",content:"Chlorophyll absorbs light energy in photosynthesis",kind:"concept",status:"validated",confidence:0.9,tags:["plant"],provenance,evidenceRefs:["source:chlorophyll"]},
{id:"sunlight",content:"Sunlight provides energy for photosynthesis",kind:"rule",status:"observed",confidence:0.8,tags:["plant"],provenance,evidenceRefs:[]},
{id:"counter",content:"Chlorophyll does not absorb light energy",kind:"hypothesis",status:"refuted",confidence:0.7,tags:["plant"],provenance,evidenceRefs:["review:counter"]},
{id:"unrelated",content:"The water cycle includes evaporation",kind:"concept",status:"validated",confidence:0.9,tags:[],provenance,evidenceRefs:["source:water"]}
];
test("ranks relevant memory in the cognitive path and exposes explainable scores",async()=>{
const result=await runCognitiveCycle({task,retrieveKnowledge:async()=>records});
assert.deepEqual(result.attention.selectedRecordIds,["chlorophyll","sunlight","counter"]);
assert.equal(result.stages.relevanceRanked,true);
assert.equal(result.reasoning.strategy,"deterministic_memory_guided_reasoning_v1");
assert.ok(result.reasoning.selectedMemories.every(item=>Number.isFinite(item.score)));
assert.deepEqual(result.reasoning.selectedMemories[0].scoreComponents.matchedContentTokens,["photosynthesis","chlorophyll"]);
assert.equal(result.memory.retrievedRecordCount,4);assert.equal(result.memory.selectedRecordCount,3);
});
test("keeps refuted knowledge visible without promoting it to evidence",async()=>{
const result=await runCognitiveCycle({task,retrieveKnowledge:async()=>records});
assert.deepEqual(result.knowledge.validatedEvidence.map(item=>item.id),["chlorophyll"]);
assert.deepEqual(result.knowledge.provisional.map(item=>item.id),["sunlight"]);
assert.deepEqual(result.knowledge.excluded.map(item=>item.id),["counter"]);
assert.equal(result.reasoning.selectedMemories.find(item=>item.recordId==="counter").status,"refuted");
});
test("surfaces contradiction paths and lexical knowledge gaps without resolving either",async()=>{
const input=[
{...records[0],retrievalTrace:{source:"direct",path:[]}},
{...records[2],retrievalTrace:{source:"associated",hop:1,path:[{id:"rel-contradiction",from:"chlorophyll",to:"counter",type:"contradicts",status:"proposed",confidence:0.6,evidenceRefs:[],traversal:"forward"}]}}
];
const result=await runCognitiveCycle({task,retrieveKnowledge:async()=>input});
assert.equal(result.reasoning.contradictions.length,1);assert.equal(result.reasoning.contradictions[0].status,"proposed");
assert.equal(result.reasoning.contradictions[0].reviewRequired,true);
assert.equal(result.reasoning.knowledgeGaps.length,1);
assert.equal(result.reasoning.knowledgeGaps[0].criterion,"Explain the role of sunlight");
assert.equal(result.reasoning.knowledgeGaps[0].status,"knowledge_gap");
assert.equal(result.completion.status,"not_evaluated");assert.deepEqual(result.openSuccessCriteria,task.successCriteria);
});
test("does not mistake lexical validated candidates for criterion satisfaction",async()=>{
const result=await runCognitiveCycle({task,retrieveKnowledge:async()=>records});
assert.ok(result.reasoning.criterionCoverage.every(item=>["candidate_found_not_verified","knowledge_gap"].includes(item.status)));
assert.equal(result.completion.status,"not_evaluated");
});
