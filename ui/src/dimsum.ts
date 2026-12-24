// The dim sum surprise: a 10% chance at start-up to show one dish for a few seconds. Pictures come
// only from the public dim-sum-photos catalogue; a dish with no picture is shown by name alone.
import { settings } from './settings';

const CATALOG = 'https://raw.githubusercontent.com/Ding-Ding-Projects/dim-sum-photos/main/catalog/index.json';
const FALLBACK = [
  { en: 'Har gow (shrimp dumplings)', yue: '蝦餃' }, { en: 'Siu mai (pork dumplings)', yue: '燒賣' }, { en: 'Char siu bao (barbecue pork buns)', yue: '叉燒包' },
  { en: 'Cheung fun (rice noodle rolls)', yue: '腸粉' }, { en: 'Egg tart', yue: '蛋撻' }, { en: 'Lo mai gai (sticky rice in lotus leaf)', yue: '糯米雞' },
];

const words = (v: unknown) => (typeof v === 'string' ? v : '');

const PICTURES = 'https://github.com/Ding-Ding-Projects/dim-sum-photos/releases/download/';

/** The public address of a dish's picture. The files are release downloads, split over three releases by dish number. */
export function pictureUrl(path: string): string | undefined {
  const file = /^images\/(?:[\w-]+\/)*(hk-dish-(\d{4})-[a-z0-9-]+\.png)$/.exec(path);
  if (!file) return undefined;
  const n = Number(file[2]);
  return `${PICTURES}${n < 996 ? 'catalog-v1' : n < 1986 ? 'catalog-v1-part-002' : 'catalog-v1-part-003'}/${file[1]}`;
}

/** Loads a picture fully, or gives null, so the card never opens around an empty frame. */
async function loadPicture(src: string, alt: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.alt = alt;
  img.src = src;
  const late = new Promise<never>((_, no) => setTimeout(() => no(new Error('late')), 15_000));
  try { await Promise.race([img.decode(), late]); return img; } catch { return null; }
}

/** Reads one catalogue entry, or null when it has no usable name. */
export function readDish(entry: any): { en: string; yue: string; image?: string } | null {
  const en = words(entry?.name?.en);
  if (!en) return null;
  return { en, yue: words(entry?.name?.zhHant), image: pictureUrl(words(entry?.image?.path)) };
}

export async function maybeDimSum(): Promise<void> {
  const s = settings.effective();
  if (s.schoolMode || !s.onboarded || Math.random() >= 0.1) return;
  let dish: { en: string; yue: string; image?: string } = FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
  try {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 3000);
    const r = await fetch(CATALOG, { signal: ctl.signal });
    const data = await r.json();
    const list: any[] = Array.isArray(data) ? data : data.dishes ?? data.items ?? [];
    const pick = list[Math.floor(Math.random() * list.length)];
    dish = readDish(pick) ?? dish;
  } catch { /* offline: show the dish by name only */ }
  const picture = dish.image ? await loadPicture(dish.image, dish.en) : null;
  const el = document.createElement('aside');
  el.className = 'dim-sum';
  el.setAttribute('role', 'status');
  if (picture) el.append(picture);
  const p = document.createElement('p');
  p.textContent = `${dish.en} ${dish.yue}`.trim();
  el.append(p);
  document.body.append(el);
  setTimeout(() => el.remove(), 6000);
}
