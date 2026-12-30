// The drive chooser, the "what you lose" box and the typed confirmation, plus the help for finding
// the finished host. The Raspberry Pi panel reuses all of it.
import { html, render, nothing } from 'lit';
import { L } from '../../src/core/text.mjs';
import { badge, button, icon } from '../common.mjs';

const gb = (bytes) => `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`;

const REFUSED = {
  fixed: L('Fixed disk', '固定磁碟'),
  protected: L('In use', '使用緊'),
  'read-only': L('Write protected', '防寫'),
  'too-small': L('Too small', '太細'),
};

const clean = (problem) => String(problem.message ?? problem).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');

export function drivePanel(element, api) {
  const t = api.t;
  let disks = null;
  let error = '';

  async function load() {
    disks = null;
    error = '';
    draw();
    try {
      disks = await api.call('list', {});
    } catch (problem) {
      disks = [];
      error = clean(problem);
    }
    // A drive that is gone or changed is no longer chosen, and neither is its confirmation.
    if (api.values().disk && !disks.some((d) => d.key === api.values().disk && !d.refusal)) pick('');
    draw();
  }

  function pick(key) {
    api.setValue('disk', key);
    api.setValue('confirm', '');
    draw();
  }

  function draw() {
    const chosen = disks?.find((d) => d.key === api.values().disk);
    const looking = t(L('Looking for drives…', '搵緊磁碟…'));
    render(html`
      <section class="panel-block">
        <div class="row"><h2 class="grow">${t(L('Drives plugged in now', '而家插住嘅磁碟'))}</h2>${button(t(L('Look again', '再搵一次')), { kind: 'text', icon: 'refresh', off: disks === null && ['Looking for drives now.', '而家搵緊磁碟。'], on: load })}</div>
        ${disks === null ? html`<p role="status">${looking}</p><div class="progress busy" role="progressbar" aria-label=${looking}><i></i></div>` : nothing}
        ${error ? html`<div class="note bad" role="alert"><span class="grow">${error}</span></div>` : nothing}
        ${disks && !disks.length && !error ? html`<p role="status">${t(L('No removable drive was found. Plug one in, then press Look again.', '搵唔到可移除磁碟。插入一個，再按「再搵一次」。'))}</p>` : nothing}
        ${disks?.length ? html`<div class="list drives" role="radiogroup" aria-label=${t(L('Drives plugged in now', '而家插住嘅磁碟'))}>${disks.map((d) => html`
          <label class="opt ${d === chosen ? 'on' : ''} ${d.refusal ? 'off' : ''}" tabindex=${d.refusal ? '0' : '-1'} aria-disabled=${d.refusal ? 'true' : 'false'} data-why=${d.refusal ? t(REFUSED[d.refusal] ?? d.refusal) : ''}>
            <input type="radio" name="drive" .checked=${d === chosen} ?disabled=${!!d.refusal} @change=${() => pick(d.key)}>
            <span class="ticon">${icon('usb')}</span>
            <span class="opt-text"><span class="opt-title">${d.model}</span><span class="muted">${t(L(`Disk ${d.number}, serial ending ${d.tail}`, `磁碟 ${d.number}，序號尾 ${d.tail}`))}${d.volumes.filter((v) => v.letter).map((v) => ` · ${v.label || ''} (${v.letter}:)`)}</span></span>
            ${d.refusal ? badge(t(REFUSED[d.refusal] ?? d.refusal), 'plain', 'block') : nothing}
            <strong class="num">${gb(d.size)}</strong>
          </label>`)}</div>` : nothing}
        <p class="muted">${t(L('Disks built into this computer are never offered here.', '電腦內置嘅磁碟永遠唔會喺度出現。'))}</p>
      </section>
      ${chosen ? html`
        <section class="panel-block">
          <h2>${t(L('What you lose', '你會失去乜'))}</h2>
          <div class="note bad">${icon('delete_forever')}<div class="grow">
            ${chosen.volumes.length
              ? html`<ul>${chosen.volumes.map((v) => html`<li>${v.label || t(L('No name', '冇名'))}${v.letter ? ` (${v.letter}:)` : ''}, ${t(L(`${gb(v.used)} used`, `用咗 ${gb(v.used)}`))}</li>`)}</ul>`
              : html`<p>${t(L('No readable volumes. It may still hold data.', '冇讀到分割區，但入面可能仲有資料。'))}</p>`}
            <p>${t(L('Copy anything you want to keep first. Erased files cannot be brought back.', '想留嘅嘢先抄走。清除咗就攞唔返。'))}</p>
          </div></div>
          <div class="field narrow"><label for="drive-confirm">${t(L(`Type disk ${chosen.number} to confirm`, `打 disk ${chosen.number} 確認`))}</label>
            <input id="drive-confirm" autocomplete="off" spellcheck="false" .value=${api.values().confirm ?? ''} @input=${(e) => api.setValue('confirm', e.target.value)}></div>
        </section>` : nothing}
      <p class="muted">${t(L('Windows then asks for administrator permission to write to the drive. If you say no, nothing is erased.', '之後 Windows 會問你攞系統管理員權限去寫磁碟。如果你話唔得，乜都唔會清除。'))}</p>`, element);
  }

  load();
  return draw;
}

// Asked before Cancel stops a write that has already erased the drive.
export function stopWarning(job) {
  const state = (id) => job.steps.get(id)?.state;
  const erased = job.lines.includes('writer: erasing');
  if (!erased || state('verify') === 'done') return null;
  return {
    title: L('Stop writing?', '停止寫入？'),
    body: L('The drive is already erased, and it is not finished.', '磁碟已經清除咗，但仲未寫完。'),
    facts: [
      L('Lost: what was on the drive before', '冇咗：磁碟之前嘅資料'),
      L('Left: a drive that does not start a computer', '剩低：一隻開唔到機嘅磁碟'),
      L('To fix it: write it again here, or format it in Windows', '補救：喺度再寫一次，或者喺 Windows 格式化'),
    ],
    confirmLabel: L('Stop', '停止'),
    keepLabel: L('Keep writing', '繼續寫'),
  };
}

// Shown after a drive is written: what to do next, and a checked way to the link.
export function findPanel(element, api, pi) {
  const t = api.t;
  const name = api.record.hostName;
  const tried = new Map();
  let typed = '';
  let found = api.record.url ?? '';
  let busy = false;
  let problem = '';

  async function tryAddress(address) {
    const answer = await api.call('check', { address, id: api.record.id });
    tried.set(answer.url, answer);
    if (answer.ok && !found) {
      found = answer.url;
      api.changed?.();
    }
    return answer;
  }

  // Only the name and the devices this computer already knows are tried. Nothing is scanned.
  async function look() {
    if (!element.isConnected || found) return;
    try {
      await tryAddress(`${name}.local`);
      for (const address of await api.call('neighbours', {})) if (!found) await tryAddress(address);
    } catch (error) {
      problem = clean(error);
    }
    draw();
    if (!found && element.isConnected) setTimeout(look, 15_000);
  }

  async function check() {
    if (!typed.trim() || busy) return;
    busy = true;
    problem = '';
    draw();
    try {
      const answer = await tryAddress(typed);
      if (!answer.ok) problem = t(L(`${answer.url} did not answer (${answer.detail}).`, `${answer.url} 冇回應（${answer.detail}）。`));
    } catch (error) {
      problem = clean(error);
    }
    busy = false;
    draw();
  }

  function draw() {
    render(html`
      <section class="panel-block">
        <h2>${pi ? t(L('At the Raspberry Pi', '喺 Raspberry Pi 度')) : t(L('Next, at the PC', '下一步，喺部電腦度'))}</h2>
        <ol>
          ${pi
            ? html`<li>${t(L('Put the card in. Connect a network cable unless you set up Wi-Fi.', '插入張卡。如果冇設定 Wi-Fi，就插網絡線。'))}</li>
                <li>${t(L('Plug in the power and leave it. The first start is the slow one.', '插電就由得佢。第一次啟動最慢。'))}</li>`
            : html`<li>${t(L('Plug in the drive and a network cable.', '插入手指同網絡線。'))}</li>
                <li>${t(L('Start the PC and choose the USB drive.', '開機，揀由 USB 手指啟動。'))}</li>
                <li>${t(L('Read the address on its screen and check it below.', '睇螢幕顯示嘅地址，喺下面檢查。'))}</li>`}
          <li>${t(L('Create the owner account first.', '第一時間建立擁有者帳戶。'))}</li>
        </ol>
      </section>
      ${found
        ? html`<div class="note ok" role="status"><div class="grow"><strong>${t(L('The host answered.', '主機有回應。'))}</strong> <code>${found}</code></div>
            ${button(t(L('Open', '開啟')), { kind: 'filled', icon: 'open_in_new', on: () => api.open(found) })}
            ${button(t(L('Copy link', '複製連結')), { kind: 'outlined', icon: 'content_copy', on: () => api.copy(found) })}</div>`
        : html`
          ${pi ? html`<section class="panel-block" role="status"><strong><code>${name}.local</code></strong>
            <p class="muted">${t(L('No answer yet. Tried again every 15 seconds.', '暫時未有回應，每 15 秒再試。'))}</p>
            <div class="progress busy" role="progressbar" aria-label=${t(L('Looking for it', '搵緊佢'))}><i></i></div></section>` : nothing}
          <section class="panel-block">
            <div class="field narrow"><label for="found-address">${t(L('Know the address? Type it', '知道地址？打入嚟'))}</label>
              <div class="row nowrap"><input id="found-address" placeholder="192.168.1.40" spellcheck="false" autocomplete="off" .value=${typed}
                @input=${(e) => { typed = e.target.value; draw(); }} @keydown=${(e) => e.key === 'Enter' && check()}>
              ${button(t(L('Check', '檢查')), { kind: 'outlined', off: busy ? ['Checking that address now.', '而家檢查緊個地址。'] : !typed.trim() && ['Type the address of the device first.', '先打部機嘅地址。'], on: check })}</div></div>
            ${problem ? html`<div class="note bad" role="alert"><span class="grow">${problem}</span></div>` : nothing}
            <p class="muted">${pi
              ? t(L(`Other ways: your router's list of connected devices (look for ${name}), or a screen on the Pi.`, `其他方法：睇路由器嘅裝置清單（搵 ${name}），或者幫 Pi 接個螢幕。`))
              : t(L("Your router's list of connected devices also shows the address.", '路由器嘅裝置清單都會顯示地址。'))}</p>
          </section>`}`, element);
  }

  draw();
  if (pi) look();
}

export default { mount: drivePanel, after: (element, api) => findPanel(element, api, false), stopWarning };
