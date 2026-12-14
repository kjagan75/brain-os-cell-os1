import { resolve } from "node:path";
import { translateWithBrainOs } from "./src/brain-os-translation-runtime.mjs";

const samples = [
  "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.",
  "கற்றதனால் ஆய பயனென்கொல் வாலறிவன் நற்றாள் தொழாஅர் எனின்.",
  "மலர்மிசை ஏகினான் மாணடி சேர்ந்தார் நிலமிசை நீடுவாழ் வார்.",
  "வேண்டுதல் வேண்டாமை இலானடி சேர்ந்தார்க்கு யாண்டும் இடும்பை இல.",
  "இருள்சேர் இருவினையும் சேரா இறைவன் பொருள்சேர் புகழ்புரிந்தார் மாட்டு.",
  "பொறிவாயில் ஐந்தவித்தான் பொய்தீர் ஒழுக்க நெறிநின்றார் நீடுவாழ் வார்.",
  "தனக்குவமை இல்லாதான் தாள்சேர்ந்தார்க் கல்லால் மனக்கவலை மாற்றல் அரிது.",
  "அறவாழி அந்தணன் தாள்சேர்ந்தார்க் கல்லால் பிறவாழி நீந்தல் அரிது.",
  "கோளில் பொறியிற் குணமிலவே எண்குணத்தான் தாளை வணங்காத் தலை.",
  "பிறவிப் பெருங்கடல் நீந்துவர் நீந்தார் இறைவன் அடிசேராதார்."
];

const input = process.argv.slice(2).join(" ").trim();
const requests = input ? [input] : samples;
const filePath = resolve(process.env.BRAIN_OS_DB_PATH ?? ".brain-os/brain-os.sqlite");
for (const [index, text] of requests.entries()) {
  const response = await translateWithBrainOs({ text, filePath });
  process.stdout.write(JSON.stringify({
    sample: input ? "custom" : index + 1,
    ...response
  }, null, 2) + "\n");
}
