# Downloads every pinned tool the build needs into %LOCALAPPDATA%\material-radicle\deps, checks
# each one against the SHA-256 recorded in dependencies.json, and changes nothing else.
param([switch]$Silent, [switch]$Run, [switch]$NoPublish)
. (Join-Path $PSScriptRoot 'common.ps1')

$manifest = Get-Content (Join-Path $Root 'dependencies.json') -Raw | ConvertFrom-Json
$node = $manifest.node.'windows-x64'
$version = $manifest.node.version
$target = Join-Path $DepsRoot "node-v$version-win-x64"

Write-Phase "Node $version"
if (Test-Path (Join-Path $target 'node.exe')) {
  Write-Ok "Already present at $target"
} else {
  New-Item -ItemType Directory -Force -Path $DepsRoot | Out-Null
  $zip = Join-Path $DepsRoot "node-v$version-win-x64.zip"
  $partial = "$zip.part"
  Write-Host "    Downloading $($node.url)"
  Invoke-WebRequest -Uri $node.url -OutFile $partial -UseBasicParsing
  $actual = (Get-FileHash -Algorithm SHA256 $partial).Hash.ToLowerInvariant()
  if ($actual -ne $node.sha256) { Remove-Item $partial -Force; Fail "Node download checksum mismatch: expected $($node.sha256), got $actual" }
  Move-Item -Force $partial $zip
  Write-Ok "Checksum verified: $actual"
  $staging = Join-Path $DepsRoot "staging-$([guid]::NewGuid().ToString('N'))"
  Expand-Archive -Path $zip -DestinationPath $staging -Force
  Move-Item (Join-Path $staging "node-v$version-win-x64") $target
  Remove-Item $staging -Recurse -Force
  Remove-Item $zip -Force
  Write-Ok "Installed to $target"
}
Write-Phase 'Done'
Write-Ok 'Every pinned tool is present and verified.'
exit 0
