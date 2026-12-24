# Lists the disks of this computer and decides which ones may be erased. The app shows the result,
# and the elevated writer runs the very same rules again before it writes. Reading only.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Get-MrdProtected {
  $letters = @($env:SystemDrive.Substring(0, 1))
  foreach ($page in @(Get-CimInstance Win32_PageFileUsage -ErrorAction SilentlyContinue)) {
    if ($page.Name) { $letters += $page.Name.Substring(0, 1) }
  }
  @($letters | ForEach-Object { $_.ToUpperInvariant() } | Sort-Object -Unique)
}

function Get-MrdDisks {
  $media = @{}
  foreach ($drive in @(Get-CimInstance Win32_DiskDrive)) { $media[[int]$drive.Index] = [string]$drive.MediaType }
  foreach ($disk in @(Get-Disk | Sort-Object Number)) {
    $volumes = @()
    foreach ($part in @(Get-Partition -DiskNumber $disk.Number -ErrorAction SilentlyContinue)) {
      $volume = $null
      try { $volume = $part | Get-Volume -ErrorAction Stop } catch { }
      $guid = @($part.AccessPaths) | Where-Object { $_ -like '\\?\Volume*' } | Select-Object -First 1
      $letter = ''
      if ($part.DriveLetter -and [int][char]$part.DriveLetter -ne 0) { $letter = [string]$part.DriveLetter }
      if (-not $letter -and -not $guid) { continue }
      $volumes += @{ letter = $letter; path = [string]$guid; label = [string]$volume.FileSystemLabel; fs = [string]$volume.FileSystem
        size = [long]$volume.Size; used = [long]($volume.Size - $volume.SizeRemaining) }
    }
    @{ number = [int]$disk.Number; serial = ([string]$disk.SerialNumber).Trim(); size = [long]$disk.Size; bus = [string]$disk.BusType
      model = [string]$disk.FriendlyName; table = "$($disk.Guid)$($disk.Signature)"; removable = ($media[[int]$disk.Number] -like 'Removable*')
      isBoot = [bool]$disk.IsBoot; isSystem = [bool]$disk.IsSystem; readOnly = [bool]$disk.IsReadOnly; volumes = @($volumes) }
  }
}

# Returns '' when the disk may be erased, otherwise the reason it may not.
function Get-MrdRefusal($disk, $protected, [long]$minBytes) {
  if (@('USB', 'SD', 'MMC') -notcontains $disk.bus) { return 'built-in' }
  if ($disk.isBoot -or $disk.isSystem) { return 'system' }
  # Soldered eMMC can report itself as SD, so an SD disk must say it is removable too.
  if (-not $disk.removable) { return 'fixed' }
  foreach ($volume in @($disk.volumes)) {
    if ($volume.letter -and (@($protected) -contains ([string]$volume.letter).ToUpperInvariant())) { return 'protected' }
  }
  if ($disk.readOnly) { return 'read-only' }
  if ([long]$disk.size -lt $minBytes) { return 'too-small' }
  return ''
}

# The list for the app. Extra letters are drives to protect, such as the one holding the image.
function Get-MrdReport([string[]]$alsoProtect, [long]$minBytes) {
  $protected = @(Get-MrdProtected) + @($alsoProtect | Where-Object { $_ })
  $disks = @(foreach ($disk in Get-MrdDisks) { $disk['refusal'] = [string](Get-MrdRefusal $disk $protected $minBytes); $disk })
  @{ disks = $disks }
}
