# P4.4B.1 — Shared language source registry and licence gate

## Purpose

Register versioned English/Tamil dictionary and grammar sources in BRAIN-OS, and block ingestion until each exact snapshot has verified rights, attribution, share-alike handling and an immutable checksum.

This is a capability of the existing shared P2 source/ingestion layer. It does not create a language-only database, new learning engine or translation pipeline.

## Implemented

- `brain-os/learning/licensed-source-registry.mjs` wraps the existing shared `BrainOsSourceRegistry`.
- `thirukkural/language-sources/manifest.v1.json` records English and Tamil Wiktionary plus UD English-EWT and Tamil-MWTT.
- The manifest pins the UD corpus revisions to full Git commit SHAs and records exact archive and licence-evidence URLs.
- Wiktionary sources require a dated dump revision and current per-edition MediaWiki rights evidence at acquisition time.
- The commercial-compatible profile admits CC BY-SA 4.0 and CC BY 4.0 only. A source must also confirm attribution and share-alike handling.
- Each acquired source payload must have a SHA-256 content checksum. The registry accepts `snapshotSha256` for raw source files and retains `archiveSha256` as a compatibility alias. A source cannot be converted into a P2 descriptor until the snapshot and licence checks pass.
- UD English-EWT is restricted to its CC BY-SA annotations/database-rights scope until the underlying web text has item-level rights review. Unclear third-party text must be excluded.
- UD Tamil-TTB is explicitly excluded from the commercial-compatible profile because its published licence is CC BY-NC-SA 3.0.
- Tamil Virtual Academy dictionary material remains excluded until a suitable licence or written permission is verified.
- Automated tests cover pinned revisions, checksum format, missing/unverified/incompatible licences, attribution/share-alike requirements, dynamic Wiktionary dump dates and third-party text review.

## Important boundary

The registry itself records and gates source admission; it does not download or parse material or decide linguistic truth. The Tamil MWTT acquisition adapter now downloads the pinned CoNLL-U file, LICENSE and README, verifies the expected CC BY-SA 4.0 notice and source-sentence permission acknowledgement, calculates SHA-256 over the downloaded CoNLL-U bytes, calls `recordSnapshot`, and passes the resulting descriptor into shared P2 ingestion. The end-to-end loader passed CI: 534 sentence blocks and 2,584 tokens were ingested, producing 10,030 persisted evidence-linked knowledge records with no rejected or unresolved observations. The same SQLite store was reopened and queried; all claims remained hypotheses.

The manifest records the UD commit pins; the acquisition adapter calculates the content checksum from the exact downloaded file bytes at runtime. It does not hard-code or invent a digest. Wiktionary dumps remain time-varying and require a dated dump and live rights evidence for every acquired snapshot.

## Source evidence checked for this registry

- UD English-EWT repository and its LICENSE/README: https://github.com/UniversalDependencies/UD_English-EWT
- Pinned English-EWT commit: https://github.com/UniversalDependencies/UD_English-EWT/commit/491be069d36e378f67c29f183699eea88308ea42
- UD Tamil-MWTT repository and its LICENSE/README: https://github.com/UniversalDependencies/UD_Tamil-MWTT
- Pinned Tamil-MWTT commit: https://github.com/UniversalDependencies/UD_Tamil-MWTT/commit/77650b3f37c4b88d8fab3e3873460ced43524f0d
- Wiktionary source rights policy: https://foundation.wikimedia.org/wiki/Terms_of_Use
- Wikimedia dump acquisition guidance: https://meta.wikimedia.org/wiki/Data_dumps

## Exit criteria

P4.4B.1 registry tests and the pinned Tamil MWTT acquisition/licence gate are validated in CI. The Tamil MWTT corpus loader is validated as an initial P4.4B.3 source adapter. No English/Tamil Wiktionary dictionary has yet been downloaded or ingested; P4.4B.2 remains outstanding, as do English EWT acquisition, bilingual sense mapping and runtime integration.
