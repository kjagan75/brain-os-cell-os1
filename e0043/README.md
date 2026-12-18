# E004.3 Evidence and Provenance

This milestone adds the evidence-ledger layer to the E004.1P SQLite store. See [E004.3 plan](E0043_PLAN.md) for the contract, test scope and limitations.

The implementation currently lives in `e0041p/src/evidence-ledger.mjs` so it can share the pinned SQLite dependency and database file without creating a second database or dependency installation path.
