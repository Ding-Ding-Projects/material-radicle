// The requests the Machine tools page can make. They always act on this computer, never on a host.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { release, version } from 'node:os';
import { run as runProgram } from './run.mjs';
import { attached, createVhd, inspect, listFolder, setAttached } from './disks.mjs';
import { compact, convert, createFixed, resize } from './disk-change.mjs';
import { pack, preview } from './pack.mjs';
import { build as buildSetup, preview as previewSetup } from './installer.mjs';
import { createMachine } from './new-vm.mjs';
import { createVms, findVmrun, machineFiles } from './vms.mjs';

export function createMachines({ confirm = async () => true, run = runProgram, platform = process.platform, env = process.env, appData, documents, vmrun = () => findVmrun(env), fetcher = globalThis.fetch, files = () => machineFiles({ appData, documents }) }) {
  const vms = createVms({ run, vmrun, files });

  async function check() {
    if (platform !== 'win32') return { supported: false };
    const box = join(env.ProgramFiles || 'C:\\Program Files', 'Oracle', 'VirtualBox', 'VBoxManage.exe');
    const docker = await run('docker', ['info', '--format', '{{.ServerVersion}}'], { timeoutMs: 15_000 });
    const client = docker.ok ? docker : await run('docker', ['--version'], { timeoutMs: 15_000 });
    return {
      supported: true,
      windows: `${version()} (${release()})`,
      vmware: !!vmrun(),
      virtualbox: existsSync(box),
      docker: docker.ok && docker.output.trim() ? 'running' : client.ok ? 'stopped' : 'missing',
    };
  }

  const actions = {
    check,
    'disk-inspect': ({ path }) => inspect(path),
    'disk-list': ({ folder }) => listFolder(folder),
    'disk-create': ({ folder, name, gigabytes, fixed }) => (fixed ? createFixed(run, folder, name, gigabytes) : createVhd(folder, name, gigabytes)),
    'disk-resize': ({ path, name, gigabytes }) => resize(run, path, name, gigabytes),
    'disk-convert': ({ path, name, format, fixed }) => convert(run, path, name, format, !!fixed),
    'disk-compact': ({ path, name }) => compact(run, path, name),
    'disk-state': async ({ path }) => ({ attached: await attached(run, path) }),
    'disk-attach': ({ path }) => setAttached(run, path, true),
    'disk-detach': ({ path }) => setAttached(run, path, false),
    'pack-preview': ({ folder, kind }) => preview(folder, kind),
    'pack-make': ({ folder, kind }) => pack(run, env, folder, kind),
    'setup-preview': ({ folder }) => previewSetup(folder),
    'setup-build': (request) => buildSetup(run, env, request),
    'vm-list': () => vms.list(),
    'vm-create': (request) => createMachine({ run, vmrun, documents, fetcher }, request),
    'vm-open': ({ path }) => vms.open(path),
    'vm-start': ({ path }) => vms.start(path),
    'vm-stop': ({ path }) => vms.stop(path),
    'vm-snapshots': ({ path }) => vms.snapshots(path),
    'vm-snapshot': ({ path, name }) => vms.snapshot(path, name),
    'vm-restore': ({ path, name }) => vms.restore(path, name),
    'vm-delete-snapshot': ({ path, name }) => vms.deleteSnapshot(path, name),
  };

  // Asked by the app itself, outside the page, so nothing running in the page can skip the question.
  const name = (p) => String(p ?? '').split(/[\\/]/).pop();
  const ASK = {
    'disk-create': (r) => r.fixed && [`Make a fixed ${r.gigabytes} GB disk?`, `整一個固定 ${r.gigabytes} GB 嘅磁碟？`, `${r.folder}\n\nThe whole ${r.gigabytes} GB is taken at once. Windows asks for permission next.`, `${r.gigabytes} GB 會一次過佔晒。跟住 Windows 會問你批唔批。`],
    'disk-resize': (r) => [`Make a bigger copy of ${name(r.path)}?`, `整一個大啲嘅 ${name(r.path)} 副本？`, `${r.path}\nNew size: ${r.gigabytes} GB. The original stays as it is. Windows asks for permission next.`, `新容量：${r.gigabytes} GB。原本個檔唔會改。跟住 Windows 會問你批唔批。`],
    'disk-convert': (r) => [`Make a ${String(r.format).toUpperCase()} copy of ${name(r.path)}?`, `整一個 ${String(r.format).toUpperCase()} 嘅 ${name(r.path)} 副本？`, `${r.path}\nThe original stays as it is. Windows asks for permission next.`, `原本個檔唔會改。跟住 Windows 會問你批唔批。`],
    'disk-compact': (r) => [`Make a smaller copy of ${name(r.path)}?`, `整一個細啲嘅 ${name(r.path)} 副本？`, `${r.path}\nThe original stays as it is. Windows asks for permission next.`, `原本個檔唔會改。跟住 Windows 會問你批唔批。`],
    'disk-attach': (r) => [`Attach ${name(r.path)} to Windows?`, `將 ${name(r.path)} 掛上 Windows？`, `${r.path}\nIt shows up as a drive. Windows asks for permission next.`, `佢會變成一個磁碟機。跟住 Windows 會問你批唔批。`],
    'disk-detach': (r) => [`Detach ${name(r.path)}?`, `卸載 ${name(r.path)}？`, `${r.path}\nClose any files open on it first. Windows asks for permission next.`, `先關晒入面開住嘅檔。跟住 Windows 會問你批唔批。`],
    'vm-create': (r) => [`Make the test machine ${r.name ?? ''}?`, `整測試機 ${r.name ?? ''}？`, 'It downloads Windows from Microsoft, several GB, and makes a new disk.', '會由 Microsoft 下載 Windows，幾 GB，再整一個新磁碟。'],
    'vm-stop': (r) => [`Stop ${name(r.path)}?`, `停 ${name(r.path)}？`, 'Unsaved work inside the machine may be lost.', '機入面未儲存嘅嘢可能會冇咗。'],
    'vm-restore': (r) => [`Go ${name(r.path)} back to "${r.name}"?`, `將 ${name(r.path)} 還原去「${r.name}」？`, `${r.path}\n\nEverything changed inside the machine since the snapshot "${r.name}" is lost, and a running machine stops. Take a snapshot first to keep it. This PC and other machines do not change.`, `部機入面由快照「${r.name}」之後改過嘅嘢全部會冇，行緊嘅話會停。想留就先影多張快照。呢部電腦同其他虛擬機唔受影響。`],
    'vm-delete-snapshot': (r) => [`Delete "${r.name}" from ${name(r.path)}?`, `由 ${name(r.path)} 刪走「${r.name}」？`, `${r.path}\n\nThe snapshot is removed for good, and the machine can no longer go back to it. The machine itself stays as it is now.`, '個快照會永久移除，之後返唔到去嗰刻。部機而家嘅狀態唔變。'],
  };

  return async function machines(request) {
    const op = request?.op;
    if (!Object.hasOwn(actions, op)) return { ok: false, error: 'Unknown request.', errorZh: '唔識呢個要求。' };
    if (op !== 'check' && platform !== 'win32') return { ok: false, error: 'These tools work on Windows only.', errorZh: '呢啲工具淨係 Windows 用得。' };
    const question = ASK[op]?.(request);
    if (question && !(await confirm(question))) return { ok: false, cancelled: true, error: 'Cancelled. Nothing was changed.', errorZh: '取消咗，乜都冇改。' };
    try { return { ok: true, value: await actions[op](request) }; }
    catch (e) {
      const [error, errorZh] = e?.code === 'EEXIST' ? ['A file with that name is already there.', '嗰度已經有個同名檔案。']
        : e?.code === 'ENOENT' ? ['That file or folder was not found.', '搵唔到嗰個檔案或者資料夾。']
        : e?.code === 'EACCES' || e?.code === 'EPERM' ? ['Windows does not let this account read or write there.', 'Windows 唔俾呢個帳戶喺嗰度讀寫。']
        : [e?.message || String(e), e?.zh];
      return { ok: false, error, errorZh };
    }
  };
}
