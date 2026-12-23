import { app, wizard, foot, btn, badge, group, radio, field, select, grid, row, col, code, mut, help, note, iff, route } from '../lib.mjs';

export default [
  { name: 'VM-Options', page: 'vm', title: 'VMware and VirtualBox options', w: 1180, h: 760,
    note: { shows: 'One screen for both programs, because the choices are the same. If the chosen program is missing, the screen says so and helps install it.', try: 'Switch to VirtualBox. Then change the network choice and read the address on the right.', unbuilt: 'Reading the address of the machine once it starts. If it cannot be found, ask the person to read it from the machine console.' },
    state: `{ p: 'vmware', name: 'demo-lab', net: 'lan' }`,
    vals: `isVm: s.p === 'vmware', isVb: s.p === 'vbox', pickVm: set({ p: 'vmware' }), pickVb: set({ p: 'vbox' }), name: s.name, setName: type('name'), lan: s.net === 'lan', nat: s.net === 'nat', pickLan: set({ net: 'lan' }), pickNat: set({ net: 'nat' }),
      program: s.p === 'vmware' ? 'VMware Workstation 17' : 'VirtualBox', open: s.net === 'lan' ? 'Its own address on your network' : 'An address on this computer', openSub: s.net === 'lan' ? 'Port 8080, found after it starts' : 'Port 8080, forwarded to the machine',`,
    body: app({ nav: 'New deployment', top: wizard(1, 'Virtual machine on this computer', ''), side: route([
      ['album', 'Disk', 'Published appliance', 'appliance-18-accf8c0a1bdf'], ['desktop_windows', 'Runs in', '{{ program }}', '2 processors, 2 GB of memory'], ['hard_drive', 'Keeps data in', '{{ name }}', 'Inside the machine disk, 12 GB'], ['link', 'You open', '{{ open }}', '{{ openSub }}', 'todo']]),
    foot: foot(btn('Back', { kind: 'text', icon: 'arrow_back', href: 'Main.dc.html' }), iff('isVm', btn('Review the plan', { kind: 'filled', href: 'Plan-Review.dc.html' })) + iff('isVb', btn('Install VirtualBox', { kind: 'filled', icon: 'download' }), false)) },
    `${group('Program', grid(radio('p', `VMware Workstation ${badge('Found', 'ok', 'check')}`, 'Version 17', 'isVm', 'pickVm') + radio('p', `VirtualBox ${badge('Not installed')}`, 'Free, from Oracle', 'isVb', 'pickVb'), 240, 8))}
    ${iff('isVb', note('download', 'VirtualBox is not on this computer. The app can install it. Windows asks you for permission, and your network may drop for a few seconds.', 'warn'), false)}
    ${grid(field('Name', '', { bind: 'name', on: 'setName' }) + select('Processors', ['2', '4', '8']) + select('Memory', ['2 GB', '4 GB', '8 GB']), 150)}
    ${field('Folder', 'D:\\Virtual Machines\\demo-lab', { mono: true, after: btn('Choose', { kind: 'outlined' }), help: 'Needs 13.4 GB: a 452 MB download, then a 12.9 GB disk. This drive has 212 GB free.' })}
    ${group('Who can open it', col(radio('net', 'Devices on my network', 'The machine gets its own address from your router, like another computer.', 'lan', 'pickLan') + radio('net', 'This computer only', 'The machine stays behind this computer. Other devices cannot connect.', 'nat', 'pickNat'), 8))}`) },
];
