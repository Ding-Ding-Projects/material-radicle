// The button that turns into Queue while its working copy is busy, and the list of what waits.
import { html } from '../words';
import { btn } from '../c';
import { t, tf } from '../i18n';
import { queue, Queued } from './queue';

export function queueButton(o: { dir: string; title: string; op: () => Queued['op']; run: () => unknown; kind?: 'filled' | 'tonal' | 'text' | 'outlined'; icon?: string; important?: boolean; hint?: string }) {
  const waiting = queue.find(o.dir, o.title);
  const blocked = queue.busyWith(o.dir);
  if (waiting) return btn(tf('queue.unqueue', { name: o.title }), () => queue.remove(waiting.id), { kind: 'outlined', icon: 'close' });
  if (blocked) return btn(tf('queue.add', { name: o.title }), () => queue.add(o.dir, o.op(), o.title), { kind: 'tonal', icon: 'playlist_add', title: tf('queue.after', { name: blocked }) });
  return btn(o.title, () => void o.run(), { kind: o.kind, icon: o.icon, important: o.important, title: o.hint });
}

export function queueList() {
  const items = queue.all();
  if (!items.length) return html`<p>${t('queue.empty')}</p>`;
  return html`<ol class="queue-list">${items.map((q, i) => html`<li><div><strong>${q.title}</strong> <span class="muted">${q.dir} · ${tf('queue.place', { place: i + 1, of: items.length })}</span>
      <p class="help">${q.paused === 'failed' ? t('queue.paused.failed') : q.paused === 'restart' ? t('queue.paused.restart') : tf('queue.after', { name: q.after || queue.busyWith(q.dir) || '' })}</p></div>
    <div class="row">${q.paused ? btn(t('queue.runNow'), () => queue.resume(q.id), { kind: 'tonal', icon: 'play_arrow' }) : ''}
      ${btn(t('queue.up'), () => queue.move(q.id, -1), { kind: 'text', disabled: i === 0, why: t('tabs.edge') })}
      ${btn(t('queue.down'), () => queue.move(q.id, 1), { kind: 'text', disabled: i === items.length - 1, why: t('tabs.edge') })}
      ${btn(t('action.cancel'), () => queue.remove(q.id), { kind: 'text' })}</div></li>`)}</ol>
    ${btn(t('queue.cancelAll'), () => queue.clear(), { kind: 'outlined' })}`;
}
