// What the host says about storage disks and uploads, and the upload engine that sends a file in
// pieces and continues where the host's copy ends. The page, Settings and the palette read this.
import { askBridge, runBridge, capabilities } from '../../bridge';
import { apiBase, isDemo } from '../../api';
import { csrfToken, hostStatus } from '../../auth';
import { redraw } from '../../load';
import './demo';

export interface Disk {
  name: string; size: number; used: number; files: number; letter: string; visibility: 'private' | 'public'; allow: string[]; auto: boolean; readOnly: boolean;
  idleMinutes: number; partSize: number; created: number; updated: number; dirty: boolean; master: string | null; radicleName: string; locked: boolean;
  sync: { step: string; index?: number; of?: number; since: number } | null; lockAfterSync: boolean; mounted: boolean;
  parts: { index: number; rid: string; size: number }[]; paused: string | null; lastSync: number | null; error: string | null;
}
export interface StoredFile { path: string; size: number; modified: number }
export interface Upload {
  id: string; name: string; size: number; kind: 'split' | 'disk'; target: { name?: string; visibility?: string; disk?: string; path?: string };
  state: 'receiving' | 'received' | 'cutting' | 'sending' | 'done'; received: number; progress: { step: string; index?: number; of?: number } | null;
  master: string | null; parts: { index: number; rid: string; size: number }[]; error: string | null; resumed: number; created: number; updated: number;
}
export interface Limits { fetchLimit: number; partSize: number; maxUpload: number; maxPiece: number; free: number | null }

let disks: Disk[] | null = null;
let uploads: Upload[] = [];
let limits: Limits | null = null;
let error = '';
let asking = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const files = new Map<string, StoredFile[]>();
/** Uploads this page is sending right now: id -> bytes the host has. */
export const sending = new Map<string, { name: string; sent: number; size: number; note: string }>();

export const storageDisks = () => disks;
export const storageUploads = () => uploads;
export const storageLimits = () => limits;
export const storageError = () => error;
export const diskFiles = (name: string) => files.get(name) ?? null;
const parse = <T>(r: { ok: boolean; output: string }): T | null => { try { return r.ok ? JSON.parse(r.output) as T : null; } catch { return null; } };

const working = () => (disks ?? []).some((d) => d.sync) || uploads.some((u) => u.state !== 'done' && u.state !== 'receiving') || sending.size > 0;

/** Asks the host again; while something runs it keeps asking every 2 seconds. */
export async function refreshStorage(): Promise<void> {
  if (asking) return;
  asking = true;
  try {
    const [d, u, l] = await Promise.all([askBridge({ op: 'storage-list' }), askBridge({ op: 'upload-list' }), limits ? Promise.resolve(null) : askBridge({ op: 'upload-limits' })]);
    if (d.ok) { disks = parse<Disk[]>(d) ?? []; error = ''; } else error = d.error ?? '';
    if (u.ok) uploads = parse<Upload[]>(u) ?? [];
    if (l?.ok) limits = parse<Limits>(l);
  } catch (e) { error = e instanceof Error ? e.message : String(e); }
  finally { asking = false; }
  clearTimeout(timer);
  if (working() && typeof document !== 'undefined' && !document.hidden) timer = setTimeout(() => { void refreshStorage(); }, 2000);
  redraw();
}

export async function loadFiles(name: string): Promise<string> {
  const r = await askBridge({ op: 'storage-files', name });
  if (!r.ok) { files.delete(name); return r.error ?? ''; }
  files.set(name, parse<StoredFile[]>(r) ?? []);
  redraw();
  return '';
}

/** Runs a storage action. The password, if any, is only in `op` for this one call. */
export async function storageAction<T = unknown>(op: { op: `storage-${string}`; [k: string]: unknown }): Promise<{ value: T | null; error: string }> {
  const r = await runBridge(op);
  const value = parse<T>(r);
  if (op.op === 'storage-lock') files.delete(String(op.name));
  void refreshStorage();
  return { value, error: r.ok ? '' : r.error || 'The host did not answer.' };
}

const PIECE = 8 * 1024 * 1024;
const desktop = () => (globalThis as any).materialRadicle?.bridge as undefined | { run(op: unknown): Promise<{ ok: boolean; output: string; error?: string }> };

/** Why uploads cannot go from here, or ''. */
export function uploadBlocked(): string {
  if (desktop() && capabilities().hostUrl) return 'With another host selected, send big files from that host’s web page; the desktop app sends them only to this computer.';
  return '';
}

async function sendPiece(id: string, offset: number, blob: Blob): Promise<{ ok: boolean; received?: number; error?: string }> {
  const d = desktop();
  if (d) {
    const r = await d.run({ op: 'upload-piece', id, offset, data: new Uint8Array(await blob.arrayBuffer()) });
    const v = parse<{ received: number }>({ ok: true, output: r.output });
    return { ok: r.ok, received: v?.received, error: r.error };
  }
  if (!csrfToken()) await hostStatus().catch(() => null);
  const res = await fetch(`${apiBase()}/bridge/upload/${id}?offset=${offset}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-csrf-token': csrfToken() }, body: blob });
  const v = await res.json().catch(() => ({})) as { received?: number; error?: string };
  return { ok: res.ok, received: v.received, error: v.error };
}

/**
 * Sends a file to the host, piece by piece. Starting the same file again (same name, size and
 * date, same target) continues the unfinished upload. A dropped piece is asked about and sent
 * again from where the host's copy ends.
 */
export async function sendFile(file: File, target: Record<string, unknown>, onProgress: () => void = redraw): Promise<string> {
  if (isDemo()) return 'This is demo data, so nothing was sent. Connect your own host to upload for real.';
  const blocked = uploadBlocked();
  if (blocked) return blocked;
  const start = await askBridge({ op: 'upload-start', name: file.name, size: file.size, lastModified: file.lastModified, target });
  const u = parse<Upload>(start);
  if (!u) return start.error || 'The host did not take the upload.';
  let at = u.received;
  const entry = { name: file.name, sent: at, size: file.size, note: '' };
  sending.set(u.id, entry);
  let tries = 0;
  try {
    while (at < file.size) {
      const r = await sendPiece(u.id, at, file.slice(at, Math.min(file.size, at + PIECE))).catch((e) => ({ ok: false, received: undefined, error: String(e) }));
      if (r.ok && typeof r.received === 'number') { at = r.received; tries = 0; entry.note = ''; }
      else {
        // Ask where the host is, wait a little longer each time, and go on from there.
        tries++;
        if (tries > 8) return r.error || 'The upload stopped. Pick the same file again to continue it.';
        entry.note = r.error ?? '';
        await new Promise((ok) => setTimeout(ok, Math.min(30_000, 500 * 2 ** tries)));
        const s = parse<Upload>(await askBridge({ op: 'upload-status', id: u.id }));
        if (typeof s?.received === 'number') at = s.received;
      }
      entry.sent = at;
      onProgress();
    }
    return '';
  } finally {
    sending.delete(u.id);
    void refreshStorage();
  }
}

export const bytes = (n: number | null | undefined): string => {
  if (n === null || n === undefined || !Number.isFinite(n)) return '?';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = n, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
};
