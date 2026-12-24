// The feature checklist in docs/FEATURES.md, read once for every page that shows it.
import { readFileSync } from 'node:fs';

export function readFeatures(file) {
  const features = readFileSync(file, 'utf8').split('\n').filter((l) => /^\| `/.test(l)).map((l) => {
    const [, id, area, state, , name] = l.split('|').map((c) => c.trim());
    return { id: id.replace(/`/g, ''), area, state, name: name.replace(/\b([Aa])n repository/g, '$1 repository').replace(/^\w/, (c) => c.toUpperCase()) };
  });
  if (!features.length) throw new Error('No features found in docs/FEATURES.md');
  return { features, areas: [...new Set(features.map((f) => f.area))], done: features.filter((f) => f.state === 'done').length };
}

export const AREA_YUE = { Identity: '身分', Repositories: '倉庫', Network: '網絡', Issues: '議題', Patches: '補丁', Collaboration: '協作', Browse: '瀏覽', Git: 'Git', Hosts: '主機', Tools: '工具', 'GitHub sync': 'GitHub 同步', Storage: '儲存' };
