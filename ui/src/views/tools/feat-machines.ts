// The tools that work on this computer through the desktop app: virtual disks and test machines.
import type { Tool } from './registry';

export const FEAT_MACHINES: Tool[] = [
  { id: 'machines', icon: 'desktop_windows', titleKey: 'tools.machines', about: ['Virtual disks and test virtual machines, in the Windows desktop app', '虛擬磁碟同測試虛擬機，喺 Windows 桌面版用'], words: 'vhd vhdx iso disk mount attach vmware virtual machine snapshot quick pack zip exe portable installer setup', host: false, load: () => import('./machines') },
];
