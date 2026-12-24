// Moves the "How a patch travels" illustration between its steps.
(function () {
  const root = document.getElementById('guide');
  const { steps, labels, words, alt, shots } = JSON.parse(document.getElementById('guide-data').textContent);
  const $ = (s) => root.querySelector(s);
  const names = ['Alice', 'Bo', 'Chen'];
  let at = 0, away = false, timer = null;

  function draw() {
    const step = steps[at], gone = away ? step.away ?? {} : {};
    const has = gone.has ?? step.has, hop = gone.hop ?? step.hop;
    $('[data-count]').innerHTML = step.count;
    $('[data-title]').innerHTML = gone.t ?? step.t;
    $('[data-text]').innerHTML = gone.d ?? step.d;
    $('[data-cmd]').textContent = step.cmd;
    $('[data-sends]').textContent = !hop.length ? '' : document.documentElement.dataset.lang === 'yue'
      ? `${hop.map(([a, b]) => `${names[a]} 傳俾 ${names[b]}`).join('；')}。` : `${hop.map(([a, b]) => `${names[a]} sends to ${names[b]}`).join('. ')}.`;
    const shot = $('[data-shot]');
    shot.src = `${shots}${step.shot}.webp`;
    shot.alt = alt[step.shot];
    shot.closest('.shot').classList.toggle('crop', step.shot.startsWith('crop'));
    const off = away && at >= 3 && at <= 5;
    for (const peer of root.querySelectorAll('[data-peer]')) {
      const p = +peer.dataset.peer;
      peer.classList.toggle('off', p === 0 && off);
      peer.querySelector('em').innerHTML = p === 0 && off ? words.away : '';
      for (const row of peer.querySelectorAll('[data-row]')) {
        const i = +row.dataset.row, v = has[p][i];
        const fresh = i === 0 ? v === 2 || at === 6 : v > 0;
        row.className = (v ? 'has' : '') + (v === 2 ? ' new' : '');
        row.querySelector(':scope > span').innerHTML = labels[i][fresh ? 2 : 1];
      }
    }
    // The travelling dots, only when motion is wanted.
    const cols = $('.net .cols');
    for (const dot of cols.querySelectorAll('.dot')) dot.remove();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || window.site?.get().motion === false;
    if (!still) for (const [a, b] of hop) {
      const dot = document.createElement('i');
      dot.className = 'dot';
      dot.style.cssText = `--from: calc(${a * 33.33}% + 21px); --to: calc(${b * 33.33}% + 21px); --c: var(--${names[a].toLowerCase()})`;
      cols.prepend(dot);
    }
    $('[data-back]').disabled = at === 0;
    $('[data-next]').disabled = at === steps.length - 1;
    for (const b of root.querySelectorAll('[data-step]')) b.toggleAttribute('aria-current', +b.dataset.step === at);
    for (const b of root.querySelectorAll('[data-step][aria-current]')) b.setAttribute('aria-current', 'step');
    for (const b of root.querySelectorAll('[data-away]')) b.setAttribute('aria-pressed', String(b.dataset.away === String(away)));
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    const play = $('[data-play]');
    play.setAttribute('aria-pressed', 'false');
    play.querySelector(':scope > span').innerHTML = words.play;
  }
  function go(to) { at = Math.max(0, Math.min(steps.length - 1, to)); draw(); }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-play]')) {
      if (timer) { stop(); return; }
      if (at === steps.length - 1) go(0);
      b.setAttribute('aria-pressed', 'true');
      b.querySelector(':scope > span').innerHTML = words.pause;
      timer = setInterval(() => { go(at + 1); if (at === steps.length - 1) stop(); }, 5000);
      return;
    }
    if (b.matches('[data-away]')) { away = b.dataset.away === 'true'; draw(); return; }
    stop();
    if (b.matches('[data-back]')) go(at - 1);
    if (b.matches('[data-next]')) go(at + 1);
    if (b.matches('[data-replay]')) go(0);
    if (b.matches('[data-step]')) go(+b.dataset.step);
  });
  $('.dots').addEventListener('keydown', (e) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    stop();
    go(at + move);
    root.querySelector(`[data-step="${at}"]`).focus();
  });
  draw();
})();
