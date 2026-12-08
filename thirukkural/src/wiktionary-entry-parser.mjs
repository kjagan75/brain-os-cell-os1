const POS = new Map([
  ["noun", "noun"], ["proper noun", "proper-noun"], ["verb", "verb"],
  ["adjective", "adjective"], ["adverb", "adverb"], ["pronoun", "pronoun"],
  ["preposition", "preposition"], ["postposition", "postposition"],
  ["conjunction", "conjunction"], ["interjection", "interjection"],
  ["determiner", "determiner"], ["numeral", "numeral"], ["particle", "particle"],
  ["பெயர்ச்சொல்", "noun"], ["வினைச்சொல்", "verb"], ["பெயரடை", "adjective"],
  ["உரிச்சொல்", "adjective"], ["வினையடை", "adverb"], ["சுட்டுப்பெயர்", "pronoun"],
  ["இடைச்சொல்", "particle"]
]);
const NON_POS_HEADINGS = new Set([
  "etymology", "pronunciation", "translations", "derived terms", "related terms",
  "alternative forms", "synonyms", "antonyms", "references", "usage notes",
  "quotations", "descendants", "coordinate terms", "see also", "anagrams",
  "further reading", "conjugation", "declension", "compounds", "statistics"
]);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

function cleanWikitext(value) {
  let result = String(value ?? "");
  for (let pass = 0; pass < 8; pass += 1) {
    const next = result.replace(/\{\{[^{}]*\}\}/g, " ");
    if (next === result) break;
    result = next;
  }
  return result
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/'{2,5}/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTranslations(line, targetLanguage) {
  const escaped = targetLanguage.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp("\\{\\{(?:t\\+?|t-check|tt|t-simple|l|m)\\s*\\|\\s*" +
    escaped + "\\s*\\|\\s*([^|}]+)", "gi");
  const terms = [];
  for (const match of line.matchAll(pattern)) {
    const term = cleanWikitext(match[1]);
    if (nonEmpty(term)) terms.push(term);
  }
  return terms;
}

/**
 * Conservative Wiktionary wikitext extractor. It emits candidate senses only
 * from a recognized language section and part-of-speech heading. Unsupported
 * templates and unparsed sections are left untouched rather than guessed.
 */
export function parseWiktionaryEntry(wikitext, { languageCode, targetLanguage } = {}) {
  if (typeof wikitext !== "string") throw new TypeError("Wiktionary wikitext must be a string");
  if (!["en", "ta"].includes(languageCode) || !["en", "ta"].includes(targetLanguage) ||
      languageCode === targetLanguage) {
    throw new TypeError("source and target language must be different supported language tags");
  }
  const languageNames = languageCode === "en" ? ["English"] : ["Tamil", "தமிழ்"];
  const senses = [];
  let inLanguage = false;
  let currentPos = null;
  let currentSense = null;
  let senseIndex = 0;

  for (const line of wikitext.split(/\r?\n/)) {
    const heading = line.match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
    if (heading) {
      const level = heading[1].length;
      const title = heading[2].trim();
      if (level === 2) {
        inLanguage = languageNames.some(name => title.toLowerCase() === name.toLowerCase());
        currentPos = null;
        currentSense = null;
        continue;
      }
      if (!inLanguage) continue;
      const mappedPos = POS.get(title.toLowerCase());
      if (mappedPos) {
        currentPos = mappedPos;
        currentSense = null;
        continue;
      }
      if (level <= 3 && !NON_POS_HEADINGS.has(title.toLowerCase()) &&
          !/^etymology\s+\d+$/i.test(title)) {
        currentSense = null;
      }
      if (/^etymology\s+\d+$/i.test(title)) currentSense = null;
      continue;
    }
    if (!inLanguage || !currentPos) continue;

    const definition = line.match(/^(#+)\s*(.*)$/);
    if (definition && !/^[:*]/.test(definition[2])) {
      const cleaned = cleanWikitext(definition[2]);
      currentSense = {
        pos: currentPos,
        definition: cleaned,
        translations: extractTranslations(definition[2], targetLanguage),
        senseIndex: ++senseIndex
      };
      if (nonEmpty(cleaned)) senses.push(currentSense);
      else if (!extractTranslations(definition[2], targetLanguage).length) currentSense = null;
      continue;
    }
    if (currentSense) {
      const translations = extractTranslations(line, targetLanguage);
      for (const term of translations) {
        if (!currentSense.translations.includes(term)) currentSense.translations.push(term);
      }
    }
  }

  return senses.filter(sense => nonEmpty(sense.definition) || sense.translations.length > 0)
    .map(sense => ({
      ...sense,
      translations: [...sense.translations],
      section: sense.pos + "-sense-" + sense.senseIndex
    }));
}
