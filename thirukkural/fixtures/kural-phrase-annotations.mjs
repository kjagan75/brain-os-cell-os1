/**
 * Provisional phrase-level annotations for the seven live-Qwen test Kurals.
 *
 * These are structured learning candidates, not approved dictionary entries.
 * Tamil segmentation and glosses require independent Tamil-scholar/native-speaker
 * review before any record can be promoted to trusted BRAIN-OS knowledge.
 */
export const KURAL_PHRASE_ANNOTATIONS = Object.freeze({
  schemaVersion: 1,
  language: "ta",
  targetLanguage: "en",
  register: "classical",
  reviewStatus: "candidate_needs_tamil_reviewer",
  epistemicStatus: "hypothesis",
  sources: [
    {
      id: "cict-1982",
      role: "Tamil source text",
      url: "https://library.cict.in/api/storage/ebooks/thirukkural__with_english_couplets_1982.pdf#page=16"
    },
    {
      id: "pope-1886",
      role: "independent English verse reference",
      url: "https://www.projectmadurai.org/pm_etexts/pdf/pm0153.pdf#page=2"
    },
    {
      id: "drew-lazarus",
      role: "independent English prose reference and commentary",
      url: "https://www.projectmadurai.org/pm_etexts/pdf/pm0153.pdf#page=2"
    }
  ],
  kurals: [
    {
      number: 1,
      phrases: [
        { tamil: "அகர", glosses: ["the letter A"], role: "exemplar", note: "Opening letter; confirm classical grammatical analysis." },
        { tamil: "முதல", glosses: ["first", "foremost"], role: "priority" },
        { tamil: "எழுத்தெல்லாம்", glosses: ["among all letters", "of all letters"], role: "comparison domain" },
        { tamil: "ஆதி பகவன்", glosses: ["the Primordial One", "the First Divine One", "the eternal God"], role: "subject", ambiguity: "Religious/philosophical interpretation varies by commentator." },
        { tamil: "முதற்றே", glosses: ["is first indeed", "stands first"], role: "predicate" },
        { tamil: "உலகு", glosses: ["the world"], role: "domain" }
      ]
    },
    {
      number: 2,
      phrases: [
        { tamil: "கற்றதனால்", glosses: ["by learning", "by what has been learned"], role: "cause or means" },
        { tamil: "ஆய பயன்", glosses: ["resulting benefit", "fruit or use"], role: "semantic object" },
        { tamil: "என்கொல்", glosses: ["what is it?", "what benefit is there?"], role: "rhetorical question" },
        { tamil: "வாலறிவன்", glosses: ["the One possessed of pure knowledge", "the supremely wise one"], role: "referent", ambiguity: "Interpretation of the compound needs specialist review." },
        { tamil: "நற்றாள்", glosses: ["good feet", "noble feet"], role: "object of reverence" },
        { tamil: "தொழாஅர் எனின்", glosses: ["if one does not worship", "if they do not revere"], role: "condition" }
      ]
    },
    {
      number: 3,
      phrases: [
        { tamil: "மலர்மிசை", glosses: ["upon the flower", "upon the blossoming flower"], role: "locative phrase", ambiguity: "The image and referent of the flower have interpretive variation." },
        { tamil: "ஏகினான்", glosses: ["the One who went", "the One who passed"], role: "relative description" },
        { tamil: "மாணடி", glosses: ["glorious feet", "excellent feet"], role: "object" },
        { tamil: "சேர்ந்தார்", glosses: ["those who joined", "those who attained"], role: "relative subject" },
        { tamil: "நிலமிசை", glosses: ["upon the earth"], role: "locative phrase" },
        { tamil: "நீடுவாழ்வார்", glosses: ["will live long", "will flourish for long"], role: "predicate" }
      ]
    },
    {
      number: 6,
      phrases: [
        { tamil: "பொறிவாயில்", glosses: ["gates of perception", "sense-gates"], role: "compound noun" },
        { tamil: "ஐந்தவித்தான்", glosses: ["the One who subdued the five"], role: "referent", note: "The five are understood in the references as the senses or desires arising through them." },
        { tamil: "பொய்தீர்", glosses: ["free from falsehood", "without blemish"], role: "quality" },
        { tamil: "ஒழுக்க நெறி", glosses: ["path of conduct", "way of virtue"], role: "object/path" },
        { tamil: "நின்றார்", glosses: ["those who stand", "those who abide"], role: "relative subject" },
        { tamil: "நீடுவாழ்வார்", glosses: ["will live long", "will prosper long"], role: "predicate" }
      ]
    },
    {
      number: 7,
      phrases: [
        { tamil: "தனக்குவமை இல்லாதான்", glosses: ["the One who has no equal", "the incomparable One"], role: "referent" },
        { tamil: "தாள்", glosses: ["feet"], role: "object of attachment/reverence" },
        { tamil: "சேர்ந்தார்க்கல்லால்", glosses: ["except for those who have joined"], role: "restrictive condition" },
        { tamil: "மனக்கவலை", glosses: ["mental anxiety", "distress of mind"], role: "semantic object" },
        { tamil: "மாற்றல்", glosses: ["removing", "relieving"], role: "action" },
        { tamil: "அரிது", glosses: ["is difficult", "is rare"], role: "predicate" }
      ]
    },
    {
      number: 8,
      phrases: [
        { tamil: "அறவாழி", glosses: ["sea of virtue", "ocean of righteousness"], role: "metaphorical compound" },
        { tamil: "அந்தணன்", glosses: ["the gracious holy one", "the virtuous ascetic"], role: "referent", ambiguity: "Do not collapse this term to a single religious identity; commentarial readings differ." },
        { tamil: "தாள்", glosses: ["feet"], role: "object of attachment/reverence" },
        { tamil: "சேர்ந்தார்க்கல்லால்", glosses: ["except for those who have joined"], role: "restrictive condition" },
        { tamil: "பிறவாழி", glosses: ["sea of births", "ocean of existence"], role: "metaphorical object" },
        { tamil: "நீந்தல்", glosses: ["swimming across", "crossing"], role: "action" },
        { tamil: "அரிது", glosses: ["is difficult"], role: "predicate" }
      ]
    },
    {
      number: 9,
      phrases: [
        { tamil: "கோளில் பொறி", glosses: ["a sense organ without function", "a defective sense"], role: "simile source", ambiguity: "The compound's precise grammatical segmentation requires review." },
        { tamil: "குணமிலவே", glosses: ["is without use or quality"], role: "predicate quality" },
        { tamil: "எண்குணத்தான்", glosses: ["the One possessed of eight attributes"], role: "referent" },
        { tamil: "தாளை", glosses: ["the feet"], role: "object" },
        { tamil: "வணங்காத் தலை", glosses: ["the head that does not worship", "a head that does not bow"], role: "subject of comparison" }
      ]
    }
  ]
});
