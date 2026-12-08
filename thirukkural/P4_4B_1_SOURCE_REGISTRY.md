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
- Each acquired archive must have a SHA-256 checksum. A source cannot be converted into a P2 descriptor until the snapshot and licence checks pass.
- UD English-EWT is restricted to its CC BY-SA annotations/database-rights scope until the underlying web text has item-level rights review. Unclear third-party text must be excluded.
- UD Tamil-TTB is explicitly excluded from the commercial-compatible profile because its published licence is CC BY-NC-SA 3.0.
- Tamil Virtual Academy dictionary material remains excluded until a suitable licence or written permission is verified.
- Automated tests cover pinned revisions, checksum format, missing/unverified/incompatible licences, attribution/share-alike requirements, dynamic Wiktionary dump dates and third-party text review.

## Important boundary

The registry records and verifies source admission metadata. It does not download or parse a dictionary/corpus, calculate a checksum for a downloaded file, or assert that a source is linguistically correct. The later acquisition adapter must download the exact pinned artifact, calculate SHA-256, inspect the source's actual licence notices, call `recordSnapshot`, and only then pass the returned P2 descriptor into the shared ingestion pipeline.

The current manifest records the UD commit pins but intentionally has no archive checksum yet: checksums must be calculated from the actual downloaded bytes, never invented or copied from an unrelated mirror. Wiktionary dumps are time-varying and therefore require a dated dump and live rights evidence for every acquired snapshot.

## Source evidence checked for this registry

- UD English-EWT repository and its LICENSE/README: https://github.com/UniversalDependencies/UD_English-EWT
- Pinned English-EWT commit: https://github.com/UniversalDependencies/UD_English-EWT/commit/491be069d36e378f67c29f183699eea88308ea42
- UD Tamil-MWTT repository and its LICENSE/README: https://github.com/UniversalDependencies/UD_Tamil-MWTT
- Pinned Tamil-MWTT commit: https://github.com/UniversalDependencies/UD_Tamil-MWTT/commit/77650b3f37c4b88d8fab3e3873460ced43524f0d
- Wiktionary source rights policy: https://foundation.wikimedia.org/wiki/Terms_of_Use
- Wikimedia dump acquisition guidance: https://meta.wikimedia.org/wiki/Data_dumps

## Exit criteria

P4.4B.1 is code-complete when the registry and manifest tests pass. It is not a claim that any dictionary or grammar corpus has already been downloaded or ingested. P4.4B.2 and P4.4B.3 perform the actual acquisition and parsing.
