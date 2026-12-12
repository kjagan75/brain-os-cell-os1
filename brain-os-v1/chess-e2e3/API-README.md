# BRAIN-OS Chess — Codespaces API + mobile HTML

This increment separates the phone UI from the actual BRAIN-OS chess learner.

- **Codespaces:** Node.js API, K+R vs K rules, ChessQBrain and SQLite persistence.
- **Mobile:** static `ui/index.html`; it renders the board and sends moves over HTTPS JSON.
- **No learner code or weights run in the browser.**
- Existing benchmark, frozen results and prior branches are unchanged.

## Start the API in Codespaces

Use Node.js >=22.13 (Node 24 recommended):

```bash
cd brain-os-v1/chess-e2e3
npm test
BRAIN_OS_API_KEY="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")" npm start
```

Keep the generated key available for the phone page. The API listens on `0.0.0.0:$PORT` (default 3000). In the Codespaces **Ports** tab, forward port 3000 and keep its visibility **Private**. Open the forwarded HTTPS URL on your phone. The API page calls `/health`; use that URL and the same API key in the HTML page.

For a separate mobile HTML file, download `ui/index.html` from this branch and open it in your mobile browser. Enter the Codespaces forwarded URL and API key, then tap **Connect / New game**.

## API

All endpoints except health require `Authorization: Bearer <BRAIN_OS_API_KEY>`.

- `GET /health`
- `POST /api/game/new`
- `POST /api/game/:gameId/move` with JSON `{"from":"h8","to":"h7"}`

The API validates legal moves, chooses BRAIN-OS's response using the existing ChessQBrain, records feedback after the human reply, and stores learned weights/experiences in `brain-os-krk-memory.sqlite` (or `BRAIN_OS_DB`).

Game state is held in server memory and is lost when the API process restarts. SQLite learner memory persists. This is a single-process development API, not a production multi-user service. The bearer key is a shared development secret; do not expose the port publicly or share it. The API uses permissive CORS so a local HTML file on a phone can call it; bearer authentication is mandatory for game endpoints.

## Scope and validation

The rules and learner are reused unchanged from E2E-3. K+R vs K only; not general chess. No Stockfish or LLM. Benchmark and research results remain untouched. Run `npm test` before using the API.
