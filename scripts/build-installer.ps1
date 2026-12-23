# Builds the Squirrel.Windows installer (Setup.exe, RELEASES, .nupkg) and the portable .exe,
# prints each file with its SHA-256, and then, unless -NoPublish, makes a GitHub release with gh.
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

$out = Join-Path $Root 'desktop\release'
$files = @()
$files += Get-ChildItem -Path (Join-Path $out 'squirrel-windows') -File -ErrorAction SilentlyContinue
$files += Get-ChildItem -Path $out -Filter '*portable.exe' -File -ErrorAction SilentlyContinue
$setup = $files | Where-Object { $_.Name -like '*Setup*.exe' }
$releases = $files | Where-Object { $_.Name -eq 'RELEASES' }
$nupkg = $files | Where-Object { $_.Name -like '*-full.nupkg' }
$portable = $files | Where-Object { $_.Name -like '*portable.exe' }
if (-not $setup -or -not $releases -or -not $nupkg -or -not $portable) { Fail 'An expected file is missing: Setup.exe, RELEASES, the full .nupkg and the portable .exe are all required.' }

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
  $notes = "Material Radicle desktop $version, built locally with build-installer.bat from $head.`n`nThe installer and the portable app are unsigned, so Windows may show an unknown publisher or SmartScreen warning."
  Invoke-Checked 'gh release create' { gh release create $tag --target $head --title "Desktop $version (local build)" --notes $notes @($files.FullName) $sumFile }
  gh release view $tag --json assets --jq '.assets[].name'
  if ($LASTEXITCODE -ne 0) { Fail 'The release could not be read back.' }
  Write-Ok "Published $tag"
} finally { Pop-Location }
exit 0
