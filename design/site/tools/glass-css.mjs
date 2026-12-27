// canvas/glass.css: the app's glass tokens, moved from :root to .mr, and the website's rules on top.
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
export const glassCss = () => '/* Made by design/site/tools/build-boards.mjs from ui/src/styles/glass-tokens.css and source/glass.css. */\n'
  + read('../../../ui/src/styles/glass-tokens.css').replace(/\/\*[\s\S]*?\*\//g, '').replaceAll(':root[data-dark="true"]', '.mr.dark').replaceAll(':root', '.mr').replaceAll('vmax', 'vw').trim()
  + '\n' + read('../source/glass.css');
