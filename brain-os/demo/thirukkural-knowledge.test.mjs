import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { runThirukkuralKnowledgeDemo } from "./thirukkural-knowledge.mjs";
test("runs a Tamil-to-English knowledge task through the shared cognitive engine",async()=>{
 const r=await runThirukkuralKnowledgeDemo();
 assert.equal(r.engine,"brain-os-general-cognitive-engine");
 assert.equal(r.task.id,"general-language-thirukkural-391");
 assert.deepEqual(r.cognition.knowledge.validatedEvidence,[]);
 assert.deepEqual(r.cognition.knowledge.provisional.map(x=>[x.id,x.status]).sort((a,b)=>a[0].localeCompare(b[0])),[["kural-391-english-rendering","inferred"],["kural-391-explanation","inferred"],["kural-391-tamil","observed"]]);
 assert.deepEqual(r.cognition.knowledge.excluded,[]);
 assert.deepEqual(r.planning.plan.actions.map(x=>x.actionId),["language.identify-tamil-source","language.render-english","language.explain-meaning"]);
 assert.equal(r.planning.plan.actions[2].dependsOn.length,1);
 assert.equal(r.planning.trace.modelUsed,false);
 assert.equal(r.execution.status,"not_started");
 assert.equal(r.completion.status,"not_evaluated");
 assert.equal(r.governance.externalSideEffects,false);
});
test("is deterministic and separates translation from interpretation",async()=>{
 const a=await runThirukkuralKnowledgeDemo(),b=await runThirukkuralKnowledgeDemo();
 assert.deepEqual(a.cognition.attention,b.cognition.attention);
 assert.deepEqual(a.cognition.reasoning,b.cognition.reasoning);
 assert.deepEqual(a.planning,b.planning);
 const records=a.cognition.knowledge.provisional;
 assert.match(records.find(x=>x.id==="kural-391-english-rendering").content,/^Illustrative English rendering:/);
 assert.match(records.find(x=>x.id==="kural-391-explanation").content,/^Interpretive explanation:/);
});
test("CLI prints the actual Tamil input and both provisional response fields",()=>{
 const output=execFileSync(process.execPath,["brain-os/demo/thirukkural-knowledge.mjs"],{encoding:"utf8"});
 const parsed=JSON.parse(output);
 assert.match(parsed.input.tamil,/கற்க கசடறக் கற்பவை கற்றபின் நிற்க அதற்குத் தக/);
 assert.match(parsed.output.englishRendering,/^Illustrative English rendering:/);
 assert.match(parsed.output.explanation,/^Interpretive explanation:/);
 assert.deepEqual(parsed.evidence.validatedRecordIds,[]);
 assert.equal(parsed.execution,"not_started");
});
