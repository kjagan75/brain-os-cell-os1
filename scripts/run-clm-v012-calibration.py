import argparse
import json
import pathlib
import subprocess

EXPECTED_PROTOCOL = "CLM-V0.1.2-FROZEN-VALIDATION-PROTOCOL"

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True)
    parser.add_argument("--expected-commit", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    repo = pathlib.Path(args.repo).resolve()
    output = pathlib.Path(args.output).resolve()
    if output.exists(): raise SystemExit(f'Refusing to overwrite existing result: {output}')
    actual = subprocess.check_output(['git', '-C', str(repo), 'rev-parse', 'HEAD'], text=True).strip()
    if actual != args.expected_commit: raise SystemExit(f'Wrong commit: expected {args.expected_commit}, got {actual}')
    script = pathlib.Path(__file__).with_suffix('.ps1').resolve()
    if not script.exists(): raise SystemExit(f'PowerShell runner not found: {script}')
    command = ['pwsh', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', str(script), '-RepoPath', str(repo), '-ExpectedCommit', args.expected_commit, '-OutputPath', str(output)]
    completed = subprocess.run(command, text=True)
    if completed.returncode: raise SystemExit(f'PowerShell calibration failed with exit code {completed.returncode}')
    try: result = json.loads(output.read_text(encoding='utf-8-sig'))
    except Exception as exc: raise SystemExit(f'Calibration output is not valid JSON: {exc}')
    freeze = result.get('freezeRecord', {})
    if freeze.get('protocolId') != EXPECTED_PROTOCOL: raise SystemExit('Freeze protocol ID does not match the approved protocol.')
    if freeze.get('sourceCommit') != args.expected_commit: raise SystemExit('Freeze source commit does not match the approved commit.')
    print('CALIBRATION_VALIDATED')
    print('Candidate A:', json.dumps(freeze.get('candidateA', {}), sort_keys=True))
    print('Candidate B:', json.dumps(freeze.get('candidateB', {}), sort_keys=True))
    print('Result:', output)

if __name__ == '__main__': main()
