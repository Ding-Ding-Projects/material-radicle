// Storage: personal files on the phone, encrypted with one password that is typed once.
import { bar, btn, check, field, help, ic, iconBtn, iff, mut, note, panel, row, shape, toggle, v } from '../../../tools/lib.mjs';
import { act, big, bottomBar, fab, fileMark, foot, group, item, lede, lines, page, phone, sheet, topBar } from '../parts.mjs';

const dots = (n) => iconBtn('more_vert', `Actions for ${n}`, { size: 48, is: 24, on: 'openSheet' });
const FILES = [['photo', 'Passport.jpg', '2.4 MB, today 14:02'], ['pdf', 'Lease 2027.pdf', '860 KB, today 13:40'], ['video', 'First steps.mov', '184 MB, yesterday'], ['text', 'Notes for the doctor.txt', '3 KB, 27 December']];
const FOLDERS = [['folder', 'Family', '12 files'], ['folder', 'House', '6 files']];
const listing = (more = '') => `${row(field('Search your files', '', { ph: 'Name', w: 180 }) + btn('Regex', { kind: 'outlined', big: true }), { nowrap: true, align: 'flex-end' })}
  ${more}${group('Folders')}${lines(FOLDERS.map(([k, n, d]) => item(fileMark(k), n, d, ic('chevron_right', 24, 0, `color:${v('on-surface-variant')}`))))}
  ${group('Files', btn('Newest', { kind: 'text', icon: 'swap_vert' }))}${lines(FILES.map(([k, n, d]) => item(fileMark(k), n, d, dots(n))))}`;
const lockShape = (s = 96, open) => shape(open ? 'lock_open' : 'lock', 'primary', 'cookie', s);
const actions = lines([act('visibility', 'Open'), act('ios_share', 'Save a copy outside Storage'), act('drive_file_rename_outline', 'Rename'), act('drive_file_move', 'Move to a folder'), act('delete', 'Delete', { bad: true })]);

export default [
  phone('Storage-Start', 'Storage, the first time', 'storage',
    { shows: 'What Storage is, before anything is made. Files stay on this phone, encrypted.', try: 'Press Choose a password.', unbuilt: 'All of Storage is new.' },
    `${topBar('Storage')}${page(`<div style="display:grid;justify-items:center;gap:16px;padding:12px 0 4px;text-align:center">${lockShape(112)}<h2 style="margin:0;font-size:28px;line-height:36px;font-weight:500">A locked place for your own files</h2>${lede('Photos, papers, videos, anything. Files and their names are encrypted on this phone.')}</div>
      ${lines([item(ic('password', 24, 0, `color:${v('primary')}`), 'One password, typed once', 'Then it stays open on this phone', '', { h: 72 }), item(ic('phone_iphone', 24, 0, `color:${v('primary')}`), 'Only on this phone', 'Never sent to Radicle or a host', '', { h: 72 }), item(ic('save', 24, 0, `color:${v('primary')}`), 'You make the backup copies', 'Deleting the app deletes the files', '', { h: 72 })])}
      ${big('Choose a password', { icon: 'lock' })}${btn('I have a backup copy', { kind: 'text', big: true, href: 'Storage-Restore.dc.html', style: 'justify-content:center;' })}`)}${bottomBar('Storage')}`),

  phone('Storage-Password', 'Storage: choose the password', 'storage',
    { shows: 'The password typed twice, how strong it is, and plain words about forgetting it. The button waits for the tick.', try: 'Tick the box.', unbuilt: 'All of Storage is new.' },
    `${topBar('Choose a password', { back: 'Storage-Start' })}${page(`${field('Password', 'x'.repeat(18), { type: 'password', auto: 'new-password', help: 'Four or more unrelated words are easy to remember and hard to guess' })}<div style="display:grid;gap:6px;padding:0 4px">${bar(82)}<span style="font-size:13px;color:var(--add);font-weight:500">Strong</span></div>${field('The same password again', 'x'.repeat(18), { type: 'password', auto: 'new-password' })}
      ${note('warning', '<strong>There is no way back in without it.</strong> Nobody can reset it: not us, not Apple, not Google. If you forget it, the files are gone.', 'bad')}
      <label style="display:flex;gap:16px;align-items:center;min-height:56px;padding:4px 8px;font-size:16px;line-height:22px">${check('I have it written down or saved in a password manager', 'sure', 'flipSure', 'width:24px;height:24px;flex:none')}I have it written down or saved in a password manager</label>`, { bar: false })}${foot(`${big('Make Storage', { offIf: 'notSure' })}<p role="status" style="margin:0;text-align:center;font-size:13px;min-height:18px;color:${v('on-surface-variant')}">{{ why }}</p>`)}`,
    { state: '{ sure: false }', vals: "sure: s.sure, notSure: !s.sure, flipSure: flip('sure'), why: s.sure ? '' : 'Tick the box first.'," }),

  phone('Storage-Files', 'Storage: your files', 'storage',
    { shows: 'The files, with folders, search and one lock button always in the same place. Adding is the main thing to do.', try: 'Press the three dots of a file, or the lock.', unbuilt: 'All of Storage is new.' },
    `${topBar('Storage', { acts: `<a href="Storage-Locked.dc.html" class="b" style="min-height:40px;padding:0 16px 0 12px;border-radius:20px;background:${v('secondary-container')};color:${v('on-secondary-container')}!important;text-decoration:none;font-size:14px;font-weight:500;display:flex;align-items:center;gap:8px">${ic('lock', 20)}Lock</a><a href="Storage-Settings.dc.html" aria-label="Storage settings" style="width:48px;height:48px;display:grid;place-items:center;color:${v('on-surface-variant')}!important">${ic('settings', 24)}</a>` })}
      ${page(listing())}${fab('Add files', 'add')}${bottomBar('Storage')}${sheet('sheet', 'Passport.jpg', actions, 'closeSheet', false)}`,
    { state: '{ sheet: false }', vals: 'sheet: s.sheet, openSheet: set({ sheet: true }), closeSheet: set({ sheet: false }),' }),

  phone('Storage-Adding', 'Storage: adding files', 'storage',
    { shows: 'Files being encrypted one after another. The rest of the app can be used meanwhile, and a finished file can be opened at once.', try: 'Press Stop.', unbuilt: 'All of Storage is new.' },
    `${topBar('Storage')}${page(listing(`<section aria-live="polite" style="padding:16px 8px 16px 20px;border-radius:24px;background:${v('surface-container-high')};display:grid;gap:8px"><div style="display:flex;align-items:center;gap:12px"><span style="flex:1;min-width:0"><strong style="display:block;font-size:16px;line-height:24px;font-weight:500">Adding 2 of 5</strong>${mut('First steps.mov, 112 of 184 MB')}</span>${btn('Stop', { kind: 'text', big: true })}</div><div style="padding-right:12px">${bar(61)}</div>${mut('You can use the rest of the app while this runs.')}</section>`))}${bottomBar('Storage')}`,
    { state: '{ sheet: false }', vals: 'sheet: s.sheet, openSheet: set({}), closeSheet: set({ sheet: false }),' }),

  phone('Storage-Photo', 'Storage: an open file', 'storage',
    { shows: 'A photo opened inside the app. It is decrypted in memory only; no plain copy is written to the phone.', try: 'Press Save a copy.', unbuilt: 'All of Storage is new.' },
    `<div style="flex:1;min-height:0;display:flex;flex-direction:column;background:#111418;color:#e2e2e9"><header style="margin-top:44px;min-height:64px;padding:0 4px;display:flex;align-items:center;gap:4px"><a href="Storage-Files.dc.html" aria-label="Close" style="width:48px;height:48px;display:grid;place-items:center;color:inherit!important">${ic('close', 24)}</a><span style="flex:1;min-width:0"><strong style="display:block;font-size:16px;font-weight:500">Garden in June.jpg</strong><span style="font-size:13px;opacity:.8">3.1 MB, 12 June</span></span></header>
      <div role="img" aria-label="A sample picture of hills and a sun" style="flex:1;min-height:0;display:grid;align-content:center"><svg viewBox="0 0 390 292" width="390" height="292" aria-hidden="true"><rect width="390" height="292" fill="#a8d4ff"/><circle cx="300" cy="76" r="34" fill="#ffd66b"/><path d="M0 190 Q90 110 190 180 T390 150 V292 H0Z" fill="#6bbf8a"/><path d="M0 232 Q130 170 250 226 T390 214 V292 H0Z" fill="#2f8f5b"/></svg></div>
      <footer style="display:flex;padding:8px 8px 40px">${[['ios_share', 'Save a copy'], ['drive_file_rename_outline', 'Rename'], ['delete', 'Delete']].map(([i, n]) => `<button type="button" style="flex:1;min-height:64px;border:0;background:transparent;color:inherit;font:inherit;font-size:12px;display:grid;justify-items:center;align-content:center;gap:6px">${ic(i, 24)}${n}</button>`).join('')}</footer></div>`),

  phone('Storage-Locked', 'Storage: locked', 'storage',
    { shows: 'After Lock, or on a new phone. The password again, or the face or fingerprint if that was switched on.', try: 'Press Open with a wrong password.', unbuilt: 'All of Storage is new.' },
    `${topBar('Storage')}${page(`<div style="display:grid;justify-items:center;gap:16px;padding:40px 0 8px;text-align:center">${lockShape(112)}<h2 style="margin:0;font-size:28px;line-height:36px;font-weight:500">Storage is locked</h2>${lede('Type the password once and it stays open on this phone.')}</div>
      ${iff('wrong', field('Password', 'x'.repeat(9), { type: 'password', error: 'That is not the password. Nothing was changed.' }), false)}${iff('right', field('Password', '', { type: 'password' }))}
      ${big('Open', { on: 'tryIt', icon: 'lock_open' })}${btn('Use Face ID', { kind: 'tonal', big: true, icon: 'face', style: 'justify-content:center;min-height:56px;' })}`)}${bottomBar('Storage')}`,
    { state: '{ wrong: false }', vals: 'wrong: s.wrong, right: !s.wrong, tryIt: set({ wrong: true }),' }),

  phone('Storage-Settings', 'Storage: settings', 'storage',
    { shows: 'How it stays open, the face or fingerprint lock (off until you turn it on), the password, and the backup copy.', try: 'Flip the face or fingerprint switch.', unbuilt: 'All of Storage is new.' },
    `${topBar('Storage settings', { back: 'Storage-Files' })}${page(`
      ${note('save', 'No backup copy yet. If this phone is lost, so are the 24 files.', 'warn', btn('Make one', { kind: 'text', href: 'Storage-Backup.dc.html' }))}
      ${panel('Opening', `${toggle('Face or fingerprint', 'face', { on: 'flipFace', help: 'Asks each time you open Storage after leaving the app' })}${help('Off: Storage stays open on this phone until you press Lock.')}`)}
      ${lines([act('password', 'Change the password'), act('save', 'Make a backup copy'), act('restore', 'Bring back a backup copy')])}
      ${panel('Space', `${bar(38)}<p style="margin:0;font-size:14px">24 files, 1.2 GB. This phone has 48 GB free.</p>`)}
      ${lines([act('delete_forever', 'Delete Storage and all its files', { bad: true })])}`)}${bottomBar('Storage')}`,
    { state: '{ face: false }', vals: "face: s.face, flipFace: flip('face')," }),

  phone('Storage-Backup', 'Storage: a backup copy', 'storage',
    { shows: 'Everything in one encrypted file, saved where you choose. It opens with the password Storage has today.', try: 'Press Make the backup copy.', unbuilt: 'All of Storage is new.' },
    `${topBar('Backup copy', { back: 'Storage-Settings' })}${page(`${lede('One file with everything in Storage, still encrypted. Keep it somewhere other than this phone.')}
      ${lines([item(ic('description', 24, 0, `color:${v('primary')}`), 'Storage 2026-12-30.mrstorage', '24 files, 1.2 GB', '', { h: 72 }), item(ic('key', 24, 0, `color:${v('primary')}`), 'Opens with today’s password', 'Changing it later does not change this file', '', { h: 72 })])}
      ${panel('When you need it', `<ul style="margin:0;padding-left:20px;font-size:15px;line-height:24px"><li>You delete the app: its files go with it</li><li>You get a new phone</li><li>The phone is lost or broken</li></ul>`)}`, { bar: false })}${foot(big('Make the backup copy', { icon: 'save' }))}`),

  phone('Storage-Restore', 'Storage: bring back a copy', 'storage',
    { shows: 'A backup copy on a new phone: choose the file, type the password it was made with, and see it checked.', try: 'Press Bring back.', unbuilt: 'All of Storage is new.' },
    `${topBar('Bring back a copy', { back: 'Storage-Start' })}${page(`${lines([item(fileMark('zip'), 'Storage 2026-12-30.mrstorage', '24 files, 1.2 GB', iconBtn('close', 'Choose another copy', { size: 48, is: 24 }))])}
      ${field('The password of this copy', 'x'.repeat(18), { type: 'password', help: 'The one Storage had when the copy was made' })}
      ${note('check_circle', 'The copy is whole: 24 of 24 files were checked.', 'ok')}${note('info', 'Files you already have are kept. A file with the same name gets a number.')}`, { bar: false })}${foot(big('Bring back 24 files', { icon: 'restore' }))}`),
];
