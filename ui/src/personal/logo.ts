// The app's own mark: one of a few ready colours, or a picture from this computer. The picture is
// checked, redrawn into a small square PNG and kept on this computer only.
import { createStore, obj } from './store';
import { tp } from '../i18n';

export const MARKS: [string, string][] = [['', ''], ['#006a6a', '◆'], ['#b3261e', '●'], ['#386a20', '▲'], ['#8b5000', '■']];
export const MAX_LOGO = 2 * 1024 * 1024;
const PNG = /^data:image\/(png|svg\+xml)[;,]/;

export const logoStore = createStore<{ src: string }>('material-radicle.logo.v1', (raw) => {
  const src = obj(raw).src;
  return { src: typeof src === 'string' && src.length < 200_000 && PNG.test(src) ? src : '' };
});

let shipped = './icon.svg';
/** Where the program's own mark is, when that is not beside the page. */
export const shippedLogo = (): string => shipped;
export const setShippedLogo = (src: string): void => { shipped = src; };
export const logoSrc = () => logoStore.get().src || shipped;

export const markSrc = (colour: string, shape: string) => (colour
  ? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="${colour}"/><text x="24" y="34" font-size="28" text-anchor="middle" fill="#fff">${shape}</text></svg>`)}`
  : '');

/** Why a file is refused, or the square 128 px PNG made from it. */
export async function readLogo(file: File): Promise<{ src: string } | { error: string }> {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return { error: tp('Choose a PNG, JPEG, WebP or SVG picture.', '要揀 PNG、JPEG、WebP 或者 SVG 圖。') };
  if (file.size > MAX_LOGO) return { error: tp('The picture is larger than 2 MiB.', '張圖大過 2 MiB。') };
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const side = Math.min(img.naturalWidth || 128, img.naturalHeight || 128);
    canvas.getContext('2d')!.drawImage(img, ((img.naturalWidth || 128) - side) / 2, ((img.naturalHeight || 128) - side) / 2, side, side, 0, 0, 128, 128);
    return { src: canvas.toDataURL('image/png') };
  } catch {
    return { error: tp('That picture could not be read.', '讀唔到張圖。') };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The tab icon follows the chosen mark. */
export function applyLogo(): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (link) link.href = logoSrc();
}
