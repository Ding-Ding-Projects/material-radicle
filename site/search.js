// Search on the documentation and features pages. Plain words by default. A regular expression runs
// in a background worker that is stopped after half a second, so a slow pattern cannot freeze the page.
(function () {
  const box = document.querySelector('[data-search]');
  const target = document.getElementById('results');
  if (!box || !target) return;
  const input = box.querySelector('input[type="search"]');
  const toggle = box.querySelector('[data-regex]');
  const builder = box.querySelector('.builder');
  const status = box.querySelector('.status');
  const idle = status.innerHTML;
  const features = target.dataset.mode !== 'all';
  const noun = target.dataset.noun || 'feature';
  const LIMIT = 500;
  let regex = false, run = 0, index = null;
  const chosen = { state: '', area: '' };

  const flags = () => [...box.querySelectorAll('[data-flag]:checked')].map((c) => c.dataset.flag).join('');

  function matchRegex(pattern, texts) {
    return new Promise((done) => {
      let worker;
      try { worker = new Worker(new URL('search-worker.js', new URL(target.dataset.index, location.href))); }
      catch { done({ error: UNAVAILABLE }); return; }
      const finish = (answer) => { clearTimeout(timer); worker.terminate(); done(answer); };
      const timer = setTimeout(() => finish({ error: ERRORS.slow }), LIMIT);
      worker.onmessage = (e) => finish(e.data.error ? { error: ERRORS[e.data.error] } : e.data);
      worker.onerror = () => finish({ error: UNAVAILABLE });
      worker.postMessage({ pattern, flags: flags(), texts });
    });
  }

  /** Which of the texts match, or a message saying why none could be tried. */
  async function match(query, texts) {
    if (!regex) {
      const words = query.toLowerCase().split(/\s+/);
      return { hits: texts.map((s) => words.every((w) => s.toLowerCase().includes(w))) };
    }
    return matchRegex(query, texts);
  }

  /** The same words in English and written Cantonese; the style sheet shows one or both. */
  const both = (en, yue) => [['en', en], ['yue', yue]].map(([lang, text]) => {
    const span = document.createElement('span');
    span.className = `l-${lang}`;
    if (lang === 'yue') span.lang = 'yue-Hant-HK';
    span.textContent = text;
    return span;
  });
  /** `words` is [English, Cantonese], or null for the line the page was built with. */
  const say = (words, bad) => {
    status.classList.toggle('bad', !!bad);
    if (words === null) status.innerHTML = idle; else status.replaceChildren(...both(...words));
  };
  const NOUNS = { feature: '個功能', setting: '個設定', result: '個結果' };
  const count = (n, noun) => (n === 0
    ? ['Nothing matches. Try fewer words.', '搵唔到。試下打少幾個字。']
    : [`${n} ${noun}${n === 1 ? ' matches' : 's match'}.`, `有 ${n} ${NOUNS[noun]}啱。`]);
  const UNAVAILABLE = ['Regular expressions are not available here. Plain words still work.', '呢度用唔到正則表達式。打普通字仍然得。'];
  const ERRORS = {
    slow: ['That pattern took too long and was stopped. Try a simpler one.', '呢個 pattern 行太耐，停咗。試個簡單啲嘅。'],
    unfinished: ['This pattern is not finished yet.', '呢個 pattern 仲未打完。'],
  };

  async function update() {
    const mine = ++run;
    const query = input.value.trim();
    if (features) return showFeatures(mine, query);
    if (!query) { target.hidden = true; target.replaceChildren(); say(null); return; }
    index ??= await fetch(target.dataset.index).then((r) => r.json()).catch(() => null);
    if (mine !== run) return;
    if (!index) { say(['The search list could not be loaded. Reload the page to try again.', '讀唔到搜尋清單。重新載入呢頁再試。'], true); return; }
    const answer = await match(query, index.map((e) => `${e.title} ${e.title_yue ?? ''} ${e.where} ${e.where_yue} ${e.text} ${e.more ?? ''}`));
    if (mine !== run) return;
    if (answer.error) { target.hidden = true; say(answer.error, true); return; }
    const found = index.filter((_, i) => answer.hits[i]);
    const inTitle = (e) => (answerTitle(e, query) ? 0 : 1);
    found.sort((a, b) => inTitle(a) - inTitle(b));
    target.hidden = !found.length;
    target.replaceChildren(...found.slice(0, 12).map((e) => {
      const a = document.createElement('a');
      a.href = target.dataset.root + e.url;
      const strong = document.createElement('strong'), span = document.createElement('span');
      strong.append(...both(e.title, e.title_yue ?? e.title));
      span.append(...both(`${e.where}. `, `${e.where_yue}。`), excerpt(e.text, query));
      a.append(strong, span);
      return a;
    }));
    say(found.length > 12 ? [`${found.length} results match. The first 12 are shown.`, `有 ${found.length} 個結果啱，顯示頭 12 個。`] : count(found.length, 'result'));
  }
  const answerTitle = (e, query) => !regex && query.toLowerCase().split(/\s+/).every((w) => e.title.toLowerCase().includes(w));
  function excerpt(text, query) {
    const at = regex ? 0 : Math.max(0, text.toLowerCase().indexOf(query.toLowerCase().split(/\s+/)[0]) - 40);
    return `${at ? '... ' : ''}${text.slice(at, at + 130)}${text.length > at + 130 ? ' ...' : ''}`;
  }

  async function showFeatures(mine, query) {
    const rows = [...target.querySelectorAll('li[data-text]')];
    let hits = rows.map(() => true);
    if (query) {
      const answer = await match(query, rows.map((r) => r.dataset.text));
      if (mine !== run) return;
      if (answer.error) { say(answer.error, true); return; }
      hits = answer.hits;
    }
    let shown = 0;
    rows.forEach((r, i) => {
      const fits = hits[i] && (!chosen.state || r.dataset.state === chosen.state) && (!chosen.area || r.closest('[data-area]').dataset.area === chosen.area);
      r.hidden = !fits;
      shown += fits;
    });
    for (const section of target.querySelectorAll('[data-area]')) section.hidden = !section.querySelector('li:not([hidden])');
    target.querySelector('.none').hidden = shown > 0;
    say(query || chosen.state || chosen.area ? count(shown, noun) : null);
  }

  input.addEventListener('input', update);
  toggle.addEventListener('click', () => {
    regex = !regex;
    toggle.setAttribute('aria-pressed', String(regex));
    builder.hidden = !regex;
    box.classList.toggle('rx', regex);
    update();
  });
  for (const flag of box.querySelectorAll('[data-flag]')) flag.addEventListener('change', update);
  for (const piece of box.querySelectorAll('[data-piece]')) piece.addEventListener('click', () => {
    const at = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? at;
    input.value = (input.value.slice(0, at) + piece.dataset.piece + input.value.slice(end)).slice(0, 200);
    input.focus();
    input.setSelectionRange(at + piece.dataset.piece.length, at + piece.dataset.piece.length);
    update();
  });
  for (const key of ['state', 'area']) for (const chip of document.querySelectorAll(`.chip[data-${key}]`)) chip.addEventListener('click', () => {
    chosen[key] = key === 'area' && chosen.area === chip.dataset.area ? '' : chip.dataset[key];
    for (const other of document.querySelectorAll(`.chip[data-${key}]`)) other.setAttribute('aria-pressed', String(other.dataset[key] === chosen[key]));
    update();
  });
  document.querySelector('[data-reset]')?.addEventListener('click', () => {
    input.value = '';
    chosen.state = chosen.area = '';
    for (const chip of document.querySelectorAll('.chip[data-state], .chip[data-area]')) chip.setAttribute('aria-pressed', String(chip.dataset.state === ''));
    update();
  });
})();
