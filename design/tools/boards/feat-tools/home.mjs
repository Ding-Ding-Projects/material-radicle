import { badge, boardOnly, btn, chip, head, help, ic, iff, li, list, mut, note, panel, row, split, v } from '../../lib.mjs';
import { HIT, search, spin, tools } from './parts.mjs';

const mine = [
  ['File converter', 'sync_alt', 'Pictures, sound, tables, archives and PDF pages', 'Converter', 'file convert png csv pdf zip wav'],
  ['Base64', 'code', 'Text and files to Base64 and back, and data URLs', 'Base64-Text', 'encode decode data url'],
  ['Make types', 'data_object', 'JSON, JSON Schema or GraphQL into code types', 'Types-Generate', 'quicktype typescript rust go python'],
  ['JSON editor', 'account_tree', 'Tree, code and table over one document', 'JSON-Editor', 'edit query path schema'],
];

const pc = [
  ['Virtual disks', 'hard_drive', 'Make, attach, resize and pack VHD and VHDX files', 'Virtual-Disks', 'vhd vhdx iso quick pack disk'],
  ['Test machines', 'desktop_windows', 'Throwaway Windows, Ubuntu and Debian machines', 'Test-Machines', 'vmware virtualbox vm'],
  ['Installer builder', 'deployed_code', 'One project, every kind of Windows installer', 'Installer-Studio', 'inno nsis wix msi squirrel setup'],
  ['Container sites', 'web', 'Draw a site, then run it in a container', 'Site-Projects', 'docker website html builder'],
];

export default [
  {
    name: 'Tools-Home', title: 'Tools', page: 'tools', min: 720,
    note: { shows: 'The one page behind Tools in the main navigation. Each tool is a page inside it, and its code is fetched the first time it is opened.', try: 'Search for "csv". Then look at Opening and Did not load in the board switch.', unbuilt: 'All of it. Other groups of tools add their own heading to this list; this board shows the group that runs on the device and the group that needs the desktop app.' },
    state: "{ q: '', re: false, at: 0 }",
    body: tools('Tools', `${head('Tools', 'Small jobs you can do here instead of in another app.')}
${boardOnly(chip('Ready', 'is0', 'to0') + chip('Opening', 'is1', 'to1') + chip('Did not load', 'is2', 'to2'))}
${iff('is2', note('error', 'File converter did not load. The connection dropped while its code was on the way. Nothing you had open is lost.', 'bad', btn('Try again', { kind: 'filled', on: 'to1' })), false)}
${split(`${row(search('Find a tool', { bind: 'q', on: 'setQ', re: 're', flip: 'flipRe', w: 320 }))}
${iff('device', panel('On this device', `<ul style="list-style:none;margin:-1px 0 0;padding:0">${mine.map(([n, i, d, h], k) => iff(`show${k}`, li(`${k === 0 ? `${iff('is1', spin(24), false)}${iff('not1', ic(i, 24, 0, `color:${v('primary')}`))}` : ic(i, 24, 0, `color:${v('primary')}`)}<span style="flex:1 1 150px;min-width:0"><strong style="display:block;font-weight:600">${n}</strong>${k === 0 ? `${iff('is1', mut('Fetching it, 210 of 480 kB'), false)}${iff('not1', mut(d))}` : mut(d)}</span>${btn('Open', { kind: 'text', href: `${h}.dc.html` })}`, { h: 60 }))).join('')}</ul>${iff('none', `<div style="padding:14px 16px">${note('search_off', 'No tool matches that.', 'plain', btn('Clear the search', { kind: 'text', on: 'clear' }))}</div>`, false)}`, { flush: true, actions: badge('Works offline once opened', 'ok', 'offline_pin') }))}
${iff('pc', panel('On a Windows PC', list(pc.map(([n, i, d, h], k) => iff(`show${k + mine.length}`, li(`${ic(i, 24, 0, `color:${v('primary')}`)}<span style="flex:1 1 150px;min-width:0"><strong style="display:block;font-weight:600">${n}</strong>${mut(d)}</span>${btn('Open', { kind: 'text', href: `${h}.dc.html` })}`, { h: 60 })))), { flush: true, actions: badge('Desktop app only', 'plain', 'desktop_windows') }))}`,
`${panel('Your last files', list([['garden-map.webp', 'Converted, 11:20', 'image', 'Converter'], ['report.pdf.base64.txt', 'Encoded, 10:54', 'draft', 'Base64-Files'], ['garden.ts', 'Types made, yesterday', 'data_object', 'Types-Generate']].map(([n, d, i, h]) => li(`<a href="${h}.dc.html" style="flex:1;min-width:0;min-height:44px;display:flex;align-items:center;gap:12px;color:inherit;text-decoration:none">${ic(i, 20)}<span style="min-width:0;overflow-wrap:anywhere"><strong style="font-weight:600">${n}</strong><br>${mut(d)}</span></a>`, { h: 52, nowrap: true }))), { flush: true, actions: btn('Clear', { kind: 'text' }) })}
${panel('Private by design', help('These tools never send a file anywhere. The work runs beside the page, so the page keeps answering, and a file is read in pieces with a set size limit.'))}`)}`),
    vals: String.raw`q: s.q, re: s.re, setQ: (e) => this.setState({ q: e.target.value }), flipRe: flip('re'), clear: set({ q: '', re: false }),
      is0: s.at === 0, is1: s.at === 1, is2: s.at === 2, not1: s.at !== 1, to0: set({ at: 0 }), to1: set({ at: 1 }), to2: set({ at: 2 }),
      ...(() => { ${HIT}
        const f = hit(s.q, s.re), on = ${JSON.stringify([...mine, ...pc].map((m) => m.join(' ')))}.map(f);
        return { ...Object.fromEntries(on.map((x, i) => ['show' + i, x])), none: !on.some(Boolean), device: on.slice(0, ${mine.length}).some(Boolean) || !on.some(Boolean), pc: on.slice(${mine.length}).some(Boolean) };
      })(),`,
  },
];
