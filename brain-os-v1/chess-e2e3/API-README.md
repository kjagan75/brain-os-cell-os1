# BRAIN-OS Chess — Codespaces API + mobile HTML

This increment separates the phone UI from the actual BRAIN-OS chess learner.

- **Codespaces:** Node.js API, K+R vs K rules, ChessQBrain and SQLite persistence.
- **Mobile:** static `ui/index.html`; it renders the board and sends moves over HTTPS JSON.
- **No learner code or weights run in the browser.**
- Existing benchmark, frozen results and prior branches are unchanged.

## Automatic start in GitHub Codespaces

This API branch uses a minimal Node.js Codespaces container and does not install Docker-in-Docker or start Neo4j. That removes the Docker dependency from the mobile chess test environment; the separate E004.1G graph experiment and its Docker/Neo4j configuration remain unchanged on their own branch. The Codespace starts the API automatically on port 3000 after its container starts. The startup output prints the actual forwarded URL using the Codespace-provided `CODESPACE_NAME` environment variable (for example, `https://<CODESPACE_NAME>-3000.app.github.dev`); use the exact URL printed there rather than the display name you gave the Codespace. The launcher creates a persistent random API key in `$HOME/.config/brain-os/chess-api-key` (permissions restricted to your user), stores SQLite learner memory under `$HOME/.local/share/brain-os/`, and keeps startup logs in that data directory. The key is printed by the startup hook so you can copy it into the mobile chess page. The key is not stored in Git. Port 3000 is configured as **Private**; keep it private.

After changing to this branch, rebuild the Codespace once so the updated devcontainer configuration applies. On later starts, the API starts automatically. If the Codespace is stopped, the API is unavailable until it is started again.

## Start the API in Windows PowerShell

Use Node.js >=22.13 (Node 24 recommended). From the repository root in PowerShell:

```powershell
cd brain-os-v1/chess-e2e3
npm test
.\scripts\start-api.ps1
```

The PowerShell launcher generates a cryptographically random API key when one is not already set, prints it once for you to copy into the mobile HTML page, and starts the Node.js API. It defaults to port 3000 and stores learner state in `brain-os-krk-memory.sqlite`. You can override these values:

```powershell
.\scripts\start-api.ps1 -Port 3000 -Database ".\brain-os-krk-memory.sqlite"
```

The key is held in the PowerShell process environment; keep the terminal open while using the API. Stop the server with Ctrl+C.

Port 3000 is configured to forward automatically and remain **Private**. Copy the exact `Codespaces API URL` printed by the startup hook; if no URL is printed, open the Codespaces Ports tab and copy the forwarded address for port 3000. Open that HTTPS URL on your phone. The API health check is available at `/health`. Enter the forwarded URL and the key printed by the PowerShell script into the mobile page.

For a separate mobile HTML file, download `ui/index.html` from this branch and open it in your mobile browser. Enter the Codespaces forwarded URL and API key, then tap **Connect / New game**.

### Automated API integration test

The standard-library Python test starts the actual Node API with a temporary SQLite database, then checks health, authentication, illegal-move rejection, a legal human move and the BRAIN-OS reply:

```powershell
python .\scripts\api-smoke-test.py
```

BRAIN-OS CI runs this Python test after the Node unit tests and before the held-out chess benchmark. The Python script launches and terminates its own isolated API process; it does not connect to your live Codespace.

## API

All endpoints except health require `Authorization: Bearer <BRAIN_OS_API_KEY>`.

- `GET /health`
- `POST /api/game/new`
- `POST /api/game/:gameId/move` with JSON `{"from":"h8","to":"h7"}`

The API validates legal moves, chooses BRAIN-OS's response using the existing ChessQBrain, records feedback after the human reply, and stores learned weights/experiences in `brain-os-krk-memory.sqlite` (or `BRAIN_OS_DB`).

Game state is held in server memory and is lost when the API process restarts. SQLite learner memory persists. This is a single-process development API, not a production multi-user service. The bearer key is a shared development secret; do not expose the port publicly or share it. The API uses permissive CORS so a local HTML file on a phone can call it; bearer authentication is mandatory for game endpoints.

## Scope and validation

The rules and learner are reused unchanged from E2E-3. K+R vs K only; not general chess. No Stockfish or LLM. Benchmark and research results remain untouched. Run `npm test` before using the API.
