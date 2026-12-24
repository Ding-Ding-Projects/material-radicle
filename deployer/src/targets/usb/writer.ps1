# The elevated drive writer. It runs as its own small process, takes one job file, checks the disk
# again immediately before writing, writes the image, reads every byte back and compares. It talks
# to the app over one private named pipe. disks.ps1 is placed in front of this file before it runs,
# and the caller sets $MrdJob (job file) and $MrdJobSha (its SHA-256).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$jobBytes = [System.IO.File]::ReadAllBytes($MrdJob)
$jobHash = [BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash($jobBytes)).Replace('-', '').ToLowerInvariant()
if ($jobHash -ne $MrdJobSha) { exit 9 }
$job = [System.Text.Encoding]::UTF8.GetString($jobBytes) | ConvertFrom-Json

$utf8 = New-Object System.Text.UTF8Encoding($false)
$pipe = New-Object System.IO.Pipes.NamedPipeClientStream('.', [string]$job.pipe, [System.IO.Pipes.PipeDirection]::InOut,
  [System.IO.Pipes.PipeOptions]::Asynchronous, [System.Security.Principal.TokenImpersonationLevel]::Anonymous)
# No app listening means nobody asked for this any more: leave without touching anything.
try { $pipe.Connect(15000) } catch { exit 8 }
$out = New-Object System.IO.StreamWriter($pipe, $utf8)
$out.AutoFlush = $true
$in = New-Object System.IO.StreamReader($pipe, $utf8)

$script:erased = $false
$script:stage = 'checking'
$script:nextLine = $null

function Send($message) { try { $out.WriteLine(($message | ConvertTo-Json -Compress)) } catch { } }
function Stop-With([string]$code, [string]$message) {
  $problem = New-Object System.Exception($message)
  $problem.Data['code'] = $code
  throw $problem
}
function Enter-Stage([string]$name) { $script:stage = $name; Send @{ type = 'stage'; name = $name } }
function Assert-NotCancelled {
  if ($script:nextLine.IsCompleted) { Stop-With 'cancelled' 'Cancelled.' }
  if (-not $pipe.IsConnected) { Stop-With 'cancelled' 'The app went away.' }
}
$script:lastReport = [DateTime]::MinValue
function Send-Progress([long]$done, [long]$total) {
  if (($done -lt $total) -and (([DateTime]::UtcNow - $script:lastReport).TotalMilliseconds -lt 400)) { return }
  $script:lastReport = [DateTime]::UtcNow
  Send @{ type = 'progress'; stage = $script:stage; done = $done; total = $total }
}
function Read-Full($stream, [byte[]]$buffer, [int]$count) {
  $have = 0
  while ($have -lt $count) {
    $read = $stream.Read($buffer, $have, $count - $have)
    if ($read -le 0) { break }
    $have += $read
  }
  return $have
}
# SHA-256 of the first $length bytes of a stream, reading whole 4096 byte blocks as raw disks need.
function Get-StreamHash($stream, [long]$length, [int]$chunk) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $buffer = New-Object byte[] $chunk
  [long]$at = 0
  $stream.Position = 0
  while ($at -lt $length) {
    Assert-NotCancelled
    $want = [int][Math]::Min([long]$chunk, $length - $at)
    $ask = [int]([Math]::Ceiling($want / 4096) * 4096)
    $got = Read-Full $stream $buffer $ask
    if ($got -lt $want) { Stop-With 'read' "Only $($at + $got) of $length bytes could be read." }
    [void]$sha.TransformBlock($buffer, 0, $want, $null, 0)
    $at += $want
    Send-Progress $at $length
  }
  [void]$sha.TransformFinalBlock($buffer, 0, 0)
  return [BitConverter]::ToString($sha.Hash).Replace('-', '').ToLowerInvariant()
}

$handles = @()
$device = $null
$source = $null
$exit = 4
try {
  Send @{ type = 'hello'; token = [string]$job.token }
  if ($in.ReadLine() -ne 'go') { exit 3 }
  # Anything that arrives from now on, or the pipe closing, means stop.
  $script:nextLine = $in.ReadLineAsync()

  $isFile = $job.target.kind -eq 'file'
  $identity = New-Object System.Security.Principal.WindowsPrincipal([System.Security.Principal.WindowsIdentity]::GetCurrent())
  # An ordinary file as the target exists for tests only, and never with administrator rights.
  if ($isFile -and $identity.IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)) { Stop-With 'refused' 'A file target is not allowed with administrator rights.' }

  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class MrdNative {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool DeviceIoControl(SafeFileHandle handle, uint code, IntPtr input, uint inputSize, IntPtr output, uint outputSize, out uint returned, IntPtr overlapped);
}
'@
  function Open-Raw([string]$path, [uint32]$flags) {
    $handle = [MrdNative]::CreateFile($path, [uint32]3221225472, [uint32]3, [IntPtr]::Zero, [uint32]3, $flags, [IntPtr]::Zero)
    if ($handle.IsInvalid) { Stop-With 'locked' "Could not open $path (Windows error $([System.Runtime.InteropServices.Marshal]::GetLastWin32Error()))." }
    return $handle
  }
  function Invoke-Control($handle, [uint32]$code) {
    $returned = [uint32]0
    return [MrdNative]::DeviceIoControl($handle, $code, [IntPtr]::Zero, 0, [IntPtr]::Zero, 0, [ref]$returned, [IntPtr]::Zero)
  }

  $script:faults = $null
  $script:swapped = $false
  function Get-Target {
    if (-not $isFile) {
      $found = @(Get-MrdDisks | Where-Object { $_.number -eq [int]$job.target.number })
      if ($found.Count -ne 1) { Stop-With 'changed' "Disk $($job.target.number) is no longer there." }
      return $found[0]
    }
    $sidecar = "$($job.target.path).disk.json"
    if (-not (Test-Path -LiteralPath $sidecar)) { Stop-With 'changed' 'The disk is no longer there.' }
    $facts = Get-Content -LiteralPath $sidecar -Raw | ConvertFrom-Json
    $script:faults = $facts.faults
    if ($script:swapped) { $facts.serial = 'ANOTHER-DISK' }
    return @{ number = [int]$facts.number; serial = [string]$facts.serial; size = [long]$facts.size; bus = [string]$facts.bus
      model = [string]$facts.model; table = [string]$facts.table; removable = [bool]$facts.removable; isBoot = [bool]$facts.isBoot; isSystem = [bool]$facts.isSystem
      readOnly = [bool]$facts.readOnly; volumes = @($facts.volumes) }
  }

  $imagePath = [System.IO.Path]::GetFullPath([string]$job.image.path)
  [long]$total = $job.image.bytes
  $protected = @(Get-MrdProtected) + @($job.protect)
  if ($imagePath -match '^([A-Za-z]):') { $protected += $Matches[1].ToUpperInvariant() }

  function Assert-Same {
    $disk = Get-Target
    if ([string]$disk.serial -ne [string]$job.target.serial -or
        [long]$disk.size -ne [long]$job.target.size -or [string]$disk.bus -ne [string]$job.target.bus -or
        ($job.target.PSObject.Properties['model'] -and [string]$disk.model -ne [string]$job.target.model) -or
        ($job.target.PSObject.Properties['table'] -and [string]$disk.table -ne [string]$job.target.table)) {
      Stop-With 'changed' 'This is not the disk you chose. Its serial number, size, connection, model or partitions changed.'
    }
    $why = [string](Get-MrdRefusal $disk $protected ([Math]::Max([long]$job.minBytes, $total)))
    if ($why) { Stop-With 'refused' "This disk may not be erased ($why)." }
    return $disk
  }

  Enter-Stage 'checking'
  $disk = Assert-Same
  if (-not (Test-Path -LiteralPath $imagePath)) { Stop-With 'image' 'The image file is missing.' }
  $source = New-Object System.IO.FileStream($imagePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
  if ($source.Length -ne $total -or $total -le 0) { Stop-With 'image' 'The image file does not have the expected size.' }
  $chunk = 4194304
  if ($script:faults -and $script:faults.chunk) { $chunk = [int]$script:faults.chunk }
  Enter-Stage 'image'
  if ((Get-StreamHash $source $total $chunk) -ne [string]$job.image.sha256) { Stop-With 'image' 'The image file does not match its checksum.' }

  # Lock and dismount every volume on the disk, and keep them locked until the end.
  if (-not $isFile) {
    Enter-Stage 'locking'
    foreach ($volume in @($disk.volumes)) {
      $path = if ($volume.letter) { "\\.\$($volume.letter):" } else { ([string]$volume.path).TrimEnd('\') }
      $handle = Open-Raw $path 0
      $handles += $handle
      $locked = $false
      for ($try = 0; $try -lt 20 -and -not $locked; $try++) {
        $locked = Invoke-Control $handle 589848
        if (-not $locked) { Start-Sleep -Milliseconds 250 }
      }
      if (-not $locked) { Stop-With 'locked' "Volume $path is in use. Close the programs and windows that use this drive." }
      [void](Invoke-Control $handle 589856)
    }
  }

  # Identity once more, immediately before the first write.
  Assert-NotCancelled
  if ($isFile -and $script:faults -and $script:faults.swapBeforeWrite) { $script:swapped = $true }
  # The device is opened first: the handle stays with that one device, so a disk that takes over its
  # number after the check below cannot receive the write.
  if ($isFile) {
    $device = New-Object System.IO.FileStream([string]$job.target.path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::ReadWrite)
  } else {
    $raw = Open-Raw "\\.\PhysicalDrive$($job.target.number)" ([uint32]2147483648)
    $device = New-Object System.IO.FileStream($raw, [System.IO.FileAccess]::ReadWrite, 4096)
  }
  $disk = Assert-Same

  # The first block holds the partition table. It is cleared first and written last, so Windows
  # does not mount half a drive and a stopped write does not look finished.
  $head = 1048576
  if ($script:faults -and $script:faults.head) { $head = [int]$script:faults.head }
  [long]$padded = [Math]::Ceiling($total / 4096) * 4096
  $zero = New-Object byte[] $head
  Enter-Stage 'erasing'
  $script:erased = $true
  $device.Position = 0
  $device.Write($zero, 0, [int][Math]::Min([long]$head, $padded))
  $device.Flush()

  $buffer = New-Object byte[] $chunk
  function Write-At([long]$offset) {
    $source.Position = $offset
    $want = [int][Math]::Min([long]$(if ($offset -eq 0) { $head } else { $chunk }), $total - $offset)
    if ((Read-Full $source $buffer $want) -ne $want) { Stop-With 'image' 'The image file ended early.' }
    $length = [int]([Math]::Ceiling($want / 4096) * 4096)
    if ($length -gt $want) { [Array]::Clear($buffer, $want, $length - $want) }
    if ($script:faults -and $script:faults.removeAfter -ne $null -and $offset -ge [long]$script:faults.removeAfter) { throw (New-Object System.IO.IOException('The device is not ready.')) }
    if (-not ($script:faults -and $script:faults.dropAfter -ne $null -and $offset -ge [long]$script:faults.dropAfter)) {
      $device.Position = $offset
      $device.Write($buffer, 0, $length)
    }
    if ($script:faults -and $script:faults.slowMs) { Start-Sleep -Milliseconds ([int]$script:faults.slowMs) }
    return $want
  }

  Enter-Stage 'writing'
  [long]$offset = [Math]::Min([long]$head, $total)
  [long]$written = 0
  while ($offset -lt $total) {
    Assert-NotCancelled
    $count = Write-At $offset
    $offset += $count
    $written += $count
    Send-Progress $written $total
  }
  Assert-NotCancelled
  [void](Write-At 0)
  # An old backup partition table at the very end of the disk would confuse the next computer.
  if ([long]$disk.size - $head -ge $padded) {
    $device.Position = [long]$disk.size - $head
    $device.Write($zero, 0, $head)
  }
  $device.Flush($true)
  Send-Progress $total $total
  if ($script:faults -and $script:faults.corruptAt -ne $null) {
    $device.Position = [long]$script:faults.corruptAt
    $byte = $device.ReadByte()
    $device.Position = [long]$script:faults.corruptAt
    $device.WriteByte([byte](($byte + 1) % 256))
    $device.Flush()
  }

  Enter-Stage 'verifying'
  $read = Get-StreamHash $device $total $chunk
  if ($read -ne [string]$job.image.sha256) { Stop-With 'mismatch' 'What was read back from the drive differs from the image. The drive may be faulty or counterfeit.' }
  if (-not $isFile) { [void](Invoke-Control $device.SafeFileHandle 459072) }
  Send @{ type = 'done'; sha256 = $read; bytes = $total }
  $exit = 0
} catch {
  $problem = $_.Exception
  while ($problem.InnerException -and -not $problem.Data['code']) { $problem = $problem.InnerException }
  $code = [string]$problem.Data['code']
  if (-not $code) { $code = if ($script:stage -eq 'verifying') { 'read' } else { 'write' } }
  Send @{ type = 'error'; code = $code; message = $problem.Message; stage = $script:stage; erased = $script:erased }
  if ($code -eq 'cancelled') { $exit = 3 } elseif (-not $script:erased) { $exit = 2 }
} finally {
  if ($device) { try { $device.Dispose() } catch { } }
  if ($source) { $source.Dispose() }
  foreach ($handle in $handles) { $handle.Dispose() }
  try { $pipe.WaitForPipeDrain() } catch { }
  $pipe.Dispose()
}
exit $exit
