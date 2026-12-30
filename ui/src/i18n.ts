// Copy for English and Hong Kong Cantonese. Each entry may carry several wordings, ordered from
// fully serious (funny level 1) to most playful (level 5). The facts in every wording are the same.
import { settings } from './settings';
import { applyVocabulary } from './vocab';
import { SHELL } from './i18n-shell';
import { SETTINGS_COPY } from './i18n-settings';
import { RECORDS_COPY } from './i18n-records';
import { WORKSPACE_COPY } from './i18n-workspace';
import { WORDS_COPY } from './i18n-words';
import { keyed, toGitHub, wordsMode } from './words';
import { MODERN_COPY } from './i18n-modern';
import { MOTION_COPY } from './i18n-motion';
import { PERSONAL_COPY } from './i18n-personal';
import { COPIES_COPY, COPIES_HUB } from './i18n-copies';
import { API_COPY } from './i18n-api';
import { SYNC_COPY } from './i18n-sync';
import { STORAGE_COPY } from './i18n-storage';
import { phone, phoneWords } from './phone';

type Variants = string | string[];
interface Entry { en: Variants; yue: Variants }

const S: Record<string, Entry> = {
  'nav.home': { en: 'Home', yue: '主頁' },
  'catalog.group.work': { en: 'Work', yue: '做嘢' },
  'catalog.group.node': { en: 'Network and account', yue: '網絡同帳戶' },
  'catalog.group.mine': { en: 'Make it yours', yue: '自訂' },
  'catalog.group.app': { en: 'This app', yue: '呢個程式' },
  'nav.repos': { en: 'Repositories', yue: '倉庫' },
  'nav.inbox': { en: 'Inbox', yue: '收件匣' },
  'nav.nodes': { en: 'Nodes', yue: '節點' },
  'nav.ci': { en: 'Radicle CI', yue: 'Radicle 自動測試' },
  'set.ci': { en: 'Run Radicle CI on this host', yue: '喺呢部主機運行 Radicle CI' },
  'set.ci.help': { en: 'Starts radicle-ci-broker on this host. Adapters, triggers and limits are on the Radicle CI page.', yue: '喺呢部主機開 radicle-ci-broker。Adapter、觸發同限制喺 Radicle CI 頁。' },
  'x.ci': { en: 'The switch starts or stops the CI broker on the host itself, and the host starts it again after a restart while it is on. What starts a run, which programs run and how long they may take are set on the Radicle CI page.', yue: '呢個掣喺主機度開或者熄 CI broker；開住嘅時候主機重開都會再開佢。乜嘢會開始運行、運行邊個程式、可以行幾耐，喺 Radicle CI 頁設定。' },
  'set.ci.from': { en: 'Kept by the host, with the rest of the Radicle CI settings', yue: '由主機保存，同其他 Radicle CI 設定一齊' },
  'set.ci.open': { en: 'Open Radicle CI settings', yue: '開 Radicle CI 設定' },
  'nav.git': { en: 'Git', yue: 'Git 操作' },
  'nav.network': { en: 'Network', yue: '網絡' },
  'nav.activity': { en: 'Activity', yue: '動態' },
  'nav.identity': { en: 'Identity', yue: '身份' },
  'nav.settings': { en: 'Settings', yue: '設定' },
  'nav.help': { en: 'Help', yue: '幫助' },
  'nav.changelog': { en: 'Changelog', yue: '更新紀錄' },
  'nav.history': { en: 'History', yue: '歷史' },
  'nav.extensions': { en: 'Extensions', yue: '擴充' },
  'nav.tools': { en: 'Tools', yue: '工具' },
  'tools.converter': { en: 'File converter', yue: '檔案轉換' },
  'tools.base64': { en: 'Base64', yue: 'Base64' },
  'tools.types': { en: 'Make types', yue: '整類型' },
  'tools.servers': { en: 'Minecraft servers', yue: 'Minecraft 伺服器' },
  'tools.machines': { en: 'Machine tools', yue: '機器工具' },
  'tools.json': { en: 'JSON editor', yue: 'JSON 編輯器' },
  // Host pages: account and connections.
  'nav.account': { en: 'Account', yue: '帳戶' },
  'nav.hosts': { en: 'Hosts', yue: '主機' },
  'nav.accounts': { en: 'Accounts', yue: '帳戶' },
  'nav.explore': { en: 'Look around', yue: '四圍睇吓' },
  'repo.source': { en: 'Source', yue: '原始碼' },
  'repo.commits': { en: 'Commits', yue: '提交' },
  'repo.issues': { en: 'Issues', yue: '議題' },
  'repo.patches': { en: 'Patches', yue: '補丁' },
  'repo.remotes': { en: 'Peers', yue: '同伴' },
  'repo.clone': { en: 'Clone', yue: '複製' },
  'repo.seed': { en: 'Seed', yue: '做種' },
  'repo.unseed': { en: 'Stop seeding', yue: '停止做種' },
  'home.title': {
    en: ['Your Radicle node', 'Your Radicle node', 'Your node at a glance', 'Your node, looking sharp', 'Your node is up and gossiping'],
    yue: ['你嘅 Radicle 節點', '你嘅 Radicle 節點', '節點一覽', '節點靚仔一覽', '你個節點醒晒，周圍傾緊偈'],
  },
  'home.connected': { en: 'Connected to', yue: '已連線到' },
  'home.offline': {
    en: ['The node could not be reached.', 'The node could not be reached.', 'The node did not answer.', 'The node is not picking up.', 'The node is ghosting us. It did not answer.'],
    yue: ['連唔到節點。', '連唔到節點。', '節點冇回應。', '節點唔聽電話。', '節點已讀不回，冇回應。'],
  },
  'empty.issues': {
    en: ['There are no issues in this state.', 'No issues here.', 'No issues here.', 'No issues. Suspiciously calm.', 'Zero issues. Enjoy the quiet while it lasts.'],
    yue: ['呢個狀態冇議題。', '冇議題。', '冇議題。', '冇議題，靜到有啲可疑。', '一個議題都冇，趁靜靜享受下。'],
  },
  'empty.patches': {
    en: ['There are no patches in this state.', 'No patches here.', 'No patches here.', 'No patches. Everyone is busy.', 'Zero patches. The code reviewers are napping.'],
    yue: ['呢個狀態冇補丁。', '冇補丁。', '冇補丁。', '冇補丁，大家忙緊。', '一個補丁都冇，審碼嘅人去咗瞓覺。'],
  },
  'empty.repos': {
    en: ['No repositories are seeded on this node yet.', 'No repositories yet.', 'No repositories yet.', 'No repositories yet. Seed one!', 'This node is an empty garden. Plant a repository!'],
    yue: ['呢個節點未有做種嘅倉庫。', '未有倉庫。', '未有倉庫。', '未有倉庫，做種一個啦！', '個節點仲係一片空地，種個倉庫落去啦！'],
  },
  'loading': { en: ['Loading', 'Loading', 'Loading', 'Fetching from peers', 'Asking the peers nicely'], yue: ['載入中', '載入中', '載入中', '問緊同伴', '好有禮貌咁問緊同伴'] },
  'demo.banner': {
    en: 'Demo data: these repositories are sample records shipped with the app, not a live node.',
    yue: '示範資料：呢啲倉庫係程式附帶嘅樣本，唔係真節點。',
  },
  'error.title': { en: ['Something went wrong', 'Something went wrong', 'That did not work', 'That did not go to plan', 'Oops, that went sideways'], yue: ['出咗問題', '出咗問題', '唔成功', '唔似預期', '哎呀，搞唔掂'] },
  'action.retry': { en: 'Try again', yue: '再試' },
  'action.open': { en: 'Open', yue: '打開' },
  'action.close': { en: 'Close', yue: '關閉' },
  'action.copy': { en: 'Copy', yue: '複製' },
  'action.copied': { en: 'Copied', yue: '已複製' },
  'action.search': { en: 'Search', yue: '搜尋' },
  'action.save': { en: 'Save', yue: '儲存' },
  'action.cancel': { en: 'Cancel', yue: '取消' },
  'action.export': { en: 'Export', yue: '匯出' },
  'action.newIssue': { en: 'New issue', yue: '新議題' },
  'action.comment': { en: 'Comment', yue: '留言' },
  'action.openEveryTab': { en: 'Open every tab', yue: '打開所有分頁' },
  'palette.placeholder': { en: 'Search pages, settings, repositories and actions', yue: '搜尋頁面、設定、倉庫同動作' },
  'state.open': { en: 'Open', yue: '開放' },
  'state.closed': { en: 'Closed', yue: '已關閉' },
  'state.draft': { en: 'Draft', yue: '草稿' },
  'state.merged': { en: 'Merged', yue: '已合併' },
  'state.archived': { en: 'Archived', yue: '已封存' },
  'nav.meter': { en: 'Codex reset meter', yue: 'Codex 重置計' },
  'activity.nav': { en: 'Activity', yue: '動態' },
  'confusion.title': { en: 'What the app is doing right now', yue: '程式而家做緊乜' },
};

for (const [key, [en, yue]] of Object.entries({ ...SHELL, ...SETTINGS_COPY, ...MODERN_COPY, ...MOTION_COPY, ...WORDS_COPY, ...RECORDS_COPY, ...WORKSPACE_COPY, ...PERSONAL_COPY, ...COPIES_COPY, ...API_COPY, ...SYNC_COPY, ...STORAGE_COPY })) S[key] = { en, yue };

export function level(lang: 'en' | 'yue'): number {
  const s = settings.effective();
  return s.schoolMode ? 1 : lang === 'en' ? s.funnyEn : s.funnyYue;
}

function pickVariant(v: Variants, lvl: number): string {
  if (typeof v === 'string') return v;
  return v[Math.min(v.length - 1, Math.max(0, lvl - 1))];
}

export function tr(key: string, lang: 'en' | 'yue'): string {
  const e = S[key];
  if (!e) return key;
  // The words.* sentences name both sets of words on purpose.
  if (wordsMode() !== 'github' || key.startsWith('words.')) return pickVariant(e[lang], level(lang));
  const hubOwn = COPIES_HUB[key];
  if (hubOwn) return hubOwn[lang === 'en' ? 0 : 1];
  const own = keyed[key];
  if (own) return pickVariant(lang === 'en' ? own.en : own.zh, level(lang));
  const text = pickVariant(e[lang], level(lang));
  return lang === 'en' ? toGitHub(text) : text;
}

/** A renamed School mode is only ever called by the chosen name. */
function renamed(said: string): string {
  const text = phoneWords(said);
  const name = settings.effective().schoolModeName;
  return name === 'School mode' ? text : text.replace(/School mode|學校模式/g, () => name);
}

/** Text written where it is used, as an English and a Cantonese wording (or five of each). */
export function tp(en: Variants, yue: Variants): string {
  const s = settings.effective();
  const mode = s.schoolMode ? 'en' : s.language;
  const english = renamed(applyVocabulary(pickVariant(en, level('en'))));
  if (mode === 'en') return english;
  const cantonese = renamed(pickVariant(yue, level('yue')));
  return mode === 'yue' ? cantonese : `${english} · ${cantonese}`;
}

/** The text to show for a key in the current language mode. */
export function t(key: string): string {
  const s = settings.effective();
  const mode = s.schoolMode ? 'en' : s.language;
  const en = renamed(applyVocabulary(tr(key, 'en')));
  if (mode === 'en') return en;
  const yue = renamed(tr(key, 'yue'));
  if (mode === 'yue') return yue;
  return `${en} · ${yue}`;
}

/** t() with {name} placeholders filled in. */
export function tf(key: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), t(key));
}

/** Bilingual parts, so a layout can show the secondary label smaller. */
export function tParts(key: string): { primary: string; secondary?: string } {
  const s = settings.effective();
  const mode = s.schoolMode ? 'en' : s.language;
  if (mode === 'en') return { primary: applyVocabulary(tr(key, 'en')) };
  if (mode === 'yue') return { primary: tr(key, 'yue') };
  return { primary: applyVocabulary(tr(key, 'en')), secondary: tr(key, 'yue') };
}

export function hasKey(key: string): boolean {
  return key in S;
}

Object.assign(S, phone()?.copy);
export const allKeys = Object.keys(S);
