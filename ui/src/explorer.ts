// "Open in File Explorer" for a working copy (desktop app only). On another host the working copy
// is first copied to Documents\Material Radicle on this computer, then opened.
import { toast, sound } from './ui';
import { bi } from './views/github/l';

interface Folders { openCopy(name: string): Promise<{ ok: boolean; error?: string; path?: string; copied?: boolean }>; onProgress(fn: (line: string) => void): () => void }
const folders = () => (globalThis as any).materialRadicle?.folders as Folders | undefined;
export const canOpenFolders = (): boolean => Boolean(folders());

export async function openInExplorer(name: string): Promise<void> {
  const f = folders();
  if (!f) { toast(bi('Opening folders needs the desktop app.', '開資料夾要用桌面程式。'), { tone: 'error' }); return; }
  const stop = f.onProgress((line) => toast(line, { timeout: 4000 }));
  try {
    const r = await f.openCopy(name);
    if (r.ok) { if (r.copied) toast(bi(`Copied to this computer: ${r.path}`, `抄咗落呢部電腦：${r.path}`)); sound('success'); }
    else { toast(r.error ?? bi('The folder could not be opened.', '開唔到個資料夾。'), { tone: 'error', timeout: 9000 }); sound('error'); }
  } finally { stop(); }
}
