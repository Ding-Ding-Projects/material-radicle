// Every download of the app ends here: a phone's web view cannot save a file by itself. Files made
// in the page are handed over in pieces; files on the host are fetched by the phone straight to the
// place the person chose.
import { tp } from '../../ui/src/i18n';
import { sound, toast } from '../../ui/src/ui';
import { jobs } from '../../ui/src/jobs';
import { blobPieces, native, saveFile } from './native.ts';
import type { PhoneHosts } from './hosts.ts';

const TYPES: Record<string, string> = { json: 'application/json', csv: 'text/csv', md: 'text/markdown', txt: 'text/plain', html: 'text/html', svg: 'image/svg+xml', png: 'image/png', pdf: 'application/pdf', zip: 'application/zip' };

async function fromHost(url: string, name: string, headers: Record<string, string>): Promise<boolean> {
  const { handle } = await native.saveStart({ name, type: TYPES[name.split('.').at(-1)!.toLowerCase()] ?? '' });
  if (!handle) return false;
  try { await native.saveFrom({ handle, url, headers, timeout: 60 * 60_000 }); } catch (e) { await native.saveEnd({ handle, whole: false }).catch(() => {}); throw e; }
  return (await native.saveEnd({ handle, whole: true })).saved;
}

export async function save(href: string, name: string, hosts: PhoneHosts): Promise<void> {
  // Read before anything else, because the page may take the address back right after the click.
  const local = /^(blob|data):/.test(href) ? fetch(href).then((r) => r.blob()) : null;
  const job = jobs.start('Save', name, ['Saving a file on this phone']);
  try {
    const b = await local;
    const host = hosts.active();
    const saved = b ? await saveFile(name, b.type.split(';')[0], blobPieces(b))
      : await fromHost(href, name, host && new URL(href).origin === host.url ? hosts.cookie() : {});
    jobs.finish(job);
    if (saved) toast(tp(`Saved ${name}.`, `存咗 ${name}。`));
  } catch (e) {
    const text = String((e as Error)?.message ?? e);
    jobs.fail(job, text);
    sound('error');
    toast(tp(`${name} was not saved: ${text}`, `存唔到 ${name}：${text}`), { tone: 'error', timeout: 12000 });
  }
}

export function catchDownloads(hosts: PhoneHosts): void {
  const take = (a: HTMLAnchorElement): boolean => {
    if (!a.hasAttribute('download') || a.dataset.plain !== undefined || !a.href) return false;
    void save(a.href, a.download || 'file', hosts);
    return true;
  };
  // Links made only to be clicked are never in the page, so the click itself is watched as well.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { if (!take(this)) click.call(this); };
  addEventListener('click', (e) => {
    const a = e.composedPath().find((x): x is HTMLAnchorElement => x instanceof HTMLAnchorElement);
    if (a && take(a)) e.preventDefault();
  }, true);
}
