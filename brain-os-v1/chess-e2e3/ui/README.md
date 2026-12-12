# BRAIN-OS Chess browser UI

Open `ui/index.html` in a modern browser. It is a self-contained HTML page and does not require Node.js, a server, dependencies, or an internet connection.

## Play
- You control the black king.
- BRAIN-OS controls the white king and rook.
- Select your black king, then a highlighted legal destination.
- BRAIN-OS responds automatically.
- The browser stores its eight learned weights and update/game counters in localStorage. They remain across refreshes and browser restarts on the same browser profile.
- Use **Reset learned memory** to clear that browser's saved weights and counters.

This browser UI is a lightweight interactive port of the E2E-3 K+R vs K experiment. It uses the same restricted piece set and eight hand-designed action features, with browser-local persistence rather than SQLite. It is not a full chess implementation or a strong chess engine. The research benchmark and its results remain separate and unchanged.
