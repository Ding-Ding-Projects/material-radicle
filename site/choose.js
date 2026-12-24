// Download page: one answer at a time. Without scripts every answer stays on the page.
(function () {
  const buttons = [...document.querySelectorAll('[data-choose]')];
  const show = (id) => {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.choose === id));
    for (const a of document.querySelectorAll('[data-answer]')) a.hidden = a.dataset.answer !== id;
  };
  for (const b of buttons) b.addEventListener('click', () => show(b.dataset.choose));
  show(buttons[0].dataset.choose);
})();
