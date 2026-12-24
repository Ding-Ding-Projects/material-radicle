// The canvas page: show only the top of each board, or the whole board.
(function () {
  const buttons = [...document.querySelectorAll('[data-whole]')];
  for (const b of buttons) b.addEventListener('click', () => {
    for (const o of buttons) o.setAttribute('aria-pressed', String(o === b));
    for (const wall of document.querySelectorAll('.boards')) wall.classList.toggle('whole', b.dataset.whole === 'true');
  });
})();
