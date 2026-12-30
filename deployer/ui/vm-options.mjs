// The part of the virtual machine options the generic form cannot show: which of the two programs
// is installed (with a way to switch) and whether the drive has room.
import { html, render, nothing } from 'lit';

const gb = (bytes) => (bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0);
const L = (en, zh) => ({ en, 'zh-HK': zh });

export function mountVmOptions(element, api, current) {
  let programs = null;
  let space = null;
  let asked;

  const draw = () => render(html`
    <fieldset class="programs">
      <legend>${api.t(L('Program', '程式'))}</legend>
      ${programs === null ? html`<p role="status">${api.t(L('Checking which programs are installed…', '檢查緊裝咗邊啲程式…'))}</p>` : programs.map((p) => html`
        <label class="program">
          <input type="radio" name="program" .checked=${p.id === current} ?disabled=${!p.found && p.id !== current} data-why=${api.t({ en: 'This program was not found on this computer. Install it, then press Check again.', 'zh-HK': '呢部電腦搵唔到呢個程式。裝咗之後撳「再檢查」。' })} @change=${() => api.open(p.id)}>
          <span><span class="program-head"><strong>${p.name}</strong>
            <span class="badge ${p.found ? 'ok' : ''}">${api.t(p.found ? L('Found', '搵到') : L('Not installed', '未安裝'))}</span></span>
            <span class="muted">${p.version ? p.version : p.found ? '' : api.t(L('Install it, then check again on the first screen.', '安裝之後，喺第一版重新檢查。'))}</span></span>
        </label>`)}
    </fieldset>
    ${space?.free != null ? html`<p class="space ${space.needed && space.free < space.needed ? 'short' : 'muted'}" role="status">
      ${space.needed ? api.t(L(`Needs about ${gb(space.needed)} GB, including a ${Math.round(space.download / 1e6)} MB download. `, `大約需要 ${gb(space.needed)} GB，包括下載 ${Math.round(space.download / 1e6)} MB。`)) : nothing}
      ${api.t(L(`This drive has ${gb(space.free)} GB free.`, `呢個磁碟剩低 ${gb(space.free)} GB。`))}</p>` : nothing}`, element);

  const update = () => {
    const folder = api.values().folder ?? '';
    if (folder === asked) return;
    asked = folder;
    // Typing a path asks once it has stopped changing.
    setTimeout(async () => {
      if (folder !== asked) return;
      const answer = await api.call('space', { folder }).catch(() => null);
      if (folder === asked) { space = answer; draw(); }
    }, 300);
  };

  draw();
  api.call('programs', {}).then((found) => { programs = found; draw(); }, () => { programs = []; draw(); });
  update();
  return update;
}
