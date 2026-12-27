// Links people copy. The desktop app's own address (app://ui/...) opens nowhere else, so a copied
// link uses the web address of the host in use, which serves the same pages.
import { capabilities } from './bridge';
import { copy, toast } from './ui';
import { bi } from './views/github/l';

/** The address to share for a page of this app, or null when only this app can open it. */
export function shareable(address: string, here = location.href, host = capabilities().hostUrl): string | null {
  const url = new URL(address, here);
  if (/^https?:$/.test(url.protocol)) return url.href;
  return host && url.hash ? `${host.replace(/\/+$/, '')}/${url.hash}` : null;
}

export async function copyLink(address: string, what = 'Link'): Promise<void> {
  const link = shareable(address);
  if (link) return copy(link, what);
  toast(bi('This page is only on this computer, so there is no link to share. Connect to a host first.', '呢一頁淨係喺呢部電腦，冇連結可以分享。要連去一部主機先。'), { tone: 'error', timeout: 9000 });
}

/** The size a large-file pointer stands for, or null when the text is an ordinary file. */
export function pointerSize(text: string): number | null {
  if (text.length > 2000 || !/^version (desktop-material\/cheap-lfs\/v1|https:\/\/git-lfs\.github\.com\/spec\/v1)\r?\n/.test(text)) return null;
  const size = /^size (\d{1,15})\r?$/m.exec(text);
  return size ? Number(size[1]) : null;
}
