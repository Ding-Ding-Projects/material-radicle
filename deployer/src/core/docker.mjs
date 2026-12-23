// The shared Docker deployment: used on this computer and, through ssh, on another one.
// A "host" says how to run docker there and how that machine can be reached.
import { accountFields, checkAccount, seedOwner } from './owner.mjs';
import { StepError, CancelledError, sleep, throwIfCancelled } from './errors.mjs';
import { L } from './text.mjs';
import { isPrivateAddress, HEALTH_PATH } from './net.mjs';

export const REPO = 'ghcr.io/ding-ding-projects/material-radicle';
export const LABEL = 'dev.dingding.materialradicle.deploy.instance';
const NAME_PATTERN = '[a-z0-9][a-z0-9-]{0,39}';
// Exit 0 only when the node itself runs; the web part alone answers with state "stopped".
const PROBE = `fetch('http://127.0.0.1:8080${HEALTH_PATH}').then(r=>r.ok?r.json():{state:'stopped'}).then(n=>process.exit(n.state==='stopped'?1:0)).catch(()=>process.exit(1))`;

export const OWNER_NOTE = L(
  'Open the link and create your account right away. The first account created on a new host becomes its owner.',
  '請即刻開啟連結並建立帳戶。新主機第一個建立嘅帳戶會成為擁有者。',
);

export function dockerFields() {
  return [
    { name: 'name', type: 'text', label: L('Name', '名稱'), help: L('Small letters, numbers and hyphens. Leave empty for a free name.', '細楷字母、數字同連字號。留空就自動改名。'), pattern: NAME_PATTERN },
    { name: 'imageSource', type: 'select', label: L('Where the image comes from', '映像來源'), default: 'published', options: [
      { value: 'published', label: L('Published image (recommended)', '已發佈映像（建議）'), detail: L('Downloaded from the GitHub container registry.', '由 GitHub 容器登錄庫下載。') },
      { value: 'build', label: L('Build from the included source', '用附帶原始碼自行建置'), detail: L('Uses the source that came with this app. Needs the internet for the base images.', '用呢個程式附帶嘅原始碼。基礎映像要上網攞。') },
    ] },
    { name: 'tag', type: 'text', label: L('Image tag', '映像標籤'), default: 'latest', required: true, pattern: '[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}', showIf: { name: 'imageSource', equals: 'published' } },
    { name: 'reach', type: 'select', label: L('Who can open it', '邊個可以開啟'), default: 'lan', help: L('The first person to register on a new host becomes its owner, so create your account as soon as it starts.', '新主機第一個註冊嘅人係擁有者，所以一開機就快啲開帳戶。'), options: [
      { value: 'lan', label: L('Devices on the same network', '同一網絡嘅裝置'), detail: L('Phones and computers at home or work can open it, and could register before you.', '屋企或者公司嘅手機同電腦都開到，亦可能搶先過你註冊。') },
      { value: 'local', label: L('Only the computer that runs it', '只限執行嗰部電腦'), detail: L('Other devices cannot connect.', '其他裝置連唔到。') },
    ] },
    { name: 'publicOk', type: 'checkbox', label: L('Allow access from the internet if that computer has a public address', '如果嗰部電腦有公開位址，容許由互聯網存取'), help: L('Anyone who finds the address could reach it. Leave this off unless that is what you want.', '搵到個位址嘅人都可以連到。除非你真係想咁，否則唔好剔。'), showIf: { name: 'reach', equals: 'lan' } },
    { name: 'webPort', type: 'port', label: L('Web port', '網頁連接埠'), min: 1024, help: L('Leave empty to pick a free one, starting at 8080.', '留空就由 8080 起自動揀一個空置嘅。') },
    { name: 'peerPort', type: 'port', label: L('Radicle peer port', 'Radicle 節點連接埠'), min: 1024, help: L('Leave empty to pick a free one, starting at 8776.', '留空就由 8776 起自動揀一個空置嘅。') },
    ...accountFields(),
  ];
}

const lines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);

async function dockerNames(host) {
  const containers = lines((await host.docker(['ps', '-a', '--format', '{{.Names}}'])).stdout);
  const volumes = lines((await host.docker(['volume', 'ls', '--format', '{{.Name}}'])).stdout);
  return { containers: new Set(containers), volumes: new Set(volumes) };
}

async function publishedPorts(host) {
  const out = (await host.docker(['ps', '--format', '{{.Ports}}'])).stdout;
  return [...out.matchAll(/:(\d+)(?:-(\d+))?->/g)].map((m) => Number(m[1]));
}

export async function checkEngine(host) {
  const { stdout } = await host.docker(['version', '--format', '{{.Server.Version}}'], {
    timeout: 30_000,
    recovery: host.engineRecovery,
  });
  return stdout.trim();
}

export async function planDocker(ctx, host, targetId, values) {
  const engine = await checkEngine(host);
  const records = ctx.registry.list().filter((r) => r.hostKey === host.key);
  const used = await dockerNames(host);
  const recorded = new Set(ctx.registry.list().map((r) => r.name));
  const free = (name) => !recorded.has(name) && !used.containers.has(name) && !used.volumes.has(`${name}-data`);
  let name = values.name;
  if (name && !free(name)) {
    throw new StepError(L(`The name ${name} is already in use.`, `名稱 ${name} 已經有人用。`), { recovery: [L('Choose another name, or leave the name empty.', '揀另一個名，或者留空。')] });
  }
  for (let n = 1; !name; n++) if (free(n === 1 ? 'material-radicle' : `material-radicle-${n}`)) name = n === 1 ? 'material-radicle' : `material-radicle-${n}`;

  const taken = [...records.flatMap((r) => Object.values(r.ports ?? {})), ...(await publishedPorts(host))];
  const choose = async (wanted, start) => {
    const port = await ctx.ports.free(wanted || start, { taken, local: host.local });
    if (wanted && port !== wanted) throw new StepError(L(`Port ${wanted} is already in use.`, `連接埠 ${wanted} 已被使用。`), { recovery: [L('Choose another port, or leave it empty.', '揀另一個連接埠，或者留空。')] });
    taken.push(port);
    return port;
  };
  const web = await choose(values.webPort, 8080);
  const peer = await choose(values.peerPort, 8776);

  const account = checkAccount(values);
  const warnings = [];
  const isPublic = await host.isPublic();
  if (values.reach === 'lan' && isPublic) {
    if (!values.publicOk) {
      throw new StepError(L('That computer has a public internet address, so "devices on the same network" would make it reachable from the internet.', '嗰部電腦有公開互聯網位址，揀「同一網絡嘅裝置」即係可以由互聯網連到。'), {
        recovery: [
          { text: L('Keep it to that computer only', '只限嗰部電腦'), values: { reach: 'local' } },
          L('Or tick the box that allows internet access, if that is what you want.', '又或者，如果你真係想，就剔選容許互聯網存取。'),
        ],
      });
    }
    warnings.push(L('This will be reachable from the public internet.', '呢個部署可以由公開互聯網連到。'));
  }

  let image = `${REPO}:${values.tag || 'latest'}`;
  if (values.imageSource === 'build') {
    const source = await ctx.source.verify();
    image = `material-radicle:src-${source.commit.slice(0, 12)}`;
    warnings.push(L('Building takes several minutes and needs an internet connection for the base images.', '建置需要幾分鐘，亦需要上網下載基礎映像。'));
  }
  const bind = values.reach === 'local' ? L('this computer only', '只限本機') : L('the network', '網絡');
  const steps = [
    { id: 'engine', title: L('Check Docker', '檢查 Docker'), detail: `Docker ${engine}` },
    { id: 'image', title: values.imageSource === 'build' ? L('Build the image', '建置映像') : L('Download the image', '下載映像'), detail: image },
    { id: 'create', title: L('Create the data volume and container', '建立資料磁碟區同容器'), detail: name },
    ...(account ? [{ id: 'account', title: L('Pre make the host account', '預先開好主機帳戶'), detail: account.username }] : []),
    { id: 'health', title: L('Wait until the node answers', '等節點回應'), detail: L('Up to 3 minutes', '最多 3 分鐘') },
    { id: 'address', title: L('Check the address', '檢查位址') },
  ];
  const creates = [
    { kind: L('Container', '容器'), name },
    { kind: L('Data volume', '資料磁碟區'), name: `${name}-data` },
    { kind: L('Image', '映像'), name: image },
    { kind: L('Open port', '開放連接埠'), name: L(`${web} (web), ${peer} (peers), to ${bind.en}`, `${web}（網頁）、${peer}（節點），對象：${bind['zh-HK']}`) },
  ];
  // The programs each step runs, shown behind a switch on the review screen. No secrets are in them.
  const cmd = (...args) => [...(host.commandPrefix ?? []), 'docker', ...args].join(' ');
  const run = runArgs({ id: '<instance id>', name, volume: `${name}-data`, image, reach: values.reach, ports: { web, peer } });
  const commands = {
    engine: [cmd('version', '--format', '{{.Server.Version}}')],
    image: [values.imageSource === 'build' ? cmd('build', '-f', 'docker/Dockerfile', '-t', image, '-') : cmd('pull', image)],
    create: [cmd('volume', 'create', '--label', `${LABEL}=<instance id>`, `${name}-data`), cmd(...run)],
    health: [cmd('exec', name, 'node', '-e', `<GET ${HEALTH_PATH}>`)],
    address: [`GET ${HEALTH_PATH} on port ${web}`],
  };
  for (const step of steps) if (commands[step.id]) step.commands = commands[step.id];
  return { steps, creates, warnings, data: { targetId, name, web, peer, image } };
}

async function imageId(host, image) {
  return (await host.docker(['image', 'inspect', '--format', '{{.Id}}', image], { quiet: true })).stdout.trim();
}

// Downloads or builds the image and returns the pinned reference that will run.
export async function obtainImage(ctx, host, { imageSource, tag }) {
  if (imageSource === 'build') {
    const source = await ctx.source.verify();
    const name = `material-radicle:src-${source.commit.slice(0, 12)}`;
    await host.docker(['build', '-f', 'docker/Dockerfile', '-t', name, '-'], {
      inputFile: source.archive,
      timeout: 45 * 60_000,
      recovery: [L('Check the output above. The build needs internet access to get the base images and the Radicle programs.', '睇上面嘅輸出。建置需要上網下載基礎映像同 Radicle 程式。')],
    });
    return { image: await imageId(host, name), tag: name, version: L(`source ${source.commit.slice(0, 12)}`, `原始碼 ${source.commit.slice(0, 12)}`) };
  }
  const reference = `${REPO}:${tag || 'latest'}`;
  await host.docker(['pull', reference], {
    timeout: 30 * 60_000,
    recovery: [
      { text: L('Build from the included source instead', '改用附帶原始碼建置'), values: { imageSource: 'build' } },
      L('Or check the tag and the internet connection, then try again.', '又或者檢查標籤同網絡，再試一次。'),
    ],
  });
  const inspected = await host.docker(['image', 'inspect', '--format', '{{json .RepoDigests}}', reference], { quiet: true });
  const digest = (JSON.parse(inspected.stdout.trim() || '[]') ?? []).find((d) => d.startsWith(`${REPO}@sha256:`));
  if (!digest) throw new StepError(L('The downloaded image has no digest, so it cannot be pinned.', '下載嘅映像冇摘要值，無法鎖定版本。'));
  return { image: digest, tag: tag || 'latest', version: digest.slice(digest.indexOf(':') + 1, digest.indexOf(':') + 13) };
}

function runArgs(record) {
  const bind = record.reach === 'local' ? '127.0.0.1:' : '';
  return ['run', '-d', '--name', record.name, '--restart', 'unless-stopped',
    '--label', `${LABEL}=${record.id}`,
    '-p', `${bind}${record.ports.web}:8080`, '-p', `${bind}${record.ports.peer}:8776`,
    '-e', `RAD_ALIAS=${record.name}`,
    '-v', `${record.volume}:/radicle`,
    record.image];
}

const inspect = async (host, kind, format, name, opts) => {
  const result = await host.docker([...kind, 'inspect', '--format', format, name], { allowFail: true, quiet: true, ...opts });
  return result.code === 0 ? result.stdout.trim() : null;
};

// Returns the container state, null when it is gone, and refuses anything this app did not make.
export async function ownedState(host, record, opts) {
  const found = await inspect(host, ['container'], `{{index .Config.Labels "${LABEL}"}} {{.State.Status}} {{.RestartCount}}`, record.name, opts);
  if (found === null) return null;
  const [owner, status, restarts] = found.split(' ');
  if (owner !== record.id) throw new StepError(L(`The container ${record.name} was not created by this app for this instance, so it was left alone.`, `容器 ${record.name} 唔係呢個程式為呢個實例建立，所以冇郁佢。`), { recovery: [L('Rename or remove that container yourself, then try again.', '自行將嗰個容器改名或移除，再試一次。')] });
  return { status, restarts: Number(restarts) || 0 };
}

async function logTail(host, name, count = 40) {
  const result = await host.docker(['logs', '--tail', String(count), name], { allowFail: true, quiet: true, signal: null });
  return lines(`${result.stdout}\n${result.stderr}`);
}

// Waits for the node to answer from inside the container, which works on any host.
export async function waitInside(ctx, host, record, { signal = ctx.signal, attempts = host.attempts ?? 90, interval = host.interval ?? 2000 } = {}) {
  let why = L('The node did not answer within 3 minutes.', '節點喺 3 分鐘內冇回應。');
  for (let n = 0; n < attempts; n++) {
    throwIfCancelled(signal);
    const state = await ownedState(host, record, { signal });
    if (!state || state.status === 'exited' || state.status === 'dead' || state.restarts >= 3) {
      why = L('The container stopped instead of starting.', '容器啟動唔到就停咗。');
      break;
    }
    const probe = await host.docker(['exec', record.name, 'node', '-e', PROBE], { allowFail: true, quiet: true, timeout: 15_000, signal });
    if (probe.code === 0) return;
    await sleep(interval, signal);
  }
  throw new StepError(why, {
    command: `docker exec ${record.name} (GET ${HEALTH_PATH})`,
    tail: await logTail(host, record.name),
    recovery: [L('Open Instances to read the logs, restart it, or remove it.', '去「實例」睇記錄、重新啟動或者移除。')],
  });
}

// Finds an address that answers from this computer. Never claims more than was checked.
export async function findAddress(ctx, host, record) {
  const notes = [];
  const candidates = record.reach === 'local' ? host.localAddresses() : await host.addresses();
  for (const address of candidates) {
    const url = `http://${address.includes(':') ? `[${address}]` : address}:${record.ports.web}`;
    const found = await ctx.health.check(url);
    ctx.log(`GET ${found.url} -> ${found.detail}`);
    if (!found.ok) continue;
    if (record.reach === 'local') notes.push(L('Only the computer that runs it can open this, as you chose.', '按你嘅選擇，只有執行嗰部電腦開到。'));
    else if (address === '127.0.0.1') notes.push(L('Only this computer could reach it. A firewall or the network adapter may be blocking other devices.', '只有呢部電腦連得到。可能係防火牆或者網絡卡擋住其他裝置。'));
    else notes.push(L('Checked from this computer. A firewall can still block other devices.', '由呢部電腦檢查過。防火牆仍然可能擋住其他裝置。'));
    return { url, notes };
  }
  return { url: undefined, notes };
}

function withoutPasswords(values) {
  const { accountPassword, accountPasswordAgain, ...rest } = values;
  return rest;
}

export async function deployDocker(ctx, host, plan, values) {
  const { name, web, peer } = plan.data;
  ctx.step('engine', 'running');
  await checkEngine(host);
  const used = await dockerNames(host);
  if (used.containers.has(name) || used.volumes.has(`${name}-data`)) throw new StepError(L(`The name ${name} was taken since the plan was made.`, `名稱 ${name} 喺計劃之後已被佔用。`), { recovery: [L('Review the plan again.', '重新檢視計劃。')] });
  ctx.step('engine', 'done');

  ctx.step('image', 'running');
  const got = await obtainImage(ctx, host, values);
  ctx.step('image', 'done', got.image);

  const record = {
    id: ctx.newId(), target: plan.data.targetId, name, hostKey: host.key, volume: `${name}-data`,
    image: got.image, tag: got.tag, imageSource: values.imageSource, version: got.version,
    ports: { web, peer }, reach: values.reach, status: 'incomplete',
    values: withoutPasswords({ ...values, name: '', webPort: '', peerPort: '' }),
    account: values.premakeAccount ? values.accountName : undefined,
    ...host.recordFields,
  };
  ctx.step('create', 'running');
  // Recorded before anything is created, so whatever a failure leaves can be removed here.
  ctx.registry.add(record);
  try {
    await host.docker(['volume', 'create', '--label', `${LABEL}=${record.id}`, record.volume]);
    ctx.left('volume', L(`Data volume ${record.volume} (remove it from Instances)`, `資料磁碟區 ${record.volume}（可喺「實例」移除）`));
    if (values.premakeAccount) {
      ctx.step('create', 'done');
      ctx.step('account', 'running');
      await seedOwner(host, record, values);
      ctx.step('account', 'done', values.accountName);
      ctx.step('create', 'running');
    }
    await host.docker(runArgs(record));
    ctx.left('container', L(`Container ${name} (remove it from Instances)`, `容器 ${name}（可喺「實例」移除）`));
  } catch (error) {
    const made = await host.docker(['volume', 'ls', '--format', '{{.Name}}'], { allowFail: true, quiet: true, signal: null });
    const present = await inspect(host, ['container'], '{{.Id}}', name, { signal: null });
    if (made.code === 0 && !lines(made.stdout).includes(record.volume) && present === null) ctx.registry.remove(record.id);
    throw error;
  }
  ctx.step('create', 'done');

  ctx.step('health', 'running');
  await waitInside(ctx, host, record);
  ctx.step('health', 'done');

  ctx.step('address', 'running');
  const found = await findAddress(ctx, host, record);
  const tunnel = host.tunnel?.(record);
  if (!found.url && !tunnel) throw new StepError(L('The node runs, but no address answered from this computer.', '節點有執行，但由呢部電腦冇一個位址有回應。'), { command: `GET ${HEALTH_PATH} on port ${web}`, recovery: [L('Check the firewall, then use Instances to restart it.', '檢查防火牆，然後喺「實例」重新啟動。')] });
  ctx.step('address', 'done', found.url ?? L('Reachable through ssh only', '只可以經 ssh 連線'));
  const notes = [...found.notes];
  if (!found.url) notes.push(L('No address answered from this computer. It was checked on that machine only. Run the ssh command, then open the local address.', '由呢部電腦冇位址回應，只喺嗰部機上面檢查過。請執行 ssh 指令，再開啟本機位址。'));
  notes.push(values.premakeAccount ? L(`Sign in as ${values.accountName} with the password you chose.`, `用 ${values.accountName} 同你揀嘅密碼登入。`) : OWNER_NOTE);
  ctx.left('volume', null);
  ctx.left('container', null);
  const stored = { ...record, status: 'ready', url: found.url, tunnel };
  ctx.registry.add(stored);
  return { url: found.url, ssh: tunnel, notes, record: stored };
}

async function update(ctx, host, record) {
  await checkEngine(host);
  const state = await ownedState(host, record);
  if (!state) throw new StepError(L('The container is gone. Start the instance first.', '容器唔見咗，請先啟動實例。'));
  ctx.step('image', 'running');
  const got = await obtainImage(ctx, host, { imageSource: record.imageSource, tag: record.tag });
  if (got.image === record.image) {
    ctx.step('image', 'done');
    return { detail: L('Already up to date.', '已經係最新版本。') };
  }
  ctx.step('image', 'done', got.image);
  const previous = `${record.name}-previous`;
  const next = { ...record, image: got.image, version: got.version };
  ctx.step('create', 'running', L('Replace the container', '更換容器'));
  await host.docker(['stop', record.name]);
  await host.docker(['rename', record.name, previous]);
  try {
    await host.docker(runArgs(next));
    ctx.step('create', 'done');
    ctx.step('health', 'running');
    await waitInside(ctx, host, next);
    ctx.step('health', 'done');
  } catch (error) {
    // Back to the version that worked. These calls run even when the user cancelled.
    ctx.step('rollback', 'running', L('Return to the previous version', '回復舊版本'));
    await host.docker(['rm', '-f', record.name], { allowFail: true, signal: null });
    await host.docker(['rename', previous, record.name], { signal: null });
    await host.docker(['start', record.name], { signal: null });
    await waitInside(ctx, host, record, { signal: null });
    ctx.step('rollback', 'done');
    if (error instanceof CancelledError) {
      ctx.left('rollback', L('The previous version was restored and is running.', '舊版本已回復並執行中。'));
      throw error;
    }
    throw new StepError(L('The new version did not become healthy. The previous version was restored and answers again.', '新版本未能正常運作。舊版本已回復，並再次有回應。'), { command: error.command, code: error.code, tail: error.tail, recovery: [L('Keep using this version, or try the update again later.', '繼續用現有版本，或者遲啲再更新。')] });
  }
  await host.docker(['rm', previous], { allowFail: true });
  return { record: next, detail: L('Updated and checked.', '已更新並通過檢查。') };
}

// The actions of a docker instance. `connect` builds the host from the stored record.
export function dockerActions(connect) {
  const present = async (ctx, record) => {
    const host = await connect(ctx, record);
    const state = await ownedState(host, record);
    if (!state) throw new StepError(L(`The container ${record.name} is gone.`, `容器 ${record.name} 唔見咗。`), { recovery: [L('Use Start to create it again with the same data, or remove the instance.', '撳「啟動」用同一批資料重新建立，或者移除實例。')] });
    return host;
  };
  return {
    async start(ctx, record) {
      const host = await connect(ctx, record);
      ctx.step('create', 'running', L('Start the container', '啟動容器'));
      const state = await ownedState(host, record);
      if (state) await host.docker(['start', record.name]);
      else await host.docker(runArgs(record));
      ctx.step('create', 'done');
      ctx.step('health', 'running', L('Wait until the node answers', '等節點回應'));
      await waitInside(ctx, host, record);
      ctx.step('health', 'done');
      return { record: { ...record, status: 'ready' }, detail: L('Running and answering.', '執行中，有回應。') };
    },
    async stop(ctx, record) {
      const host = await present(ctx, record);
      await host.docker(['stop', record.name]);
      return { detail: L('Stopped.', '已停止。') };
    },
    async restart(ctx, record) {
      const host = await present(ctx, record);
      await host.docker(['restart', record.name]);
      ctx.step('health', 'running', L('Wait until the node answers', '等節點回應'));
      await waitInside(ctx, host, record);
      ctx.step('health', 'done');
      return { detail: L('Restarted and answering.', '已重新啟動，有回應。') };
    },
    async logs(ctx, record, { tail = 200 } = {}) {
      const host = await present(ctx, record);
      return { text: (await logTail(host, record.name, tail)).join('\n') };
    },
    async update(ctx, record) {
      return update(ctx, await connect(ctx, record), record);
    },
    async duplicate(ctx, record) {
      return { values: record.values };
    },
    async remove(ctx, record, { deleteData = false } = {}) {
      const host = await connect(ctx, record);
      if (await ownedState(host, record)) await host.docker(['rm', '-f', record.name]);
      if (!deleteData) return { forget: false, record: { ...record, status: 'data-kept' }, detail: L(`Container removed. The data in ${record.volume} was kept.`, `容器已移除。${record.volume} 入面嘅資料仍然保留。`) };
      const owner = await inspect(host, ['volume'], `{{index .Labels "${LABEL}"}}`, record.volume);
      if (owner !== null) {
        if (owner !== record.id) throw new StepError(L(`The volume ${record.volume} was not created for this instance, so it was left alone.`, `磁碟區 ${record.volume} 唔係為呢個實例建立，所以冇刪除。`));
        await host.docker(['volume', 'rm', record.volume]);
      }
      return { detail: L('Container and data removed.', '容器同資料已移除。') };
    },
    async health(ctx, record) {
      const host = await connect(ctx, record);
      const state = await ownedState(host, record);
      if (!state) return { ok: false, detail: record.status === 'data-kept' ? L('Removed, data kept', '已移除，資料保留') : L('The container is gone', '容器唔見咗') };
      if (state.status !== 'running') return { ok: false, state: state.status === 'exited' ? 'stopped' : undefined, detail: L(`Container ${state.status}`, `容器狀態：${state.status}`) };
      if (record.url) {
        const found = await ctx.health.check(record.url);
        return { ok: found.ok, url: record.url, detail: found.detail };
      }
      const probe = await host.docker(['exec', record.name, 'node', '-e', PROBE], { allowFail: true, quiet: true });
      return { ok: probe.code === 0, detail: probe.code === 0 ? L('Answers on that machine', '喺嗰部機上有回應') : L('No answer', '冇回應') };
    },
  };
}

export function dockerRemoval(ctx, record) {
  return {
    removes: record.status === 'data-kept' ? [] : [{ kind: L('Container', '容器'), name: record.name }],
    data: [{ kind: L('Data volume', '資料磁碟區'), name: record.volume }],
  };
}

export const isPublicList = (addresses) => addresses.some((a) => !isPrivateAddress(a));
