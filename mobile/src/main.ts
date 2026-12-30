// Says what this phone is before the shared app loads, because that reads it while loading.
import { Capacitor } from '@capacitor/core';
import type { Phone } from '../../ui/src/phone';
import { phoneWording } from './words.ts';

declare const __CHECK__: boolean;
const late: Pick<Phone, 'view' | 'lead'> = { view: () => undefined, lead: () => { throw new Error('Too early.'); } };
const phone: Phone = {
  kind: Capacitor.getPlatform() as Phone['kind'],
  version: '0.0.0',
  pages: [{ id: 'my-storage', key: 'nav.phoneStorage', icon: 'lock', group: 'mine' }],
  bar: ['home', 'repos', 'my-storage', 'notifications'],
  leftOut: { pages: ['data', 'problems'], tools: ['machines'], settings: ['api', 'test', 'editor', 'layoutStart'] },
  copy: { 'nav.phoneStorage': { en: 'Storage', yue: '儲存' }, 'nav.storage': { en: 'Encrypted disks on the host', yue: '主機上嘅加密磁碟' } },
  words: phoneWording,
  view: (l, draw) => late.view(l, draw),
  lead: (l) => late.lead(l),
};
(globalThis as { materialRadicle?: unknown }).materialRadicle = { phone };
if (__CHECK__) void import('./check.ts').then((m) => m.runCheck(phone, late));
else void import('./app.ts').then((m) => m.start(phone, late));
