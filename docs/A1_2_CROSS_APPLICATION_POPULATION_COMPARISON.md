# A1.2 — Cross-application learning: population measure comparison

## Objective

Use the same shared BRAIN-OS chat, cognitive orchestrator, evidence gate, E004.1P memory and feedback lifecycle for a second application. The task is to compare two valid population measures without incorrectly treating their difference as a contradiction.

## Sources

1. CSO Ireland, table F1001, *Population at Each Census*, JSON-stat API:
   https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/F1001/JSON-stat/2.0/en
   The CSO census measure is the population present on Census Night, 3 April 2022.
2. World Bank, World Development Indicators, indicator SP.POP.TOTL:
   https://api.worldbank.org/v2/country/IRL/indicator/SP.POP.TOTL?date=2022&format=json&per_page=5
   This is a midyear population estimate.

The expected public figures for the demonstration are CSO Census 2022: 5,149,139 and World Bank 2022: 5,212,836. The live demo must fetch both current source records and fail if either does not match the candidate; these constants are not accepted as source evidence.

## Shared lifecycle

- Initial chat answer is an untrusted hypothesis.
- User feedback is stored as a scoped observation, never evidence.
- A structured comparison claim supplies both values.
- The resolver independently fetches the CSO and World Bank datasets.
- The verifier checks exact fixed source URLs, publisher/dataset identity, checksums, Ireland, 2022, unit and each measure-specific value.
- The evaluator requires a comparison question and both distinct sources.
- Promotion requires two independently verified sources.
- A canonical answer is generated from verified values and explicitly labels Census Night versus midyear estimate.
- The same SQLite store is reopened through a fresh chat adapter; the validated comparison must be reused without another provider call.

## Security and failure behaviour

- No caller-controlled URL, host, table, country or indicator.
- HTTPS fixed endpoints, redirects rejected, bounded timeout.
- JSON-stat dimension ambiguity, schema drift, missing values, invalid numbers, HTTP errors, source mismatch and candidate mismatch fail closed.
- The JSON-stat parser requires the year, national geography and population statistic dimensions to be unambiguous. It refuses to guess when a non-singleton dimension cannot be resolved.
- Source snapshots are hashed for mutation detection; the digest is not a publisher digital signature.
- No feedback text is treated as evidence. No model fine-tuning or separate engine.

## Limits

This is one narrow cross-source comparison application, not general statistical reasoning or multi-domain transfer. Two primary datasets support this comparison; the figures measure different concepts and dates. The deterministic evaluator is task-specific. A successful CI test with fixtures is not the same as a successful live API demonstration; the latter is required before claiming A1.2 live-source completion.
