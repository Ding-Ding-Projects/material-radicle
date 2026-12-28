import { app, wizard, head, foot, btn, iconBtn, badge, group, box, row, col, code, mut, p, help, h2, facts, note, pre, iff, route, ic, line, bar, spin, dialog, v, LINE, MONO } from '../lib.mjs';

export const step = (state, title, detail, time) => {
  const icon = { done: ic('check_circle', 20, `color:${v('primary')}`), active: spin(20), todo: ic('radio_button_unchecked', 20, `color:${v('outline')}`), fail: ic('cancel', 20, 'color:var(--bad)'), skip: ic('remove_circle_outline', 20, `color:${v('outline')}`) }[state];
  const word = { done: 'Done', active: 'Working', todo: 'Waiting', fail: 'Failed', skip: 'Not started' }[state];
  return line(`${icon}<span style="flex:1 1 220px;min-width:0;line-height:20px"><span style="font-weight:${state === 'active' || state === 'fail' ? 650 : 500}">${title}</span>${detail ? `<span style="display:block;font-size:13px;color:${v('on-surface-variant')}">${detail}</span>` : ''}</span>${mut(time ?? '', 'font-variant-numeric:tabular-nums')}<span style="width:78px;text-align:right;font-size:13px;font-weight:600;color:${state === 'fail' ? 'var(--bad)' : v('on-surface-variant')}">${word}</span>`);
};
export const steps = (list) => box(list.join(''));
export const log = (t, o = {}) => group(o.title ?? 'Output', pre(t, `height:${o.h ?? 150}px;white-space:pre;overflow-wrap:normal`), { side: btn('Copy output', { kind: 'text', icon: 'content_copy' }) });

export default [
  { name: 'Progress', page: 'deploy', title: 'Live progress', w: 1180, h: 760,
    note: { shows: 'A deployment while it runs: the step, how far it is, real output, and the route filling in from the top.', try: 'Press Cancel. The dialog says what exists already and what stays behind.', unbuilt: 'Percentages come from what Docker reports. When a step reports no size, show the step only, never a made-up number.' },
    state: `{ ask: false }`, vals: `ask: s.ask, askOn: set({ ask: true }), askOff: set({ ask: false }),`,
    body: app({ nav: 'New deployment', top: wizard(3, 'Deploying demo-radicle', 'You can leave this screen. The deployment keeps running.'),
      side: route([['inventory_2', 'Image', 'Published image', 'Commit 63044ceffdac', 'active'], ['database', 'Keeps data in', 'demo-radicle-data', '', 'todo'], ['deployed_code', 'Runs on', 'Docker on this computer', '', 'todo'], ['link', 'You open', 'http://192.0.2.20:8080', 'Shown as a link after it answers', 'todo']], { title: 'Progress', live: true }),
      foot: foot(mut('Started 14:31:02'), btn('Cancel', { kind: 'outlined', on: 'askOn' })),
      over: iff('ask', dialog('Cancel this deployment?', `${p('The image is still downloading. No container or volume has been created.')}${facts([['Stops now', 'The download'], ['Stays', 'Parts of the image already downloaded, about 180 MB. Docker reuses them next time.'], ['Nothing else', 'was created or changed']])}`, btn('Keep going', { kind: 'text', on: 'askOff' }) + btn('Cancel deployment', { kind: 'danger', on: 'askOff' })), false) },
    `${col(`<div role="status" style="display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px"><span style="font-size:16px;font-weight:650;flex:1">Downloading the image</span>${mut('184 of 297 MB, about 9 seconds left at this speed', 'font-variant-numeric:tabular-nums')}</div>${bar('62%')}`, 10)}
    ${steps([step('done', 'Check Docker', 'Version 27.4.0, Linux containers', '1 s'), step('active', 'Download the image', '', '14 s'), step('todo', 'Create the data volume'), step('todo', 'Create and start the container'), step('todo', 'Wait until the Radicle node answers'), step('todo', 'Open the address from this computer')])}
    ${log(`14:31:03  docker version: engine 27.4.0, linux/amd64
14:31:04  docker pull ghcr.io/ding-ding-projects/material-radicle:63044ceffdac
14:31:05  63044ceffdac: Pulling from ding-ding-projects/material-radicle
14:31:06  a2318d6c47ec: Pull complete
14:31:11  5c1b8e0f9d27: Pull complete
14:31:16  e09f3b7d4c12: Downloading  112.4MB/176.0MB`, { h: 112 })}`) },
  { name: 'Success', page: 'deploy', title: 'Success', w: 1180, h: 760,
    note: { shows: 'The moment it works. It appears only after the address on screen answered. The one big action is to create the owner account.', try: 'Reload the board to see the route complete from top to bottom. Turn the motion tweak off for the still version.', unbuilt: 'If the check passed on 127.0.0.1 but not on the network address, say so and show the failure screen for that check.' },
    css: '@keyframes ring{from{transform:scale(.6);opacity:.7}to{transform:scale(2.1);opacity:0}}',
    body: app({ nav: 'New deployment', top: '', side: route([['inventory_2', 'Image', 'Published image', 'Commit 63044ceffdac', 'done'], ['database', 'Keeps data in', 'demo-radicle-data', 'Survives updates', 'done'], ['deployed_code', 'Runs on', 'Docker on this computer', 'Restarts with Docker', 'done'], ['link', 'You open', 'http://192.0.2.20:8080', 'Devices on my network', 'done']], { title: 'Made in 58 seconds', play: true, live: true }),
      foot: foot(btn('Go to Instances', { kind: 'text', href: 'Instances.dc.html' }), btn('Open and create the owner account', { kind: 'filled', icon: 'open_in_new' })) },
    `<div style="display:flex;flex-direction:column;gap:22px;max-width:640px;padding-top:36px">
      <span aria-hidden="true" style="position:relative;width:52px;height:52px;border-radius:999px;background:${v('primary')};color:${v('on-primary')};display:grid;place-items:center;animation:pop .4s cubic-bezier(.2,0,0,1) .56s both">${ic('check', 30)}<span style="position:absolute;inset:0;border-radius:999px;border:2px solid ${v('primary')};opacity:0;animation:ring .9s cubic-bezier(.2,0,0,1) .8s"></span></span>
      <div style="display:flex;flex-direction:column;gap:6px"><h1 style="margin:0;font-size:32px;line-height:38px;font-weight:600;letter-spacing:-.02em">demo-radicle is running</h1>${p('The Radicle node answered at this address from this computer.', `color:${v('on-surface-variant')};font-size:15px`)}</div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 10px 10px 18px;border:2px solid ${v('primary')};border-radius:18px;background:${v('surface')}"><span style="flex:1 1 260px;font-family:'Google Sans Code',monospace;font-size:21px;line-height:32px;font-weight:500;overflow-wrap:anywhere">http://192.0.2.20:8080</span>${btn('Copy link', { icon: 'content_copy' })}</div>
      ${note('person_add', '<b>Create the owner account now.</b> The first person to register on a new host becomes its owner, and anyone on your network can open this link.', 'warn')}
      ${facts([['Checked', `14:32:00, ${code('GET /api/v1/node')} answered 200 in 41 ms`], ['Radicle peers', `${code('192.0.2.20:8776')}`], ['Reachable from', 'Devices on your network, unless a firewall on this computer blocks them. Not the internet.']])}
    </div>`) },
  { name: 'Failure', page: 'deploy', title: 'Failure', w: 1180, h: 760,
    note: { shows: 'A failed step with everything needed to fix it: the step, the exact command, the exit code, the last output, and what was left behind.', try: 'Press Remove what was made to see the exact list first.', unbuilt: 'Matching common errors to a suggested fix. When there is no match, the first action is Try again.' },
    state: `{ ask: false }`, vals: `ask: s.ask, askOn: set({ ask: true }), askOff: set({ ask: false }),`,
    body: app({ nav: 'New deployment', top: wizard(3, 'The container did not start', 'Port 8080 is already used by another program on this computer.'),
      side: route([['inventory_2', 'Image', 'Published image', 'Downloaded, kept', 'done'], ['database', 'Keeps data in', 'demo-radicle-data', 'Created, empty', 'done'], ['deployed_code', 'Runs on', 'demo-radicle', 'Created, not started', 'fail'], ['link', 'You open', 'No address yet', '', 'todo']], { title: 'How far it got', live: true, after: btn('Remove what was made', { kind: 'outlined', on: 'askOn', style: 'width:100%' }) }),
      foot: foot(btn('Copy report', { kind: 'text', icon: 'content_copy' }), btn('Try again', { kind: 'outlined', href: 'Progress.dc.html' }) + btn('Use port 8081 instead', { kind: 'filled', href: 'Progress.dc.html' })),
      over: iff('ask', dialog('Remove what was made?', `${p('This deletes exactly these two things:')}${facts([['Container', `${code('demo-radicle')}, never started`], ['Volume', `${code('demo-radicle-data')}, empty`]])}${help('The downloaded image stays, so the next try is quicker.')}`, btn('Keep them', { kind: 'text', on: 'askOff' }) + btn('Remove both', { kind: 'danger', on: 'askOff' })), false) },
    `${group('What to do', p('Use another port, or close the program that uses 8080 and try again. Your choices are kept, and finished steps are not repeated.'))}
    ${group('Failed step', col(facts([['Step', '4 of 6, create and start the container'], ['Exit code', code('125')], ['Time', '14:31:27, after 1 second']]) + pre(`docker run --detach --name demo-radicle --restart unless-stopped --label dev.materialradicle.instance=demo-7f3a --publish 0.0.0.0:8080:8080 --publish 0.0.0.0:8776:8776 --env RAD_ALIAS=demo-radicle --volume demo-radicle-data:/radicle ghcr.io/ding-ding-projects/material-radicle:63044ceffdac`), 12))}
    ${log(`0d4f6c1b7a92e85f3b6d0c9a1e7f24583bd96c0a5e81f7c24d3b9a60e5f1c872
docker: Error response from daemon: driver failed programming external
connectivity on endpoint demo-radicle: Bind for 0.0.0.0:8080 failed:
port is already allocated.`, { title: 'Last output', h: 104 })}`) },
];
