import '../../select-box';
// Shared pieces of the repository pages: running host actions, links, and paged lists.
import { cantonese, zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { runBridge, WHY_NO_BRIDGE, canAct, BridgeOp } from '../../bridge';
import { toast, sound, record } from '../../ui';
import { load, refresh } from '../../load';
import { btn, progress } from '../../c';
import { html, say } from '../../words';

export function ridPath(rid: string, ...parts: string[]): string {
  return `#/repo/${encodeURIComponent(rid)}/${parts.map(encodeURIComponent).join('/')}`;
}

/** A link to a file or folder. Each path segment is encoded on its own. */
export function filePath(rid: string, kind: 'tree' | 'blob', path: string): string {
  return ridPath(rid, kind, ...path.split('/').filter(Boolean));
}

/** Runs an action, says what happened, and reloads. Resolves to whether it worked. */
export async function act(op: BridgeOp | Record<string, unknown>, done: string): Promise<boolean> {
  const r = await runBridge(op as BridgeOp);
  if (r.ok) { toast(done); sound('success'); record('action', String((op as { op: string }).op)); refresh(); return true; }
  toast(`That did not work: ${r.error ?? r.output}`, { tone: 'error', timeout: 9000 });
  sound('error');
  return false;
}

/** A button that runs a host action, greyed out with the reason when no host can act. */
export function actionBtn(label: string, onClick: () => void, o: { kind?: 'filled' | 'tonal' | 'outlined' | 'text'; icon?: string; important?: boolean } = {}): TemplateResult {
  return btn(label, onClick, { ...o, disabled: !canAct(), why: WHY_NO_BRIDGE });
}

interface Pages<T> { items: T[]; next: number; done: boolean; busy: boolean; error: string }

/**
 * A list loaded one page at a time, with a "Load more" button. `filtered` draws the items; the
 * loaded pages are cached with the other page data, so a refresh starts again from the first.
 */
export function paged<T>(key: string, fetchPage: (page: number) => Promise<T[]>, perPage: number, idOf: (t: T) => string,
  update: () => void, view: (items: T[], done: boolean) => TemplateResult): TemplateResult {
  const more = async (s: Pages<T>) => {
    const items = await fetchPage(s.next);
    const seen = new Set(s.items.map(idOf));
    const fresh = items.filter((i) => !seen.has(idOf(i)));
    s.items = [...s.items, ...fresh];
    s.next++;
    s.done = items.length < perPage || !fresh.length;
  };
  return load(`pages:${key}`, async () => {
    const s: Pages<T> = { items: [], next: 0, done: false, busy: false, error: '' };
    await more(s);
    return s;
  }, (s) => html`${view(s.items, s.done)}
    ${s.error ? html`<p role="alert">Could not load more: ${s.error}</p>` : nothing}
    ${s.done ? nothing : html`<div class="row load-more">${s.busy ? progress() : btn('Load more', async () => {
      s.busy = true; s.error = ''; update();
      try { await more(s); } catch (e) { s.error = e instanceof Error ? e.message : String(e); }
      s.busy = false; update();
    }, { kind: 'outlined', icon: 'expand_more' })}</div>`}`);
}

let me: Promise<string> | null = null;
/** This node's DID, or an empty string when there is no host to ask. */
export function selfDid(): Promise<string> {
  if (!canAct()) return Promise.resolve('');
  me ??= runBridge({ op: 'self' }).then((r) => (r.ok ? r.output.match(/did:key:z6Mk\w+/)?.[0] ?? '' : ''));
  return me;
}

export function filterSelect(label: string, value: string, options: [string, string][], onChange: (v: string) => void): TemplateResult {
  label = zh(label);
  options = options.map(([v, l]) => [v, zh(l)] as [string, string]);
  return html`<span class="filter-select"><mr-select label=${label} .options=${options} .value=${value} @change=${(e: Event) => onChange((e.target as HTMLElement & { value: string }).value)}></mr-select></span>`;
}

export const plural = (n: number, word: string) => (cantonese() ? `${n} ${zh(word)}` : `${n} ${say(word)}${n === 1 ? '' : 's'}`);

export function didOf(id: string): string { return id.startsWith('did:') ? id : `did:key:${id}`; }
