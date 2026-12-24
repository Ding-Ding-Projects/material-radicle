# Material Radicle Deploy

A separate desktop app that puts a Material Radicle host (a Radicle node, radicle-httpd and the web
app) on a target you choose and gives back a link that was checked. It is not the client in
`desktop/`; it has its own name, app id and installer.

## What it promises

- Success is shown only after a real check answered. Otherwise you see the failing step, its
  command with secrets masked, the exit code, the last output lines and what to do next.
- Tools run with argument arrays, never through a shell string.
- It manages only the instances it created and recorded.
- Data is deleted only when you ask for that separately.
- Nothing is made reachable from the public internet without an explicit choice.
- The first account created on a new host becomes its owner, so open the link and create it right away.

## Targets

| Folder in `src/targets/` | State |
|---|---|
| `docker-local` | Docker on this computer |
| `docker-ssh` | Docker on another machine through your own `ssh` |
| `vmware`, `virtualbox` | the published appliance in a virtual machine on this computer, see below |
| `aws-container`, `aws-appliance` | your own AWS account through the AWS CLI, see below |
| `usb`, `raspberry-pi` | a removable drive or a Raspberry Pi card, written from this computer, see below |

The Docker targets use `docker run` with a named volume and a label that marks the instance. Docker
Compose is reported when present but not required. A checked address means this computer reached
it; a firewall can still block other devices, and the app says so.

## USB drive and Raspberry Pi

Only removable USB and SD drives can be chosen, nothing is preselected, and the disk number has to be typed. The writer runs elevated through the native Windows prompt, checks the drive again before erasing it and reads every byte back. Screens: `scripts/capture-flash.mjs`.

The Raspberry Pi image is built by `appliance/build-arm64.sh` in the appliance workflow and booted in QEMU on a generic machine before it is published. That boot does not cover the Raspberry Pi firmware, kernel or hardware.

## Layout

```
src/main.mjs, preload.cjs, ipc.mjs   window and the validated bridge
src/core/                            shared contract (below)
src/targets/<id>/index.mjs           one target each; src/targets/index.mjs lists them
src/appliance/                       the appliance images and what the VM targets share
ui/                                  renderer (built by Vite into app-ui/)
ui/targets/<id>.mjs                  optional extra wizard panel for a target
scripts/                             source archive, screen captures
test/                                node:test, with fake tools
```

## Target contract

A target module exports these names:

```js
export const id, title, summary;           // title and summary: a string or { en, 'zh-HK' }
export async function detect(ctx);         // { available, why, facts: [[label, value]], fix?: { call, label }, link? }
export function fields(ctx, values);       // field descriptions, may be async
export async function plan(ctx, values);   // { steps: [{ id, title, detail }], creates: [{ kind, name, cost? }], warnings: [], data? }
export async function deploy(ctx, plan, values); // { url?, ssh?: { command, then }, notes?: [], record }
export const actions;                      // { start, stop, restart, logs, update, duplicate, remove, health, terminal, workflow }: all optional
export const calls;                        // optional: extra calls a wizard panel may make, { name: async (ctx, args) }
export function removal(ctx, record);      // optional: { removes: [{ kind, name }], data: [{ kind, name }] }
```

`fields` entries: `{ name, type, label, help?, default?, required?, pattern?, patternHelp?, options?:
[{ value, label }], min?, max?, showIf?: { name, equals } or a list of them that must all match }` with type `text`, `port`, `number`,
`select`, `checkbox`, `secret`, `file`, `folder` or `hidden` (set by a panel). Values are checked
against these before `plan`; unknown names are refused. `secret` values are masked everywhere and
must not be put in the record.

`ctx`:

| Member | Use |
|---|---|
| `run(tool, args, { timeout, onLine, signal, mask, input, inputFile, cwd, env, allowFail, recovery, quiet })` | returns `{ code, stdout, stderr, lines }`; throws `StepError` with command, code and last lines. Pass `signal: null` for cleanup that must run after Cancel |
| `step(id, state, detail)` | state: `pending`, `running`, `done`, `failed`, `skipped` |
| `log(line)`, `signal` | output shown under the steps; cancel signal |
| `confirm({ title, body, facts, confirmLabel })` | asks the user; `false` when declined, cancelled or nobody is there |
| `left(key, text)` | what a failed or cancelled run leaves behind; pass `null` to clear |
| `registry` | `list, get, add, update, remove`; call `add` with `status: 'incomplete'` before creating things |
| `ports.free(preferred, { taken, local })` | a port that is free and not taken |
| `health.check(url)`, `health.wait(url, { timeout, interval, alive })` | `GET url/api/v1/node` |
| `download(url, { dest, sha256, resume, onProgress })` | https only, resumable, checksum checked |
| `secrets` | `set, get, delete, available` (Electron `safeStorage`) |
| `source` | `info()`, `verify()` for the included source archive |
| `lan()`, `resolve(host)`, `openApp(path)`, `newId()`, `settings`, `dataDir`, `env`, `platform` | |

`src/core/appliance.mjs` finds the latest appliance release and downloads one image, joining split
parts and checking `APPLIANCE-SHA256SUMS.txt`: `fetchAppliance(ctx, 'qcow2' | 'raw')`.

`duplicate` returns `{ values }` to prefill the wizard. `remove` receives `{ deleteData }` and
returns `{ forget: false, record }` when something is kept. Throw `StepError(text, { command, code,
tail, recovery })`; a recovery entry is text, or `{ text, values }` to offer another try.

### Optional fields the window can use

All of these may be left out; the window then shows less, never something made up.

- A plan step may carry `commands` (strings), shown on the review screen behind a switch. Never put a secret in one.
- A target may export `preview(ctx, values, fields)` returning `{ stops: [{ icon, label, value, detail?, step?, pending? }], suggested: {} }` for the "What will be made" column. Without it a general one is worked out from the fields.
- A host object may set `commandPrefix` (for example `['ssh', 'user@host']`) so shown commands match what runs.
- A health answer may set `state: 'stopped'`, so the list says "Stopped" rather than "No answer".
- A select option may carry `detail`. Choices of three or fewer become radio cards, longer lists use the shared searchable dropdown.

The window keeps three related settings: `reach` and `imageSource` (first choices for new deployments) and `openOwner` (open the new host after success, because the first person to register owns it).

### A complete small target

```js
import { L } from '../../core/text.mjs';

export const id = 'example';
export const title = L('Example', '例子');
export const summary = L('Starts one program.', '啟動一個程式。');

export async function detect(ctx) {
  const out = await ctx.run('docker', ['--version'], { allowFail: true });
  return { available: out.code === 0, why: L('Checked docker.', '已檢查 docker。'), facts: [] };
}

export const fields = () => [{ name: 'name', type: 'text', label: L('Name', '名稱'), required: true, pattern: '[a-z0-9-]+' }];

export async function plan(ctx, values) {
  return {
    steps: [{ id: 'start', title: L('Start', '啟動'), detail: values.name }],
    creates: [{ kind: L('Container', '容器'), name: values.name }],
    warnings: [],
  };
}

export async function deploy(ctx, plan, values) {
  ctx.step('start', 'running');
  await ctx.run('docker', ['run', '-d', '--name', values.name, '-p', '8080:8080', 'ghcr.io/ding-ding-projects/material-radicle']);
  const found = await ctx.health.wait('http://127.0.0.1:8080');
  if (!found.ok) throw new Error('No answer.');
  ctx.step('start', 'done');
  return { url: 'http://127.0.0.1:8080', record: { name: values.name, url: 'http://127.0.0.1:8080' } };
}

export const actions = {
  async health(ctx, record) {
    const found = await ctx.health.check(record.url);
    return { ok: found.ok, detail: found.detail, url: record.url };
  },
};
```

### Wizard panel

`ui/targets/<id>.mjs` exports `{ mount(element, api) }` or `null`. `api` has `values()`,
`setValue(name, value)` (declare a `hidden` field for it), `call(name, args)`, `t(text)`, `lang` and
`open(targetId)`. A panel with `top: true` sits above the form, and `mount` may return a function that
is called after every redraw.

## Virtual machines

The VMware and VirtualBox targets run the published appliance on this computer.

- The `qcow2` release file is downloaded (resumed if it was cut off), joined from its parts and checked
  against `APPLIANCE-SHA256SUMS.txt`. It is converted to a sparse VMDK in Node, which both programs
  attach directly, so there is no converter to install and no zstd step.
- The system disk and the data disk are separate. A small NoCloud seed disk formats the empty data
  disk on first start, mounts it at `/var/lib/radicle` and prints the address on the serial console.
  An update replaces only the system disk, and puts the old one back if the new one does not answer.
- The default is 2 processors, 2 GB and a bridged network. "This computer only" uses NAT; VirtualBox
  forwards the ports to `127.0.0.1` unless other devices are allowed, and VMware adds a forward to its
  shared NAT settings only when asked.
- Removing a machine keeps the data disk unless you tick the box. Nothing is touched in a folder
  that lacks this app's note for the instance.

What has and has not been exercised: planning, failure, cancel, update and removal run in tests
against fake `vmrun` and `VBoxManage`. VMware's own disk tool read a converted disk back byte for
byte. No appliance has yet been booted by this app in VMware or VirtualBox.

## AWS

Both targets work only through your installed AWS CLI (version 2), with argument arrays and JSON
output. The app never reads or stores an AWS key or password: you sign in in the browser
(`aws sso login` or `aws login`) and confirm the account and region it shows. Nothing is created
before that, a plan that shows each billed item with its monthly list price (or says it is not known),
the total of the known amounts and a "See AWS prices" link, then asks a second time. The prices are
read from the public AWS price lists by `node scripts/read-aws-prices.mjs` and carry that date.
question. Everything created is tagged `created-by=material-radicle-deploy` and `mrd-instance=<id>`.

- **AWS container** (`aws-container`): the published image is copied by digest into its own ECR
  repository (no Docker needed), then one CloudFormation stack makes a Fargate service behind a load
  balancer, an encrypted EFS file system for `/radicle`, logs and security groups. You choose who
  can reach it: your AWS network only, your own address, or anyone (a separate tick box). Without an
  ACM certificate it is plain HTTP. Port 8776 is not reachable from outside. "GitHub workflow" saves
  a workflow that updates the service with GitHub's OIDC role, for you to review; nothing is
  committed.
- **AWS virtual machine** (`aws-appliance`): the appliance disk is downloaded, written raw (about
  12 GB, in the download folder, deleted after upload), uploaded to a temporary S3 bucket, imported
  with VM Import and registered as a private AMI. A tiny seed disk carries the first-boot settings
  and the public half of a new SSH key. The server's host key is read from its console, and a real
  SSH login has to work before the command or "Open terminal" is offered. By default the web port
  stays closed and the link goes through an SSH tunnel that lives while the app runs. The temporary
  upload and import role are deleted after you confirm. The data disk is kept on removal unless you
  choose otherwise. Your AWS user needs `iam:PassRole` for the import role it creates.

Not exercised: everything above runs only against a fake AWS CLI in `test/aws.test.mjs`. No AWS
account was signed in to and nothing was ever created there, so the CloudFormation templates, the
disk import, the EC2 boot of the appliance and the console host key have never run for real. Check
current AWS documentation and prices before relying on them.

## Commands

```
npm test -w deployer                  unit tests with fake tools
npm run build -w deployer             build the renderer into app-ui/
npm run start -w deployer             run from the checkout
npm run dist:win -w deployer          Squirrel installer and portable exe in release/ (unsigned)
```

`build.bat` and `build-installer.bat` at the root build both apps.

## The included source

At build time `scripts/make-source.mjs` packs the exact commit with `git archive` into
`resources/source.tar.gz` and records its SHA-256. The app checks the hash before it sends the
archive to `docker build`. The Source page shows the commit.
