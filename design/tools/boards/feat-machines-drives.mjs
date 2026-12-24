// How a virtual disk is attached and let go, and the parts inside it.
import { badge, btn, code, facts, field, help, ic, iconBtn, iff, li, list, mut, note, p, panel, pre, radio, row, select, split, toggle, v } from '../lib.mjs';
import { asks, GRID_CSS, gridHead, gridRow, HARD, hardConfirm, hardVals, LINE, path, pick, pickVals, p2, onp2, t2, ont2, partBar, suite, tools, two } from '../machine-parts.mjs';
import { states } from '../states.mjs';

const back = ['Virtual disks', 'Virtual-Disks'];
const att = states([['form', 'Attach'], ['on', 'Attached'], ['open', 'Files still open'], ['same', 'Same identity'], ['no', 'Windows cannot']]);
const prt = states([['ok', 'Partitions'], ['raw', 'New and empty'], ['off', 'Offline'], ['ask', 'Delete one']]);
const T = '34px minmax(0,1fr) 110px 150px 150px';
const part = (i, n, d, size, fs, act) => gridRow(T, [ic(i, 20), two(n, d), size, fs, act], { h: 54 });

export default [
  {
    name: 'Disk-Attach', title: 'Attach and detach', page: 'virtual-disks',
    note: { shows: 'Every way to attach one disk: read only or not, with a letter, a folder or neither, and for how long. Then what the app says when files are open, two disks share an identity or Windows cannot attach the file.', try: 'Choose A folder, then Every time I sign in. The script changes with each choice. Go through the other states.', unbuilt: 'All of it. The task that attaches a disk at sign in is a normal Windows task, listed here and removable here.' },
    state: "{ st: 'form', see: 'letter', keep: 'now', ro: false }",
    body: tools('Tools', `${suite('', 'demo-archive.vhd', 'A 20 GB VHD in D:\\demo.', '', back)}
${att.chips}
${iff('is_form', split(`${panel('Where it shows', `${pick('Where it shows', 'see', [['letter', 'A letter', 'hard_drive'], ['folder', 'A folder', 'folder'], ['none', 'Nowhere', 'visibility_off']])}
${iff('see_letter', select('Letter', ['Next free (G:)', 'H:', 'P:'], { w: 200 }))}${iff('see_folder', path('Empty folder', 'D:\\demo\\archive', 'a folder', 'The disk opens as this folder. The folder has to be empty and on an NTFS drive.'), false)}${iff('see_none', help('Programs can reach the disk, but it has no place in File Explorer.'), false)}
${toggle('Read only', 'ro', { on: 'flipRo', help: 'Nothing on the disk can change, not even by accident.' })}`)}
${panel('For how long', `<div role="radiogroup" aria-label="For how long" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:8px">${radio('Until I restart', 'Or until you detach it', 'keep_now', 'to_keep_now')}${radio('Until I detach it', 'Comes back after a restart', 'keep_stay', 'to_keep_stay')}${radio('Every time I sign in', 'Adds one Windows task you can remove', 'keep_task', 'to_keep_task')}</div>${iff('keep_task', note('event_repeat', 'The task is called "Attach demo-archive" and is listed under Attached at sign in. It does nothing else.', 'plain'), false)}`)}
${asks('Windows asks for permission once.')}${row(btn('Attach', { kind: 'filled', icon: 'play_arrow', on: 'to_on' }) + mut('{{ what }}'))}`,
  `${panel('The same as a script', pre('{{ script }}', 'white-space:pre-wrap;overflow-wrap:anywhere'), { actions: btn('Copy', { kind: 'text', icon: 'content_copy' }) })}
${panel('Attached at sign in', list([['demo-dev.vhdx', 'V:, since 2 Dec']].map(([a, b]) => li(`<span style="flex:1 1 150px;min-width:0">${two(a, b)}</span>${btn('Stop', { kind: 'text' })}`))), { flush: true })}`, { side: 340 }))}
${iff('is_on', split(panel('Attached as G:', `${note('check_circle', 'Checked after it ran: Windows lists the disk as number 5, and G: opens.', 'ok')}${facts([['Shows as', 'G:, demo-archive'], ['Can change', 'Yes'], ['Until', 'You restart or detach it'], ['Done by', 'Virtual disk service, 0.9 seconds']])}${row(btn('Open G:', { kind: 'filled', icon: 'folder_open' }) + btn('Detach', { kind: 'outlined', on: 'to_open' }))}`), panel('What is inside', `${help('One partition, 18.2 GB used.')}${btn('See its partitions', { kind: 'text', icon: 'data_table', href: 'Disk-Partitions.dc.html' })}`)), false)}
${iff('is_open', split(panel('Close these before G: goes', `${list([['Photo viewer', 'harbour-04.jpg', '4120'], ['Command window', 'Its folder is G:\\2024', '7716']].map(([a, b, c]) => li(`${ic('draft', 20)}<span style="flex:1 1 200px;min-width:0">${two(a, b)}</span>${mut(`process ${c}`)}${btn('Show it', { kind: 'text' })}`)))}<div style="padding:12px 16px;border-top:${LINE}">${row(btn('Try again', { kind: 'filled' }) + btn('Detach anyway', { kind: 'outlined' }) + btn('Keep it attached', { kind: 'text', on: 'to_on' }))}</div>`, { flush: true, count: '2 programs have files open' }), panel('If you detach anyway', help('Work that is not saved in those two programs is lost. The app asks you to confirm with two keys first. It never does this by itself.'))), false)}
${iff('is_same', split(panel('This disk is a copy of one that is attached', `${note('content_copy', 'demo-archive.vhd and demo-archive-old.vhd have the same identity. Windows keeps the second one offline.', 'warn')}${facts([['Identity of both', code('a41c7d20-55e1-4b0f-9a8e-1d0c3b7a09f2')], ['Attached now', 'demo-archive-old.vhd, as H:']])}${row(btn('Give this one a new identity', { kind: 'filled' }) + btn('Detach the other one', { kind: 'outlined' }))}`), panel('Is that safe?', help('The files stay the same. Only a disk that starts Windows can mind a new identity, and the app says so when it finds one.'))), false)}
${iff('is_no', panel('Windows cannot attach this file yet', `${list([
    ['shield', 'It came from the internet', 'Windows marks downloaded files. Only unblock one you trust.', 'Unblock it'],
    ['compress', 'The file is compressed by Windows', 'A virtual disk has to be stored as it is. Needs 6 GB more on D:.', 'Store it normally'],
    ['lan', 'It is on a network drive', 'It can be read from there, not started from.', 'Copy it here'],
  ].map(([i, t, d, a]) => li(`${ic(i, 20, 0, 'color:var(--warn)')}<span style="flex:1 1 260px;min-width:0">${two(t, d)}</span>${btn(a, { kind: 'text' })}`, { h: 58 })))}<div style="padding:12px 16px;border-top:${LINE}">${row(btn('Try again', { kind: 'filled' }) + mut('Nothing was attached.'))}</div>`, { flush: true, count: '3 things in the way' }), false)}`),
    vals: `${att.vals} ${pickVals('see', ['letter', 'folder', 'none'])} ${pickVals('keep', ['now', 'stay', 'task'])} ro: s.ro, flipRo: flip('ro'),
      what: (s.ro ? 'Read only, ' : '') + { letter: 'as G:', folder: 'as the folder D:\\\\demo\\\\archive', none: 'without a letter' }[s.see] + { now: ', until you restart', stay: ', until you detach it', task: ', at every sign in' }[s.keep],
      script: 'select vdisk file="D:\\\\demo\\\\demo-archive.vhd"\\nattach vdisk' + (s.ro ? ' readonly' : '') + (s.see === 'letter' ? '' : ' noletter') + (s.see === 'folder' ? '\\nselect partition 1\\nassign mount="D:\\\\demo\\\\archive"' : ''),`,
  },
  {
    name: 'Disk-Partitions', title: 'Partitions', page: 'virtual-disks', css: GRID_CSS,
    note: { shows: 'What is inside one attached virtual disk, and adding, formatting and deleting a partition. Only virtual disks you chose are here, never the disks of the PC.', try: 'Change the file system to ReFS or FAT32 to see what Windows allows. Then "Delete one".', unbuilt: 'All of it. Every change asks Windows for permission and is written to the history.' },
    state: `{ st: 'ok', fs: 'ntfs', ${HARD} }`,
    body: tools('Tools', `${suite('', 'Partitions of demo-photos.vhdx', 'Disk 3, 40 GB, attached as E:.', '', back)}
${prt.chips}
${iff('is_off', note('power_off', '<strong>Windows keeps this disk offline,</strong> because it was marked read only by the PC it came from.', 'warn', btn('Bring it online', { kind: 'text' }) + btn('Allow changes', { kind: 'text' })), false)}
${iff('is_raw', split(panel('This disk has never been used', `${help('Choose how its table is written. After that it can hold partitions.')}<div role="radiogroup" aria-label="Table" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:8px">${radio('GPT', 'For every PC since 2012, up to 128 partitions', 'fs_ntfs', 'to_fs_ntfs')}${radio('MBR', 'Only for very old systems, up to 2 TB', 'fs_fat32', 'to_fs_fat32')}</div>${row(btn('Prepare the disk', { kind: 'filled', on: 'to_ok' }) + mut('There is nothing on it to lose'))}`), panel('Not empty?', help('If you expected files here, stop. A disk from another system can look empty to Windows.'))), false)}
${iff('usable', split(`<section aria-label="Partitions" style="border:${LINE};border-radius:12px;overflow:hidden;background:${v('surface-container-low')}"><div style="padding:14px 16px">${partBar([['Reserved', 3, t2, ont2], ['E: photos', 72, p2, onp2], ['Free', 25, 'transparent', v('on-surface-variant')]], 40)}</div>${gridHead(T, ['', 'Partition', 'Size', 'File system', ''])}
${part('lock', 'Reserved', 'Windows needs it', '16 MB', 'None', '')}
${part('hard_drive', 'demo-photos', 'E:, 19 GB free', '30 GB', 'NTFS, 4 KB units', `<span style="display:inline-flex">${iconBtn('edit', 'Change the letter or label of demo-photos')}${iconBtn('ink_eraser', 'Format demo-photos')}${iconBtn('delete', 'Delete demo-photos', { on: 'to_ask' })}</span>`)}
${part('add_box', 'Free room', 'Not in use', '10 GB', '', '')}</section>
${panel('New partition in the free room', `${pick('File system', 'fs', [['ntfs', 'NTFS'], ['refs', 'ReFS'], ['exfat', 'exFAT'], ['fat32', 'FAT32']])}
${row(`${field('Size', '10', { w: 100, help: 'GB, 10 free' })}${field('Label', 'more-photos', { w: 170 })}${select('Shows as', ['Next free letter (G:)', 'A folder', 'Nowhere'], { w: 190 })}${select('Unit size', ['As Windows chooses', '4 KB', '16 KB', '64 KB'], { w: 180 })}`, { align: 'flex-start', gap: 12 })}
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:0 24px">${toggle('Quick format', true, { help: 'Off also checks every block, about 4 minutes.' })}${iff('fs_ntfs', toggle('Compress files', false, { help: 'Saves room, costs a little speed.' }))}${iff('fs_refs', toggle('Check files as they are read', true, { help: 'Finds damaged files. ReFS only.' }), false)}</div>
${iff('fs_refs', note('info', 'Windows 11 Home can read ReFS, but only Pro for Workstations and Enterprise can make it outside a Dev Drive.', 'warn'), false)}${iff('fs_fat32', note('info', 'No file on it can be larger than 4 GB, and Windows makes it up to 32 GB.', 'warn'), false)}
${row(btn('Add the partition', { kind: 'filled', icon: 'add' }) + mut('Nothing in E: changes'))}`)}`,
  `${panel('E:, demo-photos', `${facts([['Letter', 'E:'], ['Also at', 'No folder'], ['Used', '11 of 30 GB'], ['Short names', 'Off'], ['Aligned', 'Yes, to 1 MB']])}${row(btn('Open E:', { icon: 'folder_open' }) + btn('Grow it', { kind: 'text', href: 'Disk-Change.dc.html' }))}`)}
${panel('Never here', help('The disk Windows starts from, C: and every disk that is not a virtual disk you added. They are not listed, so they cannot be chosen by mistake.'))}`, { side: 320 }))}`, {
      over: iff('is_ask', hardConfirm({ title: 'Delete the partition demo-photos?', act: 'Delete it', close: 'to_ok', go: 'to_ok', key1: 'I have another copy', key2: 'E: is the right one', lost: ['1,940 files, 11 GB, on E:', 'The rest of the disk stays, as free room', 'It cannot be undone from here'], first: note('content_copy', 'Make a checked copy of the whole disk first. 11 GB on D:.', 'plain', btn('Copy first', { kind: 'text' })) }), false) }),
    vals: `${prt.vals} ${pickVals('fs', ['ntfs', 'refs', 'exfat', 'fat32'])} ${hardVals} usable: s.st === 'ok' || s.st === 'ask',`,
  },
];
