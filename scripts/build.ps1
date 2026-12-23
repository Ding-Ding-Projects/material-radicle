# Builds both desktop apps from a fresh checkout: tools, packages, tests, web app, unpacked apps
# (the Material Radicle client in desktop\ and Material Radicle Deploy in deployer\).
param([switch]$Silent, [switch]$Run, [switch]$NoPublish)
. (Join-Path $PSScriptRoot 'common.ps1')

Write-Phase 'Fetching tools'
& (Join-Path $PSScriptRoot 'download-dependencies.ps1') -Silent
if ($LASTEXITCODE -ne 0) { Fail 'download-dependencies failed' }
Use-Node
Push-Location $Root
try {
  Write-Phase 'Installing packages (npm ci)'
  Invoke-Checked 'npm ci' { npm ci --no-audit --no-fund }
  Write-Phase 'Running tests'
  Invoke-Checked 'npm test' { npm test }
  Write-Phase 'Building the web app'
  Invoke-Checked 'web app build' { npm run build -w ui }
  Write-Phase 'Building the desktop app'
  Push-Location (Join-Path $Root 'desktop')
  try {
    Invoke-Checked 'copy web app' { npm run prepare-ui }
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
    Invoke-Checked 'electron-builder --dir' { npx electron-builder --win --dir --publish never }
  } finally { Pop-Location }
  $exe = Join-Path $Root 'desktop\release\win-unpacked\Material Radicle.exe'
  if (-not (Test-Path $exe)) { Fail "The build said it finished but $exe is missing." }
  Write-Ok "Built: $exe"
  Write-Phase 'Building Material Radicle Deploy'
  Push-Location (Join-Path $Root 'deployer')
  try {
    Invoke-Checked 'pack the source and build the page' { npm run prepare-app }
    Invoke-Checked 'electron-builder --dir (deploy app)' { npx electron-builder --win --dir --publish never }
  } finally { Pop-Location }
  $deployExe = Join-Path $Root 'deployer\release\win-unpacked\Material Radicle Deploy.exe'
  if (-not (Test-Path $deployExe)) { Fail "The build said it finished but $deployExe is missing." }
  Write-Ok "Built: $deployExe"
  $launch = $Run
  if (-not $Run -and -not $Silent) { $launch = (Read-Host 'Start Material Radicle now? [y/N]') -match '^(y|yes)$' }
  if ($launch) { Write-Phase 'Starting the app'; Start-Process -FilePath $exe }
} finally { Pop-Location }
exit 0
