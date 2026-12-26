// Finds code editors on this computer and opens workspace folders and exported files in them.
// Programs are started with an argument list, never through a shell.
import { spawn as nodeSpawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';

export const DEFAULT_ARGS = '{folder} --goto {file}:{line}';

const KNOWN = [
  { id: 'vscode', name: 'Visual Studio Code', win: ['Microsoft VS Code', 'Code.exe'], mac: 'Visual Studio Code', unix: 'code' },
  { id: 'vscode-insiders', name: 'Visual Studio Code Insiders', win: ['Microsoft VS Code Insiders', 'Code - Insiders.exe'], mac: 'Visual Studio Code - Insiders', unix: 'code-insiders' },
  { id: 'vscodium', name: 'VSCodium', win: ['VSCodium', 'VSCodium.exe'], mac: 'VSCodium', unix: 'codium' },
];

/** Where each known editor may be: the usual install folders, then the folders on PATH. */
export function candidates(env, platform) {
  const path = (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean);
  return KNOWN.map((k) => {
    const places = [];
    if (platform === 'win32') {
      for (const root of [env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs'), env.ProgramFiles, env['ProgramFiles(x86)']].filter(Boolean)) places.push(join(root, ...k.win));
      // PATH holds the editor's bin folder, whose script cannot be run without a shell; the program sits above it.
      for (const p of path) places.push(join(dirname(p), k.win[1]), join(p, k.win[1]));
    } else {
      if (platform === 'darwin') places.push(`/Applications/${k.mac}.app/Contents/Resources/app/bin/${k.unix}`);
      for (const p of path) places.push(join(p, k.unix));
    }
    return { id: k.id, name: k.name, places };
  });
}

export function createEditors({ file, exportDir, workspace, isInside, env = process.env, platform = process.platform, exists = existsSync, spawn = nodeSpawn }) {
  const read = () => {
    try {
      const s = JSON.parse(readFileSync(file, 'utf8'));
      return { custom: Array.isArray(s.custom) ? s.custom.filter((c) => c && isAbsolute(String(c.program))) : [], chosen: String(s.chosen ?? '') };
    } catch { return { custom: [], chosen: '' }; }
  };
  const write = (s) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(s, null, 2)); };

  function all() {
    const found = [];
    for (const k of candidates(env, platform)) {
      const program = k.places.find((p) => exists(p));
      if (program) found.push({ id: k.id, name: k.name, program, args: DEFAULT_ARGS });
    }
    return [...found, ...read().custom.filter((c) => exists(c.program))];
  }

  const list = () => {
    const editors = all();
    const chosen = read().chosen;
    return { editors, chosen: editors.some((e) => e.id === chosen) ? chosen : editors[0]?.id ?? '' };
  };

  function choose(id) {
    if (!all().some((e) => e.id === id)) return { ok: false, message: 'That editor is not on this computer.' };
    write({ ...read(), chosen: id });
    return { ok: true };
  }

  /** `program` comes from a file dialog the main process opened, never from the page. */
  function add(program, args = DEFAULT_ARGS) {
    if (!isAbsolute(program) || !exists(program)) return { ok: false, message: 'That program was not found.' };
    if (typeof args !== 'string' || args.length > 500 || /[\0\r\n]/.test(args)) return { ok: false, message: 'The arguments are not usable.' };
    const s = read();
    const id = `custom:${program}`;
    write({ custom: [...s.custom.filter((c) => c.id !== id), { id, name: program.split(/[\\/]/).pop(), program, args: args || DEFAULT_ARGS }], chosen: id });
    return { ok: true };
  }

  function argsFor(editor, folder, target, line) {
    const words = editor.args.split(' ').filter(Boolean);
    // Without a file, the words that only make sense for one are left out.
    const kept = target ? words : words.filter((w, i) => !w.includes('{file}') && !(w.startsWith('-') && words[i + 1]?.includes('{file}')));
    return kept.map((w) => w.replaceAll('{folder}', () => folder).replaceAll('{file}', () => target ?? '').replaceAll('{line}', () => String(line)));
  }

  function launch(folder, target, line) {
    const { editors, chosen } = list();
    const editor = editors.find((e) => e.id === chosen);
    if (!editor) return Promise.resolve({ ok: false, message: 'No code editor was found on this computer. Install Visual Studio Code, or add your editor in Settings.' });
    return new Promise((done) => {
      const child = spawn(editor.program, argsFor(editor, folder, target, line), { shell: false, detached: true, stdio: 'ignore' });
      child.once('error', (e) => done({ ok: false, message: `${editor.name} did not start: ${e.message}` }));
      child.once('spawn', () => { child.unref(); done({ ok: true, message: `Opened in ${editor.name}.` }); });
    });
  }

  /** Opens a folder or a file of the workspace, or of `root` when the copies are kept there. */
  function open({ path = '', line = 1 } = {}, root = workspace) {
    const full = resolve(root, String(path));
    if (String(path).includes('\0') || !isInside(root, full, true) || !exists(full)) return Promise.resolve({ ok: false, message: 'That is not a folder or file in the workspace.' });
    const n = Number.isInteger(line) && line > 0 ? line : 1;
    return statSync(full).isDirectory() ? launch(full, null, n) : launch(dirname(full), full, n);
  }

  /** Writes an export into the app's own export folder and opens it. */
  async function openExport({ name, text } = {}) {
    if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,120}\.(md|csv|json|html|svg|txt)$/.test(String(name)) || typeof text !== 'string' || text.length > 20_000_000) return { ok: false, message: 'That export cannot be saved.' };
    mkdirSync(exportDir, { recursive: true });
    const target = join(exportDir, name);
    writeFileSync(target, text);
    const r = await launch(exportDir, target, 1);
    return r.ok ? r : { ok: false, message: `${r.message} The file was saved as ${target}.` };
  }

  return { list, choose, add, open, openExport };
}
