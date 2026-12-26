# Installs the newest released desktop apps on a Windows runner with their Squirrel installers,
# starts them, checks that they keep running, then starts the portable files the same way.
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:RUNNER_TEMP 'release'
New-Item -ItemType Directory -Force $dir | Out-Null
gh release download --repo $env:GITHUB_REPOSITORY --pattern '*Setup.exe' --pattern '*portable*' --pattern '*Portable*' --dir $dir --clobber
Get-ChildItem $dir | Format-Table Name, Length | Out-Host
$fail = 0
function Check($name, $ok, $detail = '') { if ($ok) { "PASS $name $detail" } else { "FAIL $name $detail"; $script:fail++ } }
function Runs($exe) {
  $p = Start-Process -FilePath $exe -PassThru
  Start-Sleep -Seconds 25
  $alive = -not $p.HasExited
  $kids = Get-Process | Where-Object { $_.Path -and $_.Path -like "$(Split-Path $exe)*" }
  $kids | Stop-Process -Force -ErrorAction SilentlyContinue
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  return $alive -or ($kids.Count -gt 0)
}
foreach ($setup in Get-ChildItem $dir -Filter '*Setup.exe') {
  $before = Get-ChildItem $env:LOCALAPPDATA -Directory | ForEach-Object Name
  $p = Start-Process -FilePath $setup.FullName -ArgumentList '--silent' -PassThru -Wait
  Start-Sleep -Seconds 20
  $new = Get-ChildItem $env:LOCALAPPDATA -Directory | Where-Object { $before -notcontains $_.Name }
  $app = Get-ChildItem ($new | ForEach-Object FullName) -Recurse -Filter '*.exe' -ErrorAction SilentlyContinue | Where-Object { $_.Name -notmatch 'Update|Squirrel|crashpad' -and $_.DirectoryName -match 'app-' } | Select-Object -First 1
  Check "$($setup.Name) installs" ($null -ne $app) "$($app.FullName)"
  if ($app) { Check "$($setup.Name) starts and keeps running" (Runs $app.FullName) }
}
foreach ($portable in Get-ChildItem $dir | Where-Object { $_.Name -match 'portable' -and $_.Extension -eq '.exe' }) {
  Check "$($portable.Name) starts and keeps running" (Runs $portable.FullName)
}
foreach ($zip in Get-ChildItem $dir | Where-Object { $_.Name -match 'portable' -and $_.Extension -eq '.zip' }) {
  $to = Join-Path $dir ($zip.BaseName); Expand-Archive $zip.FullName $to -Force
  $exe = Get-ChildItem $to -Recurse -Filter '*.exe' | Where-Object { $_.Name -notmatch 'crashpad|Update|squirrel' } | Select-Object -First 1
  Check "$($zip.Name) starts and keeps running" ($exe -and (Runs $exe.FullName)) "$($exe.FullName)"
}
exit $fail
