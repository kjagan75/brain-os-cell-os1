import { runCognitiveEngine } from "../runtime/cognitive-engine.mjs";
const createdAt = "2026-12-10T12:00:00.000Z";
const provenance = { sourceType: "imported_knowledge", sourceRef: "demo-fixture:thirukkural-391", recordedAt: createdAt };
// Teaching fixture: English is illustrative, not canonical; explanation is interpretation.
const memories = [
 {id:"kural-391-tamil",content:"கற்க கசடறக் கற்பவை கற்றபின் நிற்க அதற்குத் தக.",kind:"concept",status:"validated",confidence:1,tags:["Thirukkural","Kural 391","Tamil","original text","learning"],provenance,evidenceRefs:["fixture:thirukkural:391:tamil"]},
 {id:"kural-391-english-rendering",content:"Illustrative English rendering: Learn thoroughly what is worth learning; after learning it, live in a way that is worthy of that learning.",kind:"concept",status:"validated",confidence:0.9,tags:["Thirukkural","Kural 391","English","translation","learning"],provenance,evidenceRefs:["fixture:thirukkural:391:illustrative-rendering"]},
 {id:"kural-391-explanation",content:"Interpretive explanation: Learning is not complete through memorisation alone. A person should understand what is learned, remove confusion, and let that understanding guide their conduct.",kind:"rule",status:"validated",confidence:0.85,tags:["Thirukkural","Kural 391","explanation","interpretation","conduct"],provenance,evidenceRefs:["fixture:thirukkural:391:interpretation"]}
];
const criteria=["Preserve and identify the original Tamil couplet","Provide a clearly labelled English rendering","Explain the couplet and distinguish interpretation from source text"];
const capabilities=[
 {actionId:"language.identify-tamil-source",risk:"low",satisfiesCriteria:[criteria[0]],requiresValidatedKnowledge:["kural-391-tamil"],buildInput:()=>({operation:"identify original Tamil couplet",memoryIds:["kural-391-tamil"]})},
 {actionId:"language.render-english",risk:"low",satisfiesCriteria:[criteria[1]],requiresValidatedKnowledge:["kural-391-english-rendering"],buildInput:()=>({operation:"present illustrative English rendering",memoryIds:["kural-391-english-rendering"]})},
 {actionId:"language.explain-meaning",risk:"low",satisfiesCriteria:[criteria[2]],dependsOn:["language.render-english"],requiresValidatedKnowledge:["kural-391-explanation"],buildInput:()=>({operation:"explain meaning as interpretation",memoryIds:["kural-391-explanation"]})}
];
const registry=new Map(capabilities.map(item=>[item.actionId,{actionId:item.actionId,risk:item.risk}]));
export async function runThirukkuralKnowledgeDemo(){
 return runCognitiveEngine({taskId:"general-language-thirukkural-391",goal:"Present Thirukkural 391 in Tamil, render it in English, and explain its meaning",constraints:["Use only the supplied local knowledge fixture","Keep original Tamil, English rendering and interpretation separate","Do not present the illustrative English rendering as a canonical published translation","Do not claim external source verification"],successCriteria:criteria,createdAt,retrieveKnowledge:async query=>{if(query.taskId!=="general-language-thirukkural-391")throw new Error("unexpected task supplied to the Thirukkural demonstration adapter");return memories.map(item=>structuredClone(item));},capabilities,registry});
}
if(process.argv[1] && import.meta.url.endsWith(process.argv[1])){
 const result=await runThirukkuralKnowledgeDemo();
 const byId=new Map(result.cognition.knowledge.validatedEvidence.map(item=>[item.id,item]));
 console.log(JSON.stringify({goal:result.task.goal,input:{kural:391,tamil:byId.get("kural-391-tamil")?.content},output:{englishRendering:byId.get("kural-391-english-rendering")?.content,explanation:byId.get("kural-391-explanation")?.content},evidence:{validatedRecordIds:result.cognition.knowledge.validatedEvidence.map(item=>item.id),provisionalRecordIds:result.cognition.knowledge.provisional.map(item=>item.id),excludedRecordIds:result.cognition.knowledge.excluded.map(item=>item.id)},plan:result.planning.plan.actions,execution:result.execution.status,completion:result.completion.status,governance:result.governance},null,2));
}
