// What the app knows about updates. The desktop app downloads and installs; a browser only looks.
import pkg from '../../../desktop/package.json';
import { settings } from '../settings';
import { history } from '../history';
import { Build, Published, fetchBuild, fetchReleases, compareVersions } from './releases';
import { redraw } from './redraw';

export interface DesktopUpdates {
  status(): Promise<{ version: string; canInstall: boolean; why?: string }>;
  download(tag: string): Promise<{ ok: boolean; error?: string }>;
  cancel(): Promise<void>;
  restart(): Promise<{ ok: boolean; error?: string }>;
}
export const desktopUpdates = (): DesktopUpdates | undefined => (globalThis as any).materialRadicle?.updates;

export interface UpdateState {
  phase: 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'offline' | 'failed';
  version: string; canInstall: boolean; why?: string; latest?: Published; all: Published[]; build?: Build; error?: string; checked?: number; dismissed?: string;
}
export const updates: UpdateState = { phase: 'idle', version: pkg.version, canInstall: false, all: [] };
const set = (patch: Partial<UpdateState>) => { Object.assign(updates, patch); redraw(); };

export async function checkForUpdates(): Promise<void> {
  if (updates.phase === 'checking' || updates.phase === 'downloading' || updates.phase === 'ready') return;
  set({ phase: 'checking', error: undefined });
  const d = desktopUpdates();
  try {
    if (d) { const s = await d.status(); set({ version: s.version, canInstall: s.canInstall, why: s.why }); }
    const all = await fetchReleases();
    const latest = all.find((r) => compareVersions(r.version, updates.version) > 0);
    set({ all, latest, checked: Date.now(), phase: latest ? 'available' : 'current' });
    // Downloading only stages the files; nothing is installed until Restart to install.
    if (latest && updates.canInstall && settings.get().autoUpdate) await downloadUpdate();
  } catch (e) {
    set({ phase: e instanceof TypeError || navigator.onLine === false ? 'offline' : 'failed', error: e instanceof Error ? e.message : String(e), checked: Date.now() });
  }
  set({ build: await fetchBuild(updates.version) });
}

export async function downloadUpdate(): Promise<void> {
  const d = desktopUpdates();
  if (!d || !updates.latest) return;
  set({ phase: 'downloading', error: undefined });
  const r = await d.download(updates.latest.tag);
  if (r.ok) history.add('update', `Downloaded ${updates.latest.version}`);
  set(r.ok ? { phase: 'ready' } : { phase: 'failed', error: r.error });
}

export async function restartToInstall(): Promise<void> {
  const r = await desktopUpdates()?.restart();
  if (r && !r.ok) set({ phase: 'failed', error: r.error });
}

let started = false;
export function startUpdates(): void {
  if (started) return;
  started = true;
  // A browser page cannot replace itself, so only the desktop app checks on its own.
  if (!desktopUpdates()) return;
  if (settings.get().autoUpdate) setTimeout(() => void checkForUpdates(), 5000);
  setInterval(() => { if (settings.get().autoUpdate) void checkForUpdates(); }, 4 * 3_600_000);
}
