# Runs the published Material Radicle image with docker\docker-compose.yml on this computer.
# "It is running" is said only after the node answered through the web port.
param([switch]$Detached, [switch]$Logs, [switch]$Public)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Root = Split-Path -Parent $PSScriptRoot
$Compose = Join-Path $Root 'docker\docker-compose.yml'
$Port = 8080

function Say([string]$text, [string]$color = 'Gray') { Write-Host $text -ForegroundColor $color }

function Test-Docker {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Say 'Docker is not installed. Install Docker Desktop, then run this again.' Red
    return $false
  }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  docker info --format '{{.ServerVersion}}' 2>&1 | Out-Null
  $code = $LASTEXITCODE
  $ErrorActionPreference = $previous
  if ($code -ne 0) {
    Say "The Docker engine is not running (docker info, exit code $code). Start Docker Desktop, wait for it, then run this again." Red
    return $false
  }
  return $true
}

function Get-LanAddresses {
  [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
    Where-Object { $_.OperationalStatus -eq 'Up' -and $_.Name -notmatch 'vEthernet|VMware|VirtualBox|WSL|Loopback' } |
    ForEach-Object { $_.GetIPProperties().UnicastAddresses } |
    Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } |
    ForEach-Object { $_.Address.ToString() } |
    Where-Object { $_ -notmatch '^(127\.|169\.254\.)' }
}

function Test-Private([string]$ip) { $ip -match '^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)' }

function Test-Node([string]$address) {
  try {
    $answer = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri "http://${address}:$Port/api/v1/node"
    # The web part can answer while the node behind it is stopped.
    return ($answer.StatusCode -eq 200) -and ((ConvertFrom-Json $answer.Content).state -ne 'stopped')
  } catch { return $false }
}

function Invoke-Compose([string[]]$arguments) {
  Say "> docker compose -f docker\docker-compose.yml $($arguments -join ' ')" DarkGray
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & docker compose -f $Compose @arguments | Out-Host
  $code = $LASTEXITCODE
  $ErrorActionPreference = $previous
  return $code
}

function Start-Host {
  if (-not (Test-Docker)) { return 1 }
  $open = @(Get-LanAddresses | Where-Object { -not (Test-Private $_) })
  if ($open.Count -gt 0 -and -not $Public) {
    Say "This computer has a public internet address ($($open -join ', ')). Starting would open ports $Port and 8776 to the internet." Yellow
    if ([Console]::IsInputRedirected -or (Read-Host 'Type yes to allow that') -ne 'yes') {
      Say 'Nothing was started. Run host.bat --public if you want it reachable from the internet.' Red
      return 1
    }
  }
  foreach ($step in @(@('pull'), @('up', '-d', '--no-build'))) {
    $code = Invoke-Compose $step
    if ($code -ne 0) {
      Say "Failed: docker compose $($step -join ' ') (exit code $code). Read the output above. Nothing was removed." Red
      return $code
    }
  }
  Say 'Waiting for the node to answer (up to 3 minutes)...'
  $until = (Get-Date).AddMinutes(3)
  while (-not (Test-Node '127.0.0.1')) {
    if ((Get-Date) -gt $until) {
      Say "No answer from http://127.0.0.1:$Port/api/v1/node within 3 minutes. Last log lines:" Red
      Invoke-Compose @('logs', '--tail', '30') | Out-Null
      Say 'The container was left as it is. host.bat --logs shows more.' Yellow
      return 1
    }
    Start-Sleep -Seconds 3
  }
  $links = @(Get-LanAddresses | Where-Object { Test-Node $_ })
  if ($links.Count -gt 0) {
    Say "It is running: http://$($links[0]):$Port" Green
    Say 'Checked from this computer. A firewall can still block other devices.'
  } else {
    Say "It is running: http://127.0.0.1:$Port" Green
    Say 'Only this computer could reach it. A firewall may be blocking other devices.' Yellow
  }
  $script:Url = if ($links.Count -gt 0) { "http://$($links[0]):$Port" } else { "http://127.0.0.1:$Port" }
  Say 'Open the link and create your account right away. The first account on a new host becomes its owner.' Yellow
  return 0
}

function Show-Logs {
  if (-not (Test-Docker)) { return 1 }
  if ([Console]::IsInputRedirected) { return (Invoke-Compose @('logs', '--tail', '100')) }
  Say 'Following the logs. Press Q to go back. The containers keep running.' Cyan
  $viewer = Start-Process -FilePath 'docker' -ArgumentList @('compose', '-f', "`"$Compose`"", 'logs', '-f', '--tail', '100') -NoNewWindow -PassThru
  while (-not $viewer.HasExited) {
    if ([Console]::KeyAvailable -and [Console]::ReadKey($true).Key -in 'Q', 'Escape') { $viewer.Kill(); break }
    Start-Sleep -Milliseconds 200
  }
  return 0
}

if ($Detached) { $code = Start-Host; if ($code -eq 0 -and $Logs) { $code = Show-Logs }; exit $code }
if ($Logs) { exit (Show-Logs) }
if ([Console]::IsInputRedirected) { Say 'Use host.bat --detached or host.bat --logs.' Red; exit 2 }

$script:Url = "http://127.0.0.1:$Port"
while ($true) {
  Say ''
  Say 'Material Radicle on this computer' Cyan
  Say '  S  start (pull, start, check)'
  Say '  L  logs'
  Say '  O  open in the browser'
  Say '  X  stop (data is kept)'
  Say '  Q  quit (leaves it running)'
  switch ([Console]::ReadKey($true).Key) {
    'S' { Start-Host | Out-Null }
    'L' { Show-Logs | Out-Null }
    'O' { Start-Process $script:Url }
    'X' { if (Test-Docker) { Invoke-Compose @('stop') | Out-Null } }
    'Q' { exit 0 }
  }
}
