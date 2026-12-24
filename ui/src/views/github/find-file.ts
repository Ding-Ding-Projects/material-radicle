// "Go to file" on the Code page: every file of the version on screen, filtered as you type. The node
// lists one folder per request, so the walk stops after a limit and says so.
import { nothing, TemplateResult } from 'lit';
import { api, RepoSummary } from '../../api';
import { load } from '../../load';
import { btn, icon } from '../../c';
import { matcher, newSearch, searchBox } from '../search';
import { filePath } from '../repo/common';
import { html } from '../../words';
import { bi } from './l';

const MAX_FOLDERS = 150;
const SHOWN = 50;
const search = newSearch();
let open = '';

export async function allFiles(rid: string, head: string): Promise<{ files: string[]; cut: boolean }> {
  const files: string[] = [];
  const queue = [''];
  let asked = 0;
  while (queue.length && asked < MAX_FOLDERS) {
    const batch = queue.splice(0, Math.min(6, MAX_FOLDERS - asked));
    asked += batch.length;
    for (const tree of await Promise.all(batch.map((p) => api.tree(rid, head, p)))) {
      for (const e of tree.entries) {
        if (e.kind === 'tree') queue.push(e.path);
        else if (e.kind === 'blob') files.push(e.path);
      }
    }
  }
  return { files: [...new Set(files)].sort(), cut: queue.length > 0 };
}

export function findButton(rid: string, update: () => void): TemplateResult {
  return btn(bi('Go to file', '跳去檔案'), () => {
    open = open === rid ? '' : rid;
    search.text = '';
    update();
    if (open) requestAnimationFrame(() => document.querySelector<HTMLElement>('.hub-find input, .hub-find md-outlined-text-field')?.focus());
  }, { kind: 'outlined', icon: 'search' });
}

export function findPanel(repo: RepoSummary, head: string, update: () => void): TemplateResult | typeof nothing {
  if (open !== repo.rid) return nothing;
  const first = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { open = ''; update(); }
    else if (e.key === 'Enter') document.querySelector<HTMLAnchorElement>('.hub-find .hub-rows a')?.click();
  };
  return html`<section class="card hub-find" aria-label=${bi('Go to file', '跳去檔案')} @keydown=${first}>
    ${searchBox(bi('File name or path', '檔案名或路徑'), search, update)}
    ${load(`hub-find:${repo.rid}:${head}`, () => allFiles(repo.rid, head), ({ files, cut }) => {
      const m = matcher(search);
      const found = files.filter(m.test);
      return html`<p class="muted" role="status">${found.length} ${bi(found.length === 1 ? 'file' : 'files', '個檔案')}${found.length > SHOWN ? bi(`, showing the first ${SHOWN}`, `，顯示頭 ${SHOWN} 個`) : ''}${cut ? bi('. This repository is large, so some folders were not searched.', '。倉庫太大，有啲資料夾冇搵到。') : ''}</p>
        <ul class="hub-rows">${found.slice(0, SHOWN).map((path) => html`<li><a href=${filePath(repo.rid, 'blob', path)} @click=${() => { open = ''; }}>${icon('description')}<span data-user-text>${path}</span></a></li>`)}</ul>`;
    })}</section>`;
}
