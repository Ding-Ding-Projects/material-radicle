# Shared helpers for the Windows build scripts.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Root = Split-Path -Parent $PSScriptRoot
$DepsRoot = Join-Path $env:LOCALAPPDATA 'material-radicle\deps'

function Write-Phase([string]$text) { Write-Host ""; Write-Host "==> $text" -ForegroundColor Cyan }
function Write-Ok([string]$text) { Write-Host "    $text" -ForegroundColor Green }
function Fail([string]$text) { Write-Host "FAILED: $text" -ForegroundColor Red; exit 1 }

function Invoke-Checked([string]$what, [scriptblock]$block) {
  & $block
  if ($LASTEXITCODE -ne 0) { Fail "$what (exit code $LASTEXITCODE)" }
}

function Use-Node {
  $manifest = Get-Content (Join-Path $Root 'dependencies.json') -Raw | ConvertFrom-Json
  $nodeDir = Join-Path $DepsRoot "node-v$($manifest.node.version)-win-x64"
  if (-not (Test-Path (Join-Path $nodeDir 'node.exe'))) { Fail "Node $($manifest.node.version) is not downloaded. Run download-dependencies.bat first." }
  $env:PATH = "$nodeDir;$env:PATH"
  $env:npm_config_cache = Join-Path $DepsRoot 'npm-cache'
  Write-Ok "Using Node from $nodeDir ($(& (Join-Path $nodeDir 'node.exe') --version))"
}
