// The dim sum surprise: a 10% chance at start-up to show one dish for a few seconds. Pictures come
// only from the public dim-sum-photos catalogue; a dish with no picture is shown by name alone.
import { settings } from './settings';

const CATALOG = 'https://raw.githubusercontent.com/Ding-Ding-Projects/dim-sum-photos/main/catalog/index.json';
const FALLBACK = [
  { en: 'Har gow (shrimp dumplings)', yue: '蝦餃' }, { en: 'Siu mai (pork dumplings)', yue: '燒賣' }, { en: 'Char siu bao (barbecue pork buns)', yue: '叉燒包' },
  { en: 'Cheung fun (rice noodle rolls)', yue: '腸粉' }, { en: 'Egg tart', yue: '蛋撻' }, { en: 'Lo mai gai (sticky rice in lotus leaf)', yue: '糯米雞' },
];

/** One catalogue record: `name: {en, zhHant}` and `image: {path}`, relative to the catalogue root. */
export function readDish(pick: any): { en: string; yue: string; image?: string } | undefined {
  const en = pick?.name?.en;
  if (typeof en !== 'string' || !en) return undefined;
  const path = pick.image?.path;
  const yue = typeof pick.name.zhHant === 'string' ? pick.name.zhHant : '';
  return { en, yue, image: typeof path === 'string' && /^images\/[\w.-]+$/.test(path) ? new URL(`../${path}`, CATALOG).href : undefined };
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
  const el = document.createElement('aside');
  el.className = 'dim-sum';
  el.setAttribute('role', 'status');
  el.innerHTML = '';
  if (dish.image && /^https:\/\//.test(dish.image)) {
    const img = document.createElement('img');
    img.src = dish.image;
    img.alt = dish.en;
    img.onerror = () => img.remove(); // a dish without a published picture is shown by name alone
    el.append(img);
  }
  const p = document.createElement('p');
  p.textContent = `${dish.en} ${dish.yue}`.trim();
  el.append(p);
  document.body.append(el);
  setTimeout(() => el.remove(), 6000);
}
