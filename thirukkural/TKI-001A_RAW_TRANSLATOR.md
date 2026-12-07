# TKI-001A — Raw Tamil Translation Prototype

## Purpose
Demonstrate an actual raw-input-to-translation execution path, separate from the Kural-record validator.

## Current scope
- One explicitly supported input: Thirukkural 1.
- Small inspectable Tamil lexicon.
- A narrowly scoped sentence rule for the known couplet.
- Unknown words are reported; unsupported sentence structures do not receive invented translations.
- Output is a candidate, not an expert-approved translation.

## Run
From the repository root:

```bash
node --input-type=module -e 'import { translateTamil } from "./thirukkural/src/tamil-translator.mjs"; console.log(JSON.stringify(translateTamil("அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு."), null, 2));'
```

## Limitations
This is not a general Tamil translator. It does not yet implement broad Tamil morphology, sandhi analysis, syntax parsing, metre, context retrieval, or expert-reviewed lexical resources. The Kural-specific rule is deliberately explicit so the system does not pretend to understand unsupported verses.
