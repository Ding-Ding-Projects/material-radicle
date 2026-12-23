// A small helper for views that load data: it caches results per key and re-renders when ready.
import { html, TemplateResult } from 'lit';
import { progress, btn } from './c';
import { t } from './i18n';
import { quickAddress } from './views/quick';
import { ApiError } from './api';

type Entry<T> = { state: 'loading' } | { state: 'ok'; value: T } | { state: 'error'; error: Error };
const cache = new Map<string, Entry<unknown>>();
let rerender: () => void = () => {};

export function setRerender(fn: () => void): void { rerender = fn; }
export function refresh(prefix = ''): void {
  for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k);
  rerender();
}

export function load<T>(key: string, fetcher: () => Promise<T>, view: (v: T) => TemplateResult, loadingView?: () => TemplateResult): TemplateResult {
  let e = cache.get(key) as Entry<T> | undefined;
  if (!e) {
    e = { state: 'loading' };
    cache.set(key, e);
    // Start after this render: a fetcher may announce a job, and a render inside a render breaks lit.
    Promise.resolve().then(fetcher).then(
      (value) => { cache.set(key, { state: 'ok', value }); rerender(); },
      (error) => { cache.set(key, { state: 'error', error }); rerender(); },
    );
  }
  if (e.state === 'loading') return loadingView ? loadingView() : html`<div class="loading" aria-busy="true">${progress()}<p>${t('loading')}…</p></div>`;
  if (e.state === 'error') return errorView(e.error, () => { cache.delete(key); rerender(); });
  return view(e.value);
}

export function errorView(error: Error, retry: () => void): TemplateResult {
  const status = error instanceof ApiError ? error.status : 0;
  const hint = !(error instanceof ApiError)
    ? 'Something went wrong inside the app. Try again; the technical details below say what failed.'
    : status === 401
    ? 'This host asks you to sign in before it shows anything. Sign in on the Account page.'
    : status === 0
    ? 'The app could not reach the Radicle HTTP API. Check the node address below, start your node, or look around with sample data.'
    : status === 404 ? 'The node does not have this item. It may not be seeded here yet.' : 'The node answered with an error.';
  return html`<section class="poke-panel" role="alert">
    <h2>${t('error.title')}</h2>
    <p class="plain-words">${hint}</p>
    ${status === 0 && error instanceof ApiError ? quickAddress({ retry: true, sample: true }) : ''}
    <details><summary>Technical details</summary><pre>${error.message}</pre></details>
    <div class="row">${btn(t('action.retry'), retry, { icon: 'refresh' })}${status === 401 ? btn('Open Account', () => (location.hash = '#/signin'), { kind: 'tonal' }) : ''}${btn('Open settings', () => (location.hash = '#/settings/connection'), { kind: 'text' })}</div>
  </section>`;
}
