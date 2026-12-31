// Settings, explanations, quick entries, motion, shine and the accessibility tools. The lists here
// are written by hand on purpose: taking a feature away has to turn one of them red.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, html } from 'lit';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { settings, defaults, sanitize } from '../src/settings';
import { settingsView, provenance, helpKey } from '../src/views/settings';
import { ITEMS, SECTIONS, resetItem, isChanged } from '../src/views/settings-items';
import { quickAddress, saveAddress } from '../src/views/quick';
import { errorView } from '../src/load';
import { ApiError } from '../src/api';
import { helpView } from '../src/views/help';
import { confusionView } from '../src/views/confusion';
import { KINDS, DEFAULT_MOTION, kindPrefs, motionVars, parseMotion, exportMotion, sanitizeMotion } from '../src/motion-model';
import { motionView, tune, useProfile, saveOwnProfile, stoppedBy } from '../src/views/motion';
import { applyTheme } from '../src/theme';
import { accessButton, openAccess, setAccessButton, readable } from '../src/a11y';
import { discardText } from '../src/discard';
import { readDish } from '../src/dimsum';
import { hasKey, tr } from '../src/i18n';
import { buildCommands } from '../src/commands';

const EXTRA_ROWS = ['studio', 'locksLink', 'drumroll', 'narratorTest'];
const ROWS = [
  'api', 'test', 'demo', 'look', 'theme', 'colour', 'layoutStart', 'editor', 'extensions', 'density', 'textSize', 'motion', 'motionSpeed', 'motionEach', 'shine',
  'language', 'funnyEn', 'funnyYue', 'dialogEmoji', 'documentLabel', 'wording',
  'aid-focus', 'aid-lowStimulation', 'aid-timeAwareness', 'aid-oneThing', 'aid-momentum', 'contrast', 'ring', 'targets', 'accessBtn',
  'copies-retry', 'gh-sync-private', 'gh-sync-ask', 'gh-sync-open', 'ci', 'storage-open', 'storage-upload', 'storage-lock-all', 'sounds', 'narration', 'voiceEn', 'voiceYue', 'rate', 'pitch', 'zone', 'clock', 'schedules', 'school', 'appName', 'autoUpdate', 'tidy', 'tidyHours', 'tidyQuiet', 'tour', 'dimSum', 'backup', 'resetAll', 'words',
];

const source = (path: string) => readFileSync(join(__dirname, '..', 'src', path), 'utf8');
const mount = (view: unknown) => {
  const el = document.createElement('div');
  document.body.append(el);
  render(view as ReturnType<typeof html>, el);
  return el;
};

beforeEach(() => {
  [...document.body.children].filter((c) => c.className !== 'toast-host').forEach((c) => c.remove());
  settings.set({ ...defaults });
});

describe('settings rows', () => {
  it('has exactly the listed rows, each with help, an explanation and a source line in both languages', () => {
    expect(ITEMS.map((i) => i.id).sort()).toEqual([...ROWS, ...EXTRA_ROWS].sort());
    for (const i of ITEMS) {
      const help = helpKey(i);
      expect(help, `${i.id} has no one-line help`).toBeTruthy();
      expect(hasKey(`x.${i.id}`), `${i.id} has no explanation`).toBe(true);
      expect(tr(`x.${i.id}`, 'en').length).toBeGreaterThan(tr(help!, 'en').length / 2);
      expect(tr(`x.${i.id}`, 'yue')).not.toBe(tr(`x.${i.id}`, 'en'));
      expect(provenance(i, settings.get()).length).toBeGreaterThan(10);
    }
  });

  it('shows one section at a time with that section marked', () => {
    location.hash = '#/settings/appearance';
    const el = mount(settingsView(['appearance'], () => {}));
    expect(el.querySelectorAll('.settings-panel')).toHaveLength(1);
    expect(el.querySelector('.settings-nav [aria-current="page"]')?.getAttribute('href')).toBe('#/settings/appearance');
    expect(el.querySelectorAll('.settings-nav a')).toHaveLength(SECTIONS.length);
    expect(el.querySelector('.spick summary')).toBeTruthy();
  });

  it('offers undo only on a changed row, and undo restores the shipped value', () => {
    let el = mount(settingsView(['appearance'], () => {}));
    expect(el.querySelector('#setting-density .setting-undo button')).toBeNull();
    settings.set({ density: 'compact' });
    el = mount(settingsView(['appearance'], () => {}));
    el.querySelector<HTMLButtonElement>('#setting-density .setting-undo button')!.click();
    expect(settings.get().density).toBe('comfortable');
  });

  it('opens the explanation from the info button and names the shipped value', () => {
    settings.set({ theme: 'dark' });
    const el = document.createElement('div');
    const draw = () => render(settingsView(['appearance'], draw), el);
    draw();
    el.querySelector<HTMLButtonElement>('#setting-theme .explain-btn')!.click();
    expect(el.querySelector('#explain-theme .from')?.textContent).toContain('Follow the system');
  });

  it('turns the shine off and back through its own row', () => {
    const item = ITEMS.find((i) => i.id === 'shine')!;
    item.flip!.set(false);
    expect(motionVars(settings.get().motion).off).toContain('shine');
    expect(isChanged(item, settings.get())).toBe(true);
    resetItem(item);
    expect(motionVars(settings.get().motion).off).not.toContain('shine');
  });
});

describe('quick entries beside a pointer to Settings', () => {
  const unreachable = () => errorView(new ApiError('no answer', 0, 'x'), () => {});
  it.each([['the node error', unreachable], ['Help', helpView], ['the confusion page', confusionView]])('%s carries the address entry', (_name, view) => {
    expect(mount(view()).querySelector('form[data-quick="apiBase"] input')).toBeTruthy();
  });

  it('has no other message that sends the person to Settings without one', () => {
    const files: string[] = [];
    const walk = (dir: string) => readdirSync(dir).forEach((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : files.push(join(dir, f))));
    walk(join(__dirname, '..', 'src', 'views'));
    files.push(join(__dirname, '..', 'src', 'load.ts'));
    const pointing = files.filter((f) => /(in|to) Settings[,.]/.test(readFileSync(f, 'utf8'))).map((f) => f.split(/[\\/]/).pop()).sort();
    expect(pointing.filter((f) => f !== 'quick.ts')).toEqual([]);
  });

  it('writes the same stored value as the Settings row and refuses a bad one', () => {
    expect(saveAddress('ftp://nope')).toBe(false);
    expect(settings.get().apiBase).toBe('');
    expect(saveAddress(' https://seed.example ')).toBe(true);
    expect(settings.get().apiBase).toBe('https://seed.example');
    expect(ITEMS.find((i) => i.id === 'api')!.keys).toEqual(['apiBase']);
    expect(mount(quickAddress()).querySelector('input')!.value).toBe('https://seed.example');
  });
});

describe('motion', () => {
  it('lists every kind, each tied to a rule in the stylesheet that switches it off', () => {
    expect([...KINDS]).toEqual(['page', 'list', 'cards', 'dialogs', 'menus', 'sheets', 'tooltips', 'toasts', 'switches', 'tabs', 'charts', 'progress', 'pulses', 'hover', 'shine', 'result', 'open', 'glide', 'counts', 'graph', 'travel', 'reveal']);
    const css = source('styles/modern.css');
    for (const k of KINDS) {
      expect(css, k).toContain(`[data-m-off~="${k}"]`);
      expect(css, k).toContain(`--m-${k}-dur`);
      expect(hasKey(`motion.kind.${k}`) && hasKey(`motion.kind.${k}.help`), k).toBe(true);
    }
    expect(mount(motionView(() => {})).querySelectorAll('.motion-kinds button')).toHaveLength(KINDS.length);
  });

  it('applies a change to the page at once and survives a reload', () => {
    tune('page', { duration: 500, on: false });
    applyTheme(settings.get());
    expect(document.documentElement.style.getPropertyValue('--m-page-dur')).toBe('500ms');
    expect(document.documentElement.dataset.mOff).toBe('page');
    const stored = sanitize(JSON.parse(localStorage.getItem('material-radicle.settings.v1')!));
    expect(kindPrefs(stored.motion, 'page').duration).toBe(500);
  });

  it('saves a profile, goes back to it, and imports only a valid file', () => {
    tune('cards', { duration: 900 });
    expect(saveOwnProfile('Slow')).toBe(true);
    expect(saveOwnProfile('calm')).toBe(false);
    useProfile('standard');
    expect(kindPrefs(settings.get().motion, 'cards').duration).toBe(260);
    useProfile('Slow');
    expect(kindPrefs(settings.get().motion, 'cards').duration).toBe(900);
    expect(parseMotion(exportMotion(settings.get().motion))?.saved[0].name).toBe('Slow');
    expect(parseMotion('{"nope":1}')).toBeNull();
    expect(sanitizeMotion({ kinds: { page: { duration: 1e9, curve: [9, 9, 9, 9] } } }).kinds.page).toMatchObject({ duration: 6000, curve: [1, 2, 1, 2] });
  });

  it('says when something else is holding everything still', () => {
    expect(stoppedBy()).toBeUndefined();
    settings.set({ reducedMotion: 'on' });
    expect(stoppedBy()).toBe('motion.stop.app');
    settings.set({ reducedMotion: 'system', motion: { ...DEFAULT_MOTION, on: false } });
    applyTheme(settings.get());
    expect(document.documentElement.dataset.motion).toBe('reduced');
  });
});

describe('important button shine', () => {
  // One main action per view. A new entry here is a decision, not an accident.
  const MAIN: Record<string, number> = {
    'companion/index.ts': 1, 'dock.ts': 1, 'onboarding.ts': 1, 'setup.ts': 1, 'steps-progress.ts': 1, 'views/account-forms.ts': 2, 'views/accounts.ts': 1, 'views/backup.ts': 2,
    'views/ci.ts': 2, 'views/connect-docker.ts': 2, 'views/connect.ts': 1, 'views/extensions.ts': 1, 'views/git.ts': 3, 'views/git/changes.ts': 1, 'views/git/conflicts.ts': 1,
    'views/git/new.ts': 2, 'views/git/share.ts': 1, 'views/github-sync/view.ts': 1, 'views/github/code.ts': 1, 'views/github/dashboard.ts': 1, 'views/github/pull.ts': 1, 'views/home.ts': 1,
    'views/host-result.ts': 2, 'views/node/identity.ts': 1, 'views/node/lookup.ts': 1, 'views/node/restart.ts': 1, 'views/repo/comments.ts': 1, 'views/repo/issue.ts': 1, 'views/repo/lists.ts': 1, 'views/repo/other.ts': 3,
    'views/repo/patch-merge.ts': 1, 'views/repo/settings-page.ts': 1, 'views/repos.ts': 1, 'views/storage/view.ts': 1, 'views/tools/api/view.ts': 1, 'views/tools/base64.ts': 1, 'views/tools/converter.ts': 1,
    'views/tools/installer-builder.ts': 1, 'views/tools/json.ts': 1, 'views/tools/models/view.ts': 1, 'views/tools/new-test-machine.ts': 1, 'views/tools/quick-pack.ts': 1, 'views/tools/servers.ts': 1, 'views/tools/types.ts': 1,
    'views/updates.ts': 1,
  };
  it('is carried by exactly the listed buttons', () => {
    const found: Record<string, number> = {};
    const walk = (dir: string) => readdirSync(join(__dirname, '..', 'src', dir)).forEach((f) => {
      const path = dir ? `${dir}/${f}` : f;
      if (statSync(join(__dirname, '..', 'src', path)).isDirectory()) walk(path);
      else if (path.endsWith('.ts')) { const n = source(path).match(/important: true/g)?.length; if (n) found[path] = n; }
    });
    walk('');
    expect(found).toEqual(MAIN);
  });
  it('lights the button enough to see and leaves its label easy to read', () => {
    const tokens = source('styles/material-tokens.css');
    const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const alpha = [...tokens.matchAll(/--sheen: rgb\(255 255 255 \/ (\.\d+)\)/g)].map((m) => Number(m[1]));
    const lit = (c: number[], a: number) => c.map((v) => v * (1 - a) + 255 * a);
    expect(alpha.length).toBe(2);
    expect(ratio(lit([11, 87, 208], alpha[0]), [255, 255, 255])).toBeGreaterThan(4.5);
    expect(ratio(lit([168, 199, 250], alpha[1]), lit([6, 46, 111], alpha[1]))).toBeGreaterThan(4.5);
    expect(source('styles/material.css')).toContain('var(--sheen-rim)');
  });
  it('breathes, sheens and stops for reduced motion and on a disabled button', () => {
    const css = source('styles/modern.css');
    expect(css).toContain('animation: glow calc(var(--m-shine-dur) * .72');
    expect(css).toContain('var(--m-shine-dur, 3600ms)');
    expect(css).toContain('.shine[disabled] { animation: none; }');
    expect(css).toContain(':root[data-motion="reduced"] .shine, :root[data-motion="reduced"] .shine::after { animation: none !important; }');
  });
});

describe('accessibility tools', () => {
  it('has a title bar button that is in the shell and opens every tool', () => {
    expect(source('shell.ts')).toContain('${accessButton()}');
    mount(accessButton()).querySelector('button')!.click();
    const panel = document.querySelector('.sheet.access')!;
    for (const text of ['Text size', 'More contrast', 'Strong focus ring', 'Larger targets', 'Reduce motion', 'Read this page aloud', 'Keyboard shortcuts', 'Reset all', 'Hide accessibility button']) {
      expect(panel.innerHTML, text).toContain(text);
    }
    panel.querySelector<HTMLButtonElement>('.sheet-close')!.click();
  });

  it('hides the button only after an explicit yes, with Cancel in focus', async () => {
    const cancelled = setAccessButton(false);
    const cancel = document.querySelector<HTMLButtonElement>('.access-confirm [autofocus]')!;
    expect(cancel.textContent?.trim()).toBe('Cancel');
    cancel.click();
    await cancelled;
    expect(settings.get().accessButton).toBe(true);
    const yes = setAccessButton(false);
    document.querySelector<HTMLButtonElement>('.access-confirm [data-hide]')!.click();
    await yes;
    expect(settings.get().accessButton).toBe(false);
    expect(mount(accessButton()).querySelector('button')).toBeNull();
    await setAccessButton(true);
    expect(settings.get().accessButton).toBe(true);
  });

  it('marks the page for contrast, ring and larger targets', () => {
    applyTheme({ ...defaults, contrast: true, strongFocus: true, largeTargets: true });
    const root = document.documentElement;
    expect([root.dataset.contrast, root.dataset.ring, root.dataset.targets]).toEqual(['more', 'strong', 'large']);
    for (const sel of ['[data-contrast="more"]', '[data-ring="strong"]', '[data-targets="large"]']) expect(source('styles/modern.css')).toContain(sel);
  });

  it('never reads typed, coded or secret text', () => {
    const el = mount(html`<main><h1>Title</h1><p>Plain words</p><p><code>private key</code></p><pre>secret</pre><p data-secret>hidden</p><input value="typed"></main>`);
    expect(readable(el)).toEqual(['Title', 'Plain words']);
  });

  it('is in the command list with the motion page', () => {
    const ids = buildCommands().map((c) => c.id);
    for (const id of ['action:accessibility', 'action:motion-editor', 'setting:accessBtn', 'setting:shine', 'flip:contrast']) expect(ids).toContain(id);
    expect(openAccess).toBeTypeOf('function');
  });
});

describe('dim sum surprise', () => {
  it('reads the catalogue record instead of printing an object', () => {
    expect(readDish({ name: { en: 'Har Gow', zhHant: '蝦餃' }, image: { path: 'images/hk-dish-0001-har-gow.png' } })).toEqual({ en: 'Har Gow', yue: '蝦餃', image: 'https://github.com/Ding-Ding-Projects/dim-sum-photos/releases/download/catalog-v1/hk-dish-0001-har-gow.png' });
    expect(readDish({ name: {} })).toBeNull();
  });
});

describe('discarded text', () => {
  it('can be brought back from the message', () => {
    vi.useFakeTimers();
    const fields = { title: 'half written', description: '' };
    discardText(fields, 'new issue', () => {});
    expect(fields.title).toBe('');
    document.querySelector<HTMLButtonElement>('.toast-action')!.click();
    expect(fields.title).toBe('half written');
    vi.useRealTimers();
  });
});

describe('the Material tokens', () => {
  it('are the same in the stylesheet and in the scheme for the shipped blue', async () => {
    const { schemeFor, GOOGLE_BLUE } = await import('../src/theme');
    const { defaults } = await import('../src/settings');
    expect(defaults.seedColor).toBe(GOOGLE_BLUE);
    const css = (await import('node:fs')).readFileSync((await import('node:path')).join(__dirname, '..', 'src', 'styles', 'material-tokens.css'), 'utf8').split('/* Where the roles go. */')[0];
    const [light, dark] = css.split(':root[data-dark="true"]').map((b) => Object.fromEntries([...b.matchAll(/--md-sys-color-([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1].replace(/-(\w)/g, (_, c) => c.toUpperCase()), m[2]])));
    expect(schemeFor(GOOGLE_BLUE, false)).toEqual(light);
    expect(schemeFor(GOOGLE_BLUE, true)).toEqual({ ...light, ...dark });
  });
});
