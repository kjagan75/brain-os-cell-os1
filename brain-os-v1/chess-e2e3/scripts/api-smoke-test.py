#!/usr/bin/env python3
"""Black-box integration test for the BRAIN-OS E2E-3 HTTP API.

Starts the real Node API with an isolated temporary SQLite database, exercises
its HTTP contract, then terminates it. Uses only the Python standard library.
"""
from __future__ import annotations

import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
API_ENTRY = PROJECT / "src" / "api.mjs"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(url: str, *, key: str | None = None, payload: dict | None = None):
    headers = {}
    data = None
    method = "GET"
    if key is not None:
        headers["Authorization"] = f"Bearer {key}"
    if payload is not None:
        method = "POST"
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode()
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=4) as response:
            body = response.read()
            return response.status, json.loads(body) if body else {}
    except urllib.error.HTTPError as error:
        body = error.read()
        return error.code, json.loads(body) if body else {}


def wait_for_api(base: str, process: subprocess.Popen, timeout: float = 15) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"API exited early (code {process.returncode}).")
        try:
            status, body = request(base + "/health")
            if status == 200 and body.get("ok") is True:
                return
        except (OSError, TimeoutError, urllib.error.URLError):
            time.sleep(0.2)
    raise TimeoutError("BRAIN-OS API did not become healthy within 15 seconds.")


def main() -> int:
    if not API_ENTRY.is_file():
        raise FileNotFoundError(API_ENTRY)
    key = secrets.token_hex(32)
    port = free_port()
    base = f"http://127.0.0.1:{port}"

    with tempfile.TemporaryDirectory(prefix="brain-os-api-check-") as temp:
        env = os.environ.copy()
        env.update({
            "BRAIN_OS_API_KEY": key,
            "BRAIN_OS_DB": str(Path(temp) / "learner.sqlite"),
            "PORT": str(port),
        })
        process = subprocess.Popen(
            ["node", str(API_ENTRY)],
            cwd=PROJECT,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        try:
            wait_for_api(base, process)

            status, _ = request(base + "/api/game/new", payload={})
            assert status == 401, f"Unauthenticated create returned HTTP {status}"

            status, game = request(base + "/api/game/new", key=key, payload={})
            assert status == 201, f"New game failed: HTTP {status}, {game}"
            assert game["turn"] == "b", "Human should move first as Black"
            assert game["legalMoves"], "API did not return legal Black moves"

            status, error = request(
                base + f"/api/game/{game['gameId']}/move",
                key=key,
                payload={"from": "h8", "to": "h6"},
            )
            assert status == 422, f"Illegal move should return 422, got {status}: {error}"

            move = game["legalMoves"][0]
            status, reply = request(
                base + f"/api/game/{game['gameId']}/move",
                key=key,
                payload={"from": move["from"], "to": move["to"]},
            )
            assert status == 200, f"Legal move failed: HTTP {status}, {reply}"
            assert reply["turn"] == "b", "BRAIN-OS did not return the turn to the human"
            assert reply["lastBrainMove"], "BRAIN-OS did not return its move"
            assert reply["learner"]["storedEpisodes"] >= 0

            print("PASS: API health and authenticated game creation")
            print("PASS: unauthenticated requests rejected")
            print("PASS: illegal moves rejected")
            print(f"PASS: human move {move['from']}-{move['to']} accepted")
            print(f"PASS: BRAIN-OS reply {reply['lastBrainMove']['san']} returned")
            print("PASS: learner summary returned from the server")
            return 0
        finally:
            process.terminate()
            try:
                output, _ = process.communicate(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                output, _ = process.communicate()
            if process.returncode not in (0, -15, 143):
                print(output, file=sys.stderr)
                raise RuntimeError(f"API process exited with code {process.returncode}")


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
