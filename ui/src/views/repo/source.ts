import { copyLink, pointerSize } from '../../share';
import { bi } from '../github/l';
import { viewHash } from '../../router';
import '../../select-box';
// The source browser: branch, tag and peer switcher, file tree, folder listings and files.
import { nothing, TemplateResult } from 'lit';
import { api, Blob as RepoBlob, RepoSummary, shortId, TreeEntry } from '../../api';
import { load } from '../../load';
import { btn, chip, icon } from '../../c';
import { card, when } from '../parts';
import { md } from '../../markdown';
import { copy } from '../../ui';
import { t } from '../../i18n';
import { canAct, runBridge } from '../../bridge';
import { filePath, ridPath } from './common';
import { codeView, parseSuffix, pathOf } from './code';
import { imageSource, isImageName } from './images';
import { textLines } from '../../highlight';
import { html, say } from '../../words';

// The revision being browsed: the canonical head, or a branch or tag picked in the switcher.
const revision = new Map<string, string>();
export function headOf(repo: RepoSummary): string { return revision.get(repo.rid) || repo.head || repo.defaultBranch; }

export interface Ref { group: string; label: string; sha: string }

/** Tags from `git tag` output (name, object, subject, commit for annotated tags). */
export function parseTags(output: string): { name: string; sha: string }[] {
  return output.split('\n').filter(Boolean).map((l) => l.split('\x1f')).filter((f) => f[0] && f[1]).map((f) => ({ name: f[0], sha: f[3] || f[1] }));
}

async function tagsOf(rid: string): Promise<{ list: { name: string; sha: string }[]; why: string }> {
  if (!canAct()) return { list: [], why: 'Tags come from a working copy on the host, so they need the desktop app or the Docker host.' };
  const ws = await runBridge({ op: 'git-workspaces' });
  let copies: { name: string; rid: string }[] = [];
  try { copies = JSON.parse(ws.output || '[]'); } catch { /* not a list */ }
  const copyOf = copies.find((c) => c.rid === rid);
  if (!copyOf) return { list: [], why: 'Check the repository out on the Git page to list its tags here.' };
  const r = await runBridge({ op: 'git-tags', dir: copyOf.name });
  return r.ok ? { list: parseTags(r.output), why: '' } : { list: [], why: `Tags could not be read: ${r.error}` };
}

export function switcher(repo: RepoSummary, update: () => void, compact = false): TemplateResult {
  if (!repo.head) return html``;
  return load(`refs:${repo.rid}:${canAct()}`, async () => {
    const [remotes, tags] = await Promise.all([api.remotes(repo.rid).catch(() => []), tagsOf(repo.rid)]);
    const refs: Ref[] = [{ group: 'Default', label: say`${repo.defaultBranch} (canonical)`, sha: repo.head }];
    for (const r of remotes) for (const [b, sha] of Object.entries(r.heads)) refs.push({ group: say('Peer branches'), label: `${r.alias ?? shortId(r.id)} / ${b}`, sha });
    for (const tag of tags.list) refs.push({ group: 'Tags', label: tag.name, sha: tag.sha });
    return { refs, why: tags.why };
  }, ({ refs, why }) => {
    const cur = headOf(repo);
    const chosen = Math.max(0, refs.findIndex((r) => r.sha === cur));
    const opts = refs.map((r, i) => (compact
      ? { value: String(i), label: r.label, hint: `${r.group} · ${r.sha.slice(0, 7)}` }
      : { value: String(i), label: `${r.label} · ${r.sha.slice(0, 7)}`, hint: r.group }));
    return html`<div class="rev-row"><span class="rev-switch">${icon('account_tree')}<mr-select ?hide-label=${compact} label="Branch, tag or peer" .options=${opts} .value=${String(chosen)} @change=${(e: Event) => {
      const r = refs[Number((e.target as HTMLElement & { value: string }).value)];
      revision.set(repo.rid, r.sha);
      // Picking a branch leaves a pinned commit, or the choice would change nothing.
      const { suffix } = parseSuffix(location.hash);
      if (suffix) history.replaceState(null, '', location.hash.slice(0, -suffix.length));
      update();
    }}></mr-select></span>${why ? html`<span class="why">${why}</span>` : nothing}</div>`;
  }, () => html``);
}

/** Keeps links on the commit being looked at. */
const pinned = (address: string, at?: string) => (at ? `${address}?at=${at}` : address);

export function crumbs(repo: RepoSummary, path: string, last: 'tree' | 'blob' = 'blob', at?: string): TemplateResult {
  const parts = path.split('/').filter(Boolean);
  return html`<nav class="crumbs" aria-label="Path"><a href=${pinned(ridPath(repo.rid, 'tree'), at)}>${repo.name}</a>${parts.map((p, i) => html` / <a href=${pinned(filePath(repo.rid, i === parts.length - 1 ? last : 'tree', parts.slice(0, i + 1).join('/')), at)} aria-current=${i === parts.length - 1 ? 'page' : nothing}>${p}</a>`)}</nav>`;
}

const expanded = new Set<string>();
let treeOpen: boolean | undefined;

function entryIcon(e: TreeEntry) { return icon(e.kind === 'tree' ? 'folder' : e.kind === 'submodule' ? 'folder_special' : 'description'); }

function treeLevel(repo: RepoSummary, head: string, path: string, current: string, update: () => void, at?: string): TemplateResult {
  return load(`tree:${repo.rid}:${head}:${path}`, () => api.tree(repo.rid, head, path), (tree) => html`<ul>${tree.entries.map((e) => {
    const key = `${repo.rid}:${e.path}`;
    const open = e.kind === 'tree' && (expanded.has(key) || current === e.path || current.startsWith(`${e.path}/`)) && !expanded.has(`!${key}`);
    return html`<li>${e.kind === 'tree'
      ? html`<button class="tree-row" aria-expanded=${String(open)} @click=${() => {
        if (open) { expanded.delete(key); expanded.add(`!${key}`); } else { expanded.delete(`!${key}`); expanded.add(key); }
        update();
      }}>${icon(open ? 'expand_more' : 'chevron_right')}${entryIcon(e)}<span>${e.name}</span></button>${open ? treeLevel(repo, head, e.path, current, update, at) : nothing}`
      : html`<a class="tree-row ${current === e.path ? 'active' : ''}" aria-current=${current === e.path ? 'page' : nothing} href=${pinned(filePath(repo.rid, 'blob', e.path), at)}>${entryIcon(e)}<span>${e.name}</span></a>`}</li>`;
  })}</ul>`);
}

function layout(repo: RepoSummary, head: string, current: string, main: TemplateResult, update: () => void, at?: string): TemplateResult {
  const open = treeOpen ?? !matchMedia?.('(max-width: 800px)').matches;
  return html`${switcher(repo, update)}<div class="source-layout">
    <details class="file-tree" ?open=${open} @toggle=${(e: Event) => { treeOpen = (e.target as HTMLDetailsElement).open; }}>
      <summary>Files</summary><nav aria-label="File tree">${treeLevel(repo, head, '', current, update, at)}</nav></details>
    <div class="source-main">${main}</div></div>`;
}

function readmeCard(path: string, content: string): TemplateResult {
  return card(html`<h2 class="md-typescale-title-medium">${icon('menu_book')} ${path}</h2><article class="markdown">${md(content)}</article>`, 'readme');
}

export function folderView(repo: RepoSummary, path: string, update: () => void): TemplateResult {
  const { at } = parseSuffix(viewHash());
  const head = at ?? headOf(repo);
  const listing = load(`tree:${repo.rid}:${head}:${path}`, () => api.tree(repo.rid, head, path), (tree) => {
    const readme = path ? tree.entries.find((e) => e.kind === 'blob' && /^readme(\.(md|markdown))?$/i.test(e.name)) : undefined;
    return html`${card(html`${crumbs(repo, path, 'tree', at)}
      ${at ? html`<p class="pinned">Showing commit <code>${at.slice(0, 7)}</code>. <a href=${path ? filePath(repo.rid, 'tree', path) : ridPath(repo.rid, 'tree')}>Show the current version</a></p>` : nothing}
      ${tree.lastCommit ? html`<p class="last-commit">${icon('commit')} <a href=${ridPath(repo.rid, 'commit', tree.lastCommit.id)}>${tree.lastCommit.summary}</a> · ${tree.lastCommit.author.name} · ${when(tree.lastCommit.committer.time)}</p>` : nothing}
      ${tree.entries.length ? html`<ul class="tree" role="list">${tree.entries.map((e) => html`<li><a href=${pinned(filePath(repo.rid, e.kind === 'tree' ? 'tree' : 'blob', e.path), at)}>${entryIcon(e)}<span>${e.name}</span></a></li>`)}</ul>` : html`<p>This folder is empty.</p>`}`, 'tree-card')}
    ${readme ? load(`blob:${repo.rid}:${head}:${readme.path}`, () => api.blob(repo.rid, head, readme.path), (b) => readmeCard(b.path, b.content)) : nothing}`;
  });
  const rootReadme = path ? nothing : load(`readme:${repo.rid}:${head}`, () => api.readme(repo.rid, head), (r) => (r && !r.binary ? readmeCard(r.path, r.content) : html``));
  return layout(repo, head, path, html`${listing}${rootReadme}`, update, at);
}

const rawMarkdown = new Set<string>();

function saveFile(b: RepoBlob, image: string | null): void {
  const a = document.createElement('a');
  a.href = b.binary && image ? image : URL.createObjectURL(new Blob([b.content]));
  a.download = b.name;
  a.click();
}

export function fileView(repo: RepoSummary, pathWithSuffix: string, update: () => void): TemplateResult {
  const { at } = parseSuffix(viewHash());
  // The router keeps "?..." on the last part of the path, so take it off again.
  const path = pathOf(pathWithSuffix);
  const head = at ?? headOf(repo);
  return layout(repo, head, path, load(`blob:${repo.rid}:${head}:${path}`, () => api.blob(repo.rid, head, path), (b) => {
    const image = isImageName(b.name) ? imageSource(b.name, b.content, b.binary) : null;
    const big = b.binary ? null : pointerSize(b.content);
    const isMd = !b.binary && /\.(md|markdown)$/i.test(b.name);
    const key = `${repo.rid}:${path}`;
    const raw = rawMarkdown.has(key) || parseSuffix(viewHash()).range !== undefined;
    return card(html`${crumbs(repo, path, 'blob', at)}
      ${at ? html`<p class="pinned">Showing commit <code>${at.slice(0, 7)}</code>. <a href=${filePath(repo.rid, 'blob', path)}>Show the current version</a></p>` : nothing}
      ${big === null ? nothing : html`<p class="pinned" role="note">${bi(`This is a placeholder for a large file of ${(big / 1e6).toFixed(1)} MB. The file itself is not in the repository, so Download saves only this placeholder. Open the Cheap LFS tab of the working copy to get it.`, `呢個係一個 ${(big / 1e6).toFixed(1)} MB 大檔案嘅佔位。真檔案唔喺倉庫入面，所以下載只會攞到呢個佔位。去工作副本嘅 Cheap LFS 分頁攞返佢。`)}</p>`}
      <div class="row blob-actions">
        ${isMd ? html`${chip('Rendered', !raw, () => { rawMarkdown.delete(key); history.replaceState(null, '', pinned(filePath(repo.rid, 'blob', path), at)); update(); })}${chip('Raw', raw, () => { rawMarkdown.add(key); update(); })}` : nothing}
        ${b.binary ? nothing : html`<span class="muted">${textLines(b.content).length} lines</span>${btn(t('action.copy'), () => copy(b.content, 'File'), { kind: 'text', icon: 'content_copy' })}`}
        ${!b.binary || image ? btn('Download', () => saveFile(b, image), { kind: 'text', icon: 'download' }) : nothing}
        ${btn('Copy link', () => void copyLink(`${filePath(repo.rid, 'blob', path)}?at=${head}`, 'Link to this version'), { kind: 'text', icon: 'link' })}
      </div>
      ${image && (b.binary || !raw) ? html`<figure class="image-preview"><img src=${image} alt="Preview of ${b.name}"></figure>` : nothing}
      ${b.binary ? (image ? nothing : html`<p>This is a binary file, so it is not shown. Clone the repository to open it.</p>`)
        : isMd && !raw ? html`<article class="markdown">${md(b.content)}</article>`
        : image && !raw ? html`<details><summary>Show the source</summary>${codeView(b.content, path, head, update)}</details>`
        : codeView(b.content, path, head, update)}`, 'blob-card');
  }), update, at);
}

