# Builds, for both apps, the Squirrel.Windows installer (Setup.exe, RELEASES, .nupkg) and the
# portable .exe, prints each file with its SHA-256, and then, unless -NoPublish, makes a GitHub release with gh.
param([switch]$Silent, [switch]$Run, [switch]$NoPublish)
. (Join-Path $PSScriptRoot 'common.ps1')

& (Join-Path $PSScriptRoot 'build.ps1') -Silent
if ($LASTEXITCODE -ne 0) { Fail 'build failed' }
Use-Node
Push-Location (Join-Path $Root 'desktop')
try {
  Write-Phase 'Building the installer and the portable app'
  $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
  Invoke-Checked 'electron-builder' { npx electron-builder --win squirrel portable --publish never }
} finally { Pop-Location }

Push-Location (Join-Path $Root 'deployer')
try {
  Write-Phase 'Building the deploy app installer and portable app'
  Invoke-Checked 'electron-builder (deploy app)' { npx electron-builder --win squirrel portable --publish never }
} finally { Pop-Location }

$out = Join-Path $Root 'desktop\release'
$files = @()
foreach ($app in 'desktop', 'deployer') {
  $dir = Join-Path $Root "$app\release"
  $made = @(Get-ChildItem -Path (Join-Path $dir 'squirrel-windows') -File -ErrorAction SilentlyContinue)
  $made += @(Get-ChildItem -Path $dir -Filter '*portable.exe' -File -ErrorAction SilentlyContinue)
  foreach ($pattern in '*Setup*.exe', 'RELEASES', '*-full.nupkg', '*portable.exe') {
    if (-not ($made | Where-Object { $_.Name -like $pattern })) { Fail "$app is missing $pattern. Setup.exe, RELEASES, the full .nupkg and the portable .exe are all required." }
  }
  if ($app -eq 'deployer') {
    # One release holds both apps, so the second RELEASES file needs its own name there.
    $renamed = Join-Path $dir 'RELEASES-deploy'
    Copy-Item -Force (Join-Path $dir 'squirrel-windows\RELEASES') $renamed
    $made = @($made | Where-Object { $_.Name -ne 'RELEASES' }) + (Get-Item $renamed)
  }
  $files += $made
}

Write-Phase 'Built files (unsigned)'
$sums = @()
foreach ($f in $files) {
  $h = (Get-FileHash -Algorithm SHA256 $f.FullName).Hash.ToLowerInvariant()
  Write-Ok "$h  $($f.FullName)"
  $sums += "$h  $($f.Name)"
}
$sumFile = Join-Path $out 'SHA256SUMS.txt'
$sums | Set-Content -Path $sumFile -Encoding ascii

if ($NoPublish) { Write-Phase 'Not publishing (-NoPublish)'; exit 0 }

Write-Phase 'Publishing a GitHub release'
Push-Location $Root
try {
  if (git status --porcelain) { Fail 'The working tree has uncommitted changes. Commit or stash them first.' }
  $head = (git rev-parse HEAD).Trim()
  git fetch origin --quiet
  $contains = git branch -r --contains $head
  if (-not $contains) { Fail 'HEAD is not pushed. Push it first.' }
  $version = (Get-Content (Join-Path $Root 'desktop\package.json') -Raw | ConvertFrom-Json).version
  $tag = "desktop-v$version-local-$($head.Substring(0, 12))"
  gh release view $tag *> $null
  if ($LASTEXITCODE -eq 0) { Fail "Release $tag already exists." }
  $notes = "Material Radicle desktop and Material Radicle Deploy $version, built locally with build-installer.bat from $head.`n`nThe installers and the portable apps are unsigned, so Windows may show an unknown publisher or SmartScreen warning."
  Invoke-Checked 'gh release create' { gh release create $tag --target $head --title "Desktop $version (local build)" --notes $notes @($files.FullName) $sumFile }
  gh release view $tag --json assets --jq '.assets[].name'
  if ($LASTEXITCODE -ne 0) { Fail 'The release could not be read back.' }
  Write-Ok "Published $tag"
} finally { Pop-Location }
exit 0
