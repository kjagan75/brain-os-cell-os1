# BRAIN-OS Chess — Codespaces API + mobile HTML

This increment separates the phone UI from the actual BRAIN-OS chess learner.

- **Codespaces:** Node.js API, K+R vs K rules, ChessQBrain and SQLite persistence.
- **Mobile:** static `ui/index.html`; it renders the board and sends moves over HTTPS JSON.
- **No learner code or weights run in the browser.**
- Existing benchmark, frozen results and prior branches are unchanged.

## Start the API in Codespaces or Windows PowerShell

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

In the Codespaces **Ports** tab, forward port 3000 and keep its visibility **Private**. Open the forwarded HTTPS URL on your phone. The API health check is available at `/health`. Enter the forwarded URL and the key printed by the PowerShell script into the mobile page.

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


## Enable and publish GitHub Pages (one-time setup)

The repository's GitHub Actions connection cannot enable Pages because that requires repository administration permission. Run this one-time setup from Windows PowerShell using your own GitHub CLI login:

```powershell
gh auth login
cd brain-os-v1/chess-e2e3
.\scripts\enable-and-deploy-pages.ps1
```

Sign in with an account that is an administrator/maintainer of this repository and has permission to manage Pages. The Python script checks the Pages site, creates it in GitHub Actions mode if needed (or updates its build mode), dispatches the publishing workflow on `brain-os-chess-pages`, waits for completion, and verifies the published URL. It uses GitHub CLI authentication; it does not ask for, save, or print a token.

The published page is expected at `https://kjagan75.github.io/brain-os-cell-os1/`. The script prints the verified URL only after a successful deployment. The Codespaces API remains a separate service and must be running on port 3000 for the game to connect.
