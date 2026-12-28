// canvas/material.css: the app's Material tokens, moved from :root to .mr, and the website's rules on top.
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
export const materialCss = () => '/* Made by design/site/tools/build-boards.mjs from ui/src/styles/material-tokens.css and source/material.css. */\n'
  + read('../../../ui/src/styles/material-tokens.css').replace(/\/\*[\s\S]*?\*\//g, '').replaceAll(':root[data-dark="true"]', '.mr.dark').replaceAll(':root', '.mr').trim()
  + '\n' + read('../source/material.css');
