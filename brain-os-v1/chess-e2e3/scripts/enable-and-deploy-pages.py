#!/usr/bin/env python3
"""Enable GitHub Pages for this repository and trigger the static chess UI deployment.

Requires GitHub CLI (gh) authenticated as a repository administrator/maintainer
with Pages write + Administration write permission. No token is stored or printed.
"""
import json
import shutil
import subprocess
import sys
import time

REPO = "kjagan75/brain-os-cell-os1"
BRANCH = "brain-os-chess-pages"
WORKFLOW = "deploy-chess-pages.yml"
API = f"repos/{REPO}/pages"


def run(args, *, check=True):
    p = subprocess.run(args, text=True, capture_output=True)
    if check and p.returncode:
        detail = (p.stderr or p.stdout).strip()
        raise RuntimeError(detail or f"Command failed: {' '.join(args)}")
    return p


def gh_api(method, endpoint, payload=None):
    cmd = ["gh", "api", "--method", method, endpoint,
           "-H", "Accept: application/vnd.github+json"]
    if payload:
        cmd += ["--input", "-"]
    p = subprocess.run(cmd, input=json.dumps(payload) if payload else None,
                       text=True, capture_output=True)
    return p


def main():
    if not shutil.which("gh"):
        raise RuntimeError("GitHub CLI 'gh' is not installed. Install it from https://cli.github.com/")
    run(["gh", "auth", "status"])
    print(f"Checking Pages configuration for {REPO} ...")
    get = gh_api("GET", API)
    if get.returncode == 0:
        print("Pages site already exists; setting its build source to GitHub Actions.")
        update = gh_api("PUT", API, {"build_type": "workflow"})
        if update.returncode:
            raise RuntimeError(update.stderr.strip() or update.stdout.strip())
    elif "404" in get.stderr or "Not Found" in get.stderr:
        print("Pages is not enabled; creating a workflow-based Pages site.")
        create = gh_api("POST", API, {"build_type": "workflow"})
        if create.returncode:
            raise RuntimeError(create.stderr.strip() or create.stdout.strip())
    else:
        raise RuntimeError(get.stderr.strip() or get.stdout.strip())

    print("Triggering the HTML deployment workflow ...")
    run(["gh", "workflow", "run", WORKFLOW, "--repo", REPO, "--ref", BRANCH])
    print("Waiting for the deployment run to appear ...")
    run_info = None
    for _ in range(30):
        p = run(["gh", "run", "list", "--repo", REPO, "--workflow", WORKFLOW,
                 "--branch", BRANCH, "--limit", "1",
                 "--json", "databaseId,status,conclusion,url,headSha"])
        items = json.loads(p.stdout or "[]")
        if items:
            run_info = items[0]
            break
        time.sleep(2)
    if not run_info:
        raise RuntimeError("Workflow was dispatched but no run appeared. Check the Actions tab.")

    run_id = str(run_info["databaseId"])
    print(f"Deployment run: {run_info.get('url', run_id)}")
    for _ in range(90):
        p = run(["gh", "run", "view", run_id, "--repo", REPO,
                 "--json", "status,conclusion,url"])
        run_info = json.loads(p.stdout)
        if run_info["status"] == "completed":
            if run_info["conclusion"] != "success":
                raise RuntimeError(f"Deployment failed ({run_info['conclusion']}). See {run_info.get('url')}")
            break
        time.sleep(5)
    else:
        raise RuntimeError(f"Deployment is still running. Check {run_info.get('url')}")

    site = gh_api("GET", API)
    if site.returncode:
        raise RuntimeError("Workflow succeeded but Pages site verification failed: " +
                           (site.stderr.strip() or site.stdout.strip()))
    details = json.loads(site.stdout)
    url = details.get("html_url") or "https://kjagan75.github.io/brain-os-cell-os1/"
    print("\nSUCCESS: GitHub Pages deployment completed.")
    print(f"HTML URL: {url}")
    print("The Codespaces API must still be running on port 3000 for a game to work.")
    print("Keep that forwarded Codespaces port Private and never share the API key.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (RuntimeError, KeyError, json.JSONDecodeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)
