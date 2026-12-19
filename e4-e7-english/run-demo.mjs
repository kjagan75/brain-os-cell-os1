import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openEnglishLearner } from "./src/layered-english-learner.mjs";

const dir = await mkdtemp(join(tmpdir(), "brainos-english-demo-"));
const opened = await openEnglishLearner(join(dir, "knowledge.sqlite"));
try {
  const { learner } = opened;
  const training = {};
  training.level1 = await learner.trainAlphabet([
    { letter: "a", category: "vowel" }, { letter: "e", category: "vowel" }, { letter: "i", category: "vowel" },
    { letter: "b", category: "consonant" }, { letter: "c", category: "consonant" }, { letter: "d", category: "consonant" }
  ]);
  training.level2 = await learner.trainVocabulary([
    { word: "teacher", category: "noun" }, { word: "student", category: "noun" }, { word: "book", category: "noun" },
    { word: "learn", category: "verb" }, { word: "read", category: "verb" }, { word: "help", category: "verb" },
    { word: "kind", category: "adjective" }, { word: "quiet", category: "adjective" }
  ]);
  training.level3 = await learner.trainSyntax([{ order: "SVO" }, { order: "SVO" }, { order: "SVO" }]);
  training.level4 = await learner.trainTense([
    { base: "walk", past: "walked" }, { base: "help", past: "helped" }, { base: "play", past: "played" }, { base: "go", past: "went" }
  ]);
  training.level5 = await learner.learnSchoolFacts([
    "My school welcomes students", "Teachers explain lessons", "Students read books",
    "The library has many books", "Friends play games during breaks",
    "Students practise writing", "The classroom has desks", "Teachers help students"
  ]);
  const report = {
    training,
    heldOut: {
      letter: learner.classifyLetter("z"),
      unknownSymbol: learner.classifyLetter("?"),
      word: learner.classifyWord("teacher"),
      unseenWord: learner.classifyWord("astronaut"),
      newRegularVerb: learner.transformPast("jump"),
      unknownVerb: learner.transformPast("be"),
      newSentence: learner.composeSentence({ subject: "The pupil", verb: "opens", object: "a book" })
    },
    essay: learner.writeSchoolEssay({ targetWords: 100 }),
    assessment: learner.assessment()
  };
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} finally {
  await opened.close();
  await rm(dir, { recursive: true, force: true });
}
