param(
  [Parameter(Mandatory=$true)][string]$RepoPath,
  [Parameter(Mandatory=$true)][string]$ExpectedCommit,
  [Parameter(Mandatory=$true)][string]$OutputPath
)
$ErrorActionPreference = 'Stop'
$resolvedRepo = (Resolve-Path $RepoPath).Path
$actualCommit = (& git -C $resolvedRepo rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Unable to read experiment checkout commit.' }
if ($actualCommit -ne $ExpectedCommit) { throw "Wrong experiment commit. Expected $ExpectedCommit; found $actualCommit. Stopping." }
$calibrationScript = Join-Path $resolvedRepo 'brain-os-v1/world-model/src/clm-v012-calibration.mjs'
if (-not (Test-Path $calibrationScript)) { throw "Calibration module not found: $calibrationScript" }
$env:BRAIN_OS_SOURCE_COMMIT = $actualCommit
$absoluteOutput = [System.IO.Path]::GetFullPath($OutputPath)
if (Test-Path $absoluteOutput) { throw "Refusing to overwrite existing output: $absoluteOutput" }
& node --input-type=module -e "import { pathToFileURL } from 'node:url'; const m = await import(pathToFileURL(process.argv[1])); console.log(JSON.stringify(m.runClmV012Calibration(), null, 2));" $calibrationScript | Out-File -FilePath $absoluteOutput -Encoding utf8 -Width 4096
if ($LASTEXITCODE -ne 0) { throw "Calibration process failed with exit code $LASTEXITCODE" }
