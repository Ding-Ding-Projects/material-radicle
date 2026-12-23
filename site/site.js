// Landing page: plain look switch, language modes and the dim sum surprise. Choices persist.
(function () {
  const T = {
    'nav.features': ['Features', '功能'], 'nav.download': ['Download', '下載'], 'nav.host': ['Docker host', 'Docker 主機'], 'nav.try': ['Try it', '試用'],
    'look.plain': ['Plain look', '樸素外觀'], 'hero.title': ['Peer-to-peer code, in Material Design 3.', '點對點寫程式，Material Design 3 版。'],
    'hero.lead': ['A Material Design 3 client for Radicle. Run it in a browser, as a Docker host with a real Radicle node, as a bootable appliance, or as a desktop app.', 'Radicle 嘅 Material Design 3 用戶端。可以喺瀏覽器、Docker 主機、開機映像或者桌面程式度用。'],
    'cta.download': ['Download for Windows', 'Windows 下載'], 'cta.host': ['Run the Docker host', '開 Docker 主機'], 'cta.try': ['Try it with demo data', '用示範資料試下'],
    'features.title': ["Radicle's features, plus more", 'Radicle 嘅功能，仲有更多'], 'features.status': ["82 of 85 features pass a live test against real nodes; 3 are still being finished. The full list is in the repository's feature checklist.", '85 個功能入面有 82 個喺真節點上通過咗實測，仲有 3 個做緊。完整清單喺倉庫嘅功能清單。'], 'host.ports': ['Port 8080 is the app in your browser. Port 8776 lets other Radicle nodes connect to yours; leave it out to keep the node private.', '8080 埠係瀏覽器用嘅 app。8776 埠俾其他 Radicle 節點連入嚟；唔開就保持私人。'], 'download.title': ['Download', '下載'], 'host.title': ['Docker host', 'Docker 主機'],
    'host.lead': ['One command starts a real Radicle node, radicle-httpd and the app. Open port 8080 in a browser.', '一句指令就開到真 Radicle 節點、radicle-httpd 同程式。用瀏覽器開 8080。'],
    'f1.t': ['Every repository', '所有倉庫'], 'f1.d': ['Source, files, commits, diffs, issues, patches, reviews and peers.', '原始碼、檔案、提交、差異、議題、補丁、審閱同同伴。'],
    'f2.t': ['Full Git in the app', '程式內完整 Git'], 'f2.d': ['Stage, commit, branches, graph, merge, rebase, stash, tags, blame and push to Radicle.', '暫存、提交、分支、圖、合併、變基、暫藏、標籤、追溯同推送去 Radicle。'],
    'f3.t': ['Cheap LFS', 'Cheap LFS'], 'f3.d': ['Large files kept outside Git with small pointers, restored only when the checksum matches.', '大檔案放喺 Git 外面，只留細指標，核對啱先還原。'],
    'f4.t': ['The real Radicle network', '真正嘅 Radicle 網絡'], 'f4.d': ['The Docker host and the appliance run a real Radicle node with radicle-httpd.', 'Docker 主機同開機映像都行真 Radicle 節點同 radicle-httpd。'],
    'f5.t': ['Three languages', '三種語言'], 'f5.d': ['English, Hong Kong Cantonese, or both, with playfulness from 1 to 5.', '英文、廣東話或者雙語，搞笑程度 1 到 5。'],
    'f6.t': ['Plain look', '樸素外觀'], 'f6.d': ['One switch to stock controls that keeps every feature and saves memory.', '一個掣轉做系統原生控制項，功能照用，慳記憶體。'],
  };
  const KEY = 'material-radicle-site';
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  const plain = document.getElementById('plain-toggle');
  const lang = document.getElementById('lang');
  lang.options = [{ value: 'en', label: 'English' }, { value: 'yue', label: '廣東話' }, { value: 'both', label: 'Both · 雙語' }];
  function apply() {
    document.getElementById('plain-look').disabled = !saved.plain;
    lang.toggleAttribute('plain', !!saved.plain);
    document.getElementById('modern-look').disabled = !!saved.plain;
    plain.checked = !!saved.plain;
    lang.value = saved.lang || 'en';
    document.documentElement.lang = saved.lang === 'yue' ? 'yue-Hant-HK' : 'en';
    for (const el of document.querySelectorAll('[data-t]')) {
      const v = T[el.dataset.t]; if (!v) continue;
      el.textContent = saved.lang === 'yue' ? v[1] : saved.lang === 'both' ? `${v[0]} · ${v[1]}` : v[0];
    }
  }
  plain.addEventListener('change', () => { saved.plain = plain.checked; localStorage.setItem(KEY, JSON.stringify(saved)); apply(); });
  lang.addEventListener('change', () => { saved.lang = lang.value; localStorage.setItem(KEY, JSON.stringify(saved)); apply(); });
  apply();
  if (Math.random() < 0.1) {
    const dishes = [['Har gow', '蝦餃'], ['Siu mai', '燒賣'], ['Char siu bao', '叉燒包'], ['Egg tart', '蛋撻'], ['Cheung fun', '腸粉']];
    const d = dishes[Math.floor(Math.random() * dishes.length)];
    const el = document.createElement('aside'); el.className = 'dim-sum'; el.setAttribute('role', 'status'); el.textContent = `${d[0]} ${d[1]}`;
    document.body.append(el); setTimeout(() => el.remove(), 6000);
  }
})();

// Point the download button at the exact installer of the newest desktop release, with its version.
// The releases page stays as the fallback when the GitHub API does not answer.
(async () => {
  try {
    const r = await fetch('https://api.github.com/repos/Ding-Ding-Projects/material-radicle/releases?per_page=20', { headers: { accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    const rel = (await r.json()).find((x) => /^desktop-/.test(x.tag_name) && !x.draft);
    const asset = rel?.assets?.find((a) => /^Material-Radicle-[\d.]+-Setup\.exe$/.test(a.name));
    if (!asset) return;
    const a = document.getElementById('dl-main');
    a.href = asset.browser_download_url;
    const v = asset.name.match(/Material-Radicle-([\d.]+)-Setup/)[1];
    document.getElementById('dl-version').textContent = ` ${v} · ${new Date(rel.published_at).toLocaleDateString()}`;
  } catch { /* keep the releases page link */ }
})();
