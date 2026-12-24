// A small helper for views that load data: it caches results per key and re-renders when ready.
import { TemplateResult } from 'lit';
import { progress, btn } from './c';
import { t } from './i18n';
import { carriedTitle } from './motion/screens';
import { quickAddress } from './views/quick';
import { ApiError } from './api';
import { html, say } from './words';

type Entry<T> = { state: 'loading' } | { state: 'ok'; value: T; stale?: boolean } | { state: 'error'; error: Error };
const cache = new Map<string, Entry<unknown>>();
let rerender: () => void = () => {};

export function setRerender(fn: () => void): void { rerender = fn; }
/** Draws the page again without dropping what was loaded. */
export const redraw = (): void => rerender();
/** With keep, the old answer stays on screen until the new one arrives, so changed rows can move. */
export function refresh(prefix = '', keep = false): void {
  for (const [k, e] of [...cache]) {
    if (!k.startsWith(prefix)) continue;
    if (keep && e.state === 'ok') cache.set(k, { ...e, stale: true });
    else cache.delete(k);
  }
  rerender();
}

export function load<T>(key: string, fetcher: () => Promise<T>, view: (v: T) => TemplateResult, loadingView?: () => TemplateResult): TemplateResult {
  let e = cache.get(key) as Entry<T> | undefined;
  if (!e || (e.state === 'ok' && e.stale)) {
    e = e?.state === 'ok' ? { state: 'ok', value: e.value } : { state: 'loading' };
    cache.set(key, e);
    // Start after this render: a fetcher may announce a job, and a render inside a render breaks lit.
    Promise.resolve().then(fetcher).then(
      (value) => { cache.set(key, { state: 'ok', value }); rerender(); },
      (error) => { cache.set(key, { state: 'error', error }); rerender(); },
    );
  }
  if (e.state === 'loading') return loadingView ? loadingView() : html`<div class="loading" aria-busy="true" data-loading>${carriedTitle() ? html`<h2 class="carried" data-hero data-user-text>${carriedTitle()}</h2>` : ''}${progress()}<p>${t('loading')}…</p><div class="outlines" aria-hidden="true"><i></i><i></i><i></i></div></div>`;
  if (e.state === 'error') return errorView(e.error, () => { cache.delete(key); rerender(); });
  return view(e.value);
}

export function errorView(error: Error, retry: () => void): TemplateResult {
  const status = error instanceof ApiError ? error.status : 0;
  const hint = t(!(error instanceof ApiError) ? 'error.hint.app' : status === 401 ? 'error.hint.signin' : status === 0 ? 'error.hint.unreachable' : status === 404 ? 'error.hint.missing' : 'error.hint.node');
  return html`<section class="poke-panel" role="alert">
    <h2>${t('error.title')}</h2>
    <p class="plain-words">${hint}</p>
    ${status === 0 && error instanceof ApiError ? quickAddress({ retry: true, sample: true }) : ''}
    <details><summary>${t('error.details')}</summary><pre>${error.message}</pre></details>
    <div class="row">${btn(t('action.retry'), retry, { icon: 'refresh' })}${status === 401 ? btn(t('error.account'), () => (location.hash = '#/signin'), { kind: 'tonal' }) : ''}${btn(t('error.settings'), () => (location.hash = '#/settings/connection'), { kind: 'text' })}</div>
  </section>`;
}
