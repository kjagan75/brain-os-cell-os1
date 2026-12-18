import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { SqliteKnowledgeStore } from "../e0041p/src/sqlite-knowledge-store.mjs";
import { runEnglishExperiment, writeParagraph } from "./src/learner.mjs";

const filePath = resolve(process.env.BRAIN_OS_ENGLISH_DB ?? ".brain-os/english-learning.sqlite");
await mkdir(dirname(filePath), {recursive:true});
const store = new SqliteKnowledgeStore({filePath});
try {
  await store.open();
  const result = await runEnglishExperiment({store});
  result.sampleParagraph = writeParagraph({topic:"My School",facts:[
    {subject:"My school",verb:"be",object:"a welcoming place"},
    {subject:"I",verb:"learn",object:"many subjects"},
    {subject:"My teacher",verb:"help",object:"students"},
    {subject:"My friends",verb:"play",object:"games with me"}
  ]},result.model).paragraph;
  delete result.model.lexicon;
  console.log(JSON.stringify(result,null,2));
} finally {
  await store.close();
}
