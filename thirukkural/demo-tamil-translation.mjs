import { translateTamilSentence } from "./src/tamil-language.mjs";

const requests = [
  "நான் வீட்டிற்கு செல்கிறேன்",
  "அவன் புத்தகம் படிக்கிறான்",
  "அவள் தண்ணீர் குடிக்கிறாள்",
  "நான் தமிழ் பேசுகிறேன்",
  "நான் நேற்று சென்றேன்",
  "நீங்கள் எங்கே செல்கிறீர்கள்?"
];

for (const request of requests) {
  const response = translateTamilSentence(request);
  process.stdout.write(JSON.stringify({
    request,
    response: response.status === "candidate" ? response.translation : response.message,
    status: response.status
  }, null, 2) + "\n");
}
