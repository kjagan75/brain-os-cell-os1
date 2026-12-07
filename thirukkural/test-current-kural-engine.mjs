import { translateTamilSentence } from "./src/tamil-language.mjs";

const kural = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";
const result = translateTamilSentence(kural);
process.stdout.write(JSON.stringify(result, null, 2) + "\n");
if (result.status !== "partial") process.exitCode = 1;
