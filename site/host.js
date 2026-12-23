// Writes the docker run command from the choices on the page.
(function () {
  const out = document.getElementById('host-cmd'), alias = document.getElementById('alias');
  const chosen = { open: 'here', peers: 'yes' };
  const image = out.lastElementChild.textContent.trim();
  function draw() {
    const name = alias.value.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 32) || 'material-radicle';
    const lines = ['docker run -d --name material-radicle', `-e RAD_ALIAS=${name}`, `-p ${chosen.open === 'here' ? '127.0.0.1:' : ''}8080:8080`, ...(chosen.peers === 'yes' ? ['-p 8776:8776'] : []), '-v radicle-home:/radicle', '--restart unless-stopped', image];
    out.replaceChildren(...lines.flatMap((l, i) => { const s = document.createElement('span'); s.textContent = (i ? '  ' : '') + l; return i ? ['\n', s] : [s]; }));
    out.dataset.copyText = lines.join(' ');
    for (const el of document.querySelectorAll('[data-when]')) el.hidden = el.dataset.when !== chosen.open && el.dataset.when !== chosen.peers;
    for (const b of document.querySelectorAll('[data-host]')) b.setAttribute('aria-pressed', String(chosen[b.dataset.host] === b.dataset.value));
  }
  alias.addEventListener('input', draw);
  for (const b of document.querySelectorAll('[data-host]')) b.addEventListener('click', () => { chosen[b.dataset.host] = b.dataset.value; draw(); });
  draw();
})();
