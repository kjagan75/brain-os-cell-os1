import test from "node:test";
import assert from "node:assert/strict";
import { translateTamilSentence } from "../src/tamil-language.mjs";

// Blind evaluation: Kurals 2–9 are inputs only. No vocabulary or verse-specific
// rules are added here. The current engine decides what it can recognise.
const kurals = [
  { number: 2, tamil: "கற்றதனால் ஆய பயனென்கொல் வாலறிவன் நற்றாள் தொழாஅர் எனின்." },
  { number: 3, tamil: "மலர்மிசை ஏகினான் மாணடி சேர்ந்தார் நிலமிசை நீடுவாழ் வார்." },
  { number: 4, tamil: "வேண்டுதல் வேண்டாமை இலானடி சேர்ந்தார்க்கு யாண்டும் இடும்பை இல." },
  { number: 5, tamil: "இருள்சேர் இருவினையும் சேரா இறைவன் பொருள்சேர் புகழ்புரிந்தார் மாட்டு." },
  { number: 6, tamil: "பொறிவாயில் ஐந்தவித்தான் பொய்தீர் ஒழுக்க நெறிநின்றார் நீடுவாழ் வார்." },
  { number: 7, tamil: "தனக்குவமை இல்லாதான் தாள்சேர்ந்தார்க் கல்லால் மனக்கவலை மாற்றல் அரிது." },
  { number: 8, tamil: "அறவாழி அந்தணன் தாள்சேர்ந்தார்க் கல்லால் பிறவாழி நீந்தல் அரிது." },
  { number: 9, tamil: "கோளில் பொறியிற் குணமிலவே எண்குணத்தான் தாளை வணங்காத் தலை." }
];

test("blind current-engine evaluation for Thirukkural 2–9", () => {
  const results = kurals.map(({ number, tamil }) => {
    const response = translateTamilSentence(tamil);
    return {
      kural: number,
      request: tamil,
      status: response.status,
      translation: response.translation ?? null,
      literalTranslation: response.literalTranslation ?? null,
      naturalTranslation: response.naturalTranslation ?? null,
      unknownTokens: response.unknownTokens ?? [],
      message: response.message ?? null,
      analysis: response.analysis ?? []
    };
  });

  process.stdout.write("BRAIN-OS BLIND KURAL 2–9 RESULTS\\n");
  process.stdout.write(JSON.stringify(results, null, 2) + "\\n");
  assert.equal(results.length, 8);
  assert.deepEqual(results.map(item => item.kural), [2, 3, 4, 5, 6, 7, 8, 9]);
});
