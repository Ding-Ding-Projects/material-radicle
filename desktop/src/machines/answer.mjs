// The unattended answer file for a new Windows test machine. It holds no password, no product key
// and no licence acceptance: Windows Setup stops for the person to accept the licence themselves.
const xml = (text) => text.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
const part = (name, pass) => `<component name="${name}" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS">${pass}</component>`;
const create = (order, type, size) => `<CreatePartition wcm:action="add"><Order>${order}</Order><Type>${type}</Type>${size ? `<Size>${size}</Size>` : '<Extend>true</Extend>'}</CreatePartition>`;
const format = (order, id, type, more) => `<ModifyPartition wcm:action="add"><Order>${order}</Order><PartitionID>${id}</PartitionID><Format>${type}</Format>${more}</ModifyPartition>`;
// A test machine in VMware has no security chip of its own, so Setup is told not to require one.
// Before anything is erased: on a computer that is not a VMware machine, Setup shuts down at once,
// so these answers can never wipe a real PC that was started from the same media by mistake.
const ONLY_VMWARE = '<RunSynchronousCommand wcm:action="add"><Order>1</Order><Path>cmd /c reg query HKLM\\HARDWARE\\DESCRIPTION\\System\\BIOS /v SystemManufacturer | find /i &quot;VMware&quot; || wpeutil shutdown</Path><Description>Stop unless this is a VMware machine</Description></RunSynchronousCommand>';
const LAB = ['BypassTPMCheck', 'BypassSecureBootCheck'].map((name, i) => `<RunSynchronousCommand wcm:action="add"><Order>${i + 2}</Order><Path>reg add HKLM\\SYSTEM\\Setup\\LabConfig /v ${name} /t REG_DWORD /d 1 /f</Path></RunSynchronousCommand>`).join('');

/** `system` is 'win11' or 'server2025'. Only Windows 11 gets an account; a server asks in the machine. */
export function answerFile({ system, computer, account }) {
  const winpe = part('Microsoft-Windows-International-Core-WinPE', '<SetupUILanguage><UILanguage>en-US</UILanguage></SetupUILanguage><InputLocale>en-US</InputLocale><SystemLocale>en-US</SystemLocale><UILanguage>en-US</UILanguage><UserLocale>en-US</UserLocale>')
    + part('Microsoft-Windows-Setup',
      // Disk 0 is the new, empty virtual disk of this machine. Setup erases it.
      `<DiskConfiguration><Disk wcm:action="add"><DiskID>0</DiskID><WillWipeDisk>true</WillWipeDisk><CreatePartitions>${create(1, 'EFI', 260)}${create(2, 'MSR', 16)}${create(3, 'Primary')}</CreatePartitions><ModifyPartitions>${format(1, 1, 'FAT32', '<Label>System</Label>')}${format(2, 3, 'NTFS', '<Label>Windows</Label><Letter>C</Letter>')}</ModifyPartitions></Disk></DiskConfiguration>`
      + '<ImageInstall><OSImage><InstallTo><DiskID>0</DiskID><PartitionID>3</PartitionID></InstallTo></OSImage></ImageInstall>'
      + `<RunSynchronous>${ONLY_VMWARE}${system === 'win11' ? LAB : ''}</RunSynchronous>`);
  const oobe = system === 'win11'
    ? `<OOBE><HideOnlineAccountScreens>true</HideOnlineAccountScreens><HideWirelessSetupInOOBE>true</HideWirelessSetupInOOBE><ProtectYourPC>3</ProtectYourPC></OOBE><UserAccounts><LocalAccounts><LocalAccount wcm:action="add"><Name>${xml(account)}</Name><Group>Administrators</Group></LocalAccount></LocalAccounts></UserAccounts>`
    : '<OOBE><ProtectYourPC>3</ProtectYourPC></OOBE>';
  const settings = [['windowsPE', winpe], ['specialize', part('Microsoft-Windows-Shell-Setup', `<ComputerName>${xml(computer)}</ComputerName>`)], ['oobeSystem', part('Microsoft-Windows-Shell-Setup', oobe)]];
  return `<?xml version="1.0" encoding="utf-8"?>\n<!-- For a new virtual machine only: it erases disk 0. -->\n<unattend xmlns="urn:schemas-microsoft-com:unattend" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State">\n${settings.map(([pass, body]) => `<settings pass="${pass}">${body}</settings>`).join('\n')}\n</unattend>\n`;
}
