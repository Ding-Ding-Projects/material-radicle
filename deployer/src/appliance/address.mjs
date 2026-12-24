// Ways to learn a virtual machine's address: its own serial console, DHCP leases and the ARP table.

export const stripAnsi = (text) => text.replace(/\u001b\[[0-9;?]*[A-Za-z]|\u001b[()][A-Z0-9]|\u001b[=>]|\r(?!\n)/g, '');

const usable = (ip) => /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every((n) => Number(n) <= 255) && !/^(127\.|0\.|169\.254\.)/.test(ip);

// The last "MRD-ADDRESS a b c" line wins.
export function consoleAddress(text) {
  const lines = [...stripAnsi(text).matchAll(/MRD-ADDRESS ([^\r\n]+)/g)];
  return lines.at(-1)?.[1].split(/\s+/).find(usable);
}

export function consoleData(text) {
  return [...text.matchAll(/MRD-DATA (mounted|failed)/g)].at(-1)?.[1];
}

const flat = (mac) => mac.toLowerCase().replace(/[^0-9a-f]/g, '');

// ISC dhcpd leases, the format of VMware's vmnetdhcp.leases. The last matching lease wins.
export function leaseAddress(text, mac) {
  let found;
  for (const [, ip, body] of text.matchAll(/lease\s+([\d.]+)\s*\{([^}]*)\}/g)) {
    const hardware = body.match(/hardware ethernet\s+([0-9a-f:]+)/i)?.[1];
    if (hardware && flat(hardware) === flat(mac)) found = ip;
  }
  return found;
}

export function arpAddress(text, mac) {
  for (const line of text.split('\n')) {
    const match = line.match(/(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-f]{2}(?:[-:][0-9a-f]{2}){5})/i);
    if (match && flat(match[2]) === flat(mac) && usable(match[1])) return match[1];
  }
}
