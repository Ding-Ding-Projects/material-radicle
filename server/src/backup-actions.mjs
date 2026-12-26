// The backup and restore actions the app asks the host for.
import { applyPendingRestore, backupStatus, finishBackupUpload, inspectBackup, listBackups, makeBackup, PARTS, plan, restoreBackup } from './backup.mjs';
import { run } from './git.mjs';

const ok = (value) => ({ ok: true, output: JSON.stringify(value) });
const no = (error) => ({ ok: false, output: '', error });
const RAD = process.env.RAD_BIN ?? 'rad';
const parts = (list) => (Array.isArray(list) ? list.filter((p) => PARTS.includes(p)) : PARTS);

export async function runBackup(op, { busy = () => false } = {}) {
  try {
    switch (op.op) {
      case 'backup-plan': { const p = await plan(parts(op.parts)); return ok({ parts: p.parts, files: p.files.length, bytes: p.bytes }); }
      case 'backup-list': return ok(await listBackups());
      case 'backup-make':
        if (typeof op.password !== 'string') return no('Type a password for the backup.');
        return makeBackup({ password: op.password, parts: parts(op.parts) });
      case 'backup-status': return ok(backupStatus(op.name));
      case 'backup-inspect': return typeof op.password === 'string' ? inspectBackup(op.name, op.password) : no('Type the backup\'s password.');
      case 'backup-upload-finish': return finishBackupUpload(op.name);
      case 'backup-restore': {
        if (typeof op.password !== 'string') return no('Type the backup\'s password.');
        if (busy()) return no('Something is still running on this host. Wait until it has finished, then restore.');
        const staged = await restoreBackup({ name: op.name, password: op.password, replaceKey: op.replaceKey === true });
        if (!staged.ok) return staged;
        // Under the host's start script (Docker, the appliance) the swap happens at the next start,
        // before the node runs; the host restarts by itself a moment after this answer.
        if (process.env.MR_ENTRYPOINT === '1') {
          setTimeout(() => process.exit(0), 1500).unref();
          return ok({ ...JSON.parse(staged.output), restarting: true });
        }
        await run(RAD, ['node', 'stop'], undefined, undefined, 60_000);
        const applied = await applyPendingRestore();
        await run(RAD, ['node', 'start'], undefined, undefined, 60_000);
        return ok({ ...JSON.parse(staged.output), applied });
      }
    }
  } catch (e) { return no(e.message); }
  return no('That action is not allowed.');
}
