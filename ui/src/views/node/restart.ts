import { nothing } from 'lit';
import { runBridge } from '../../bridge';
import { btn, progress } from '../../c';
import { tp } from '../../i18n';
import { refresh } from '../../load';
import { openModal } from '../../modal';
import { html } from '../../words';

export function restartPrompt(saved = false): void {
  let busy = false, done = false, error = '';
  const title = saved ? tp('Settings saved. Restart Radicle?', '設定已儲存。重新啟動 Radicle？') : tp('Restart Radicle?', '重新啟動 Radicle？');
  const modal = openModal(m => html`
    <h2 class="md-typescale-headline-small">${title}</h2>
    <div role="status" aria-live="polite">
      ${busy ? html`${progress()}<p>${tp('Restarting Radicle and checking its status…', '重新啟動緊 Radicle，同時檢查狀態…')}</p>`
        : done ? tp('Radicle restarted and is running.', 'Radicle 已重新啟動，運作正常。')
        : tp('Connections will briefly disconnect. Saved changes take effect when Radicle starts again. Your computer stays on.', '連線會短暫中斷，Radicle 重新啟動後新設定先生效。電腦會繼續運作。')}
    </div>
    ${error ? html`<p role="alert">${error}</p>` : nothing}
    <div class="row">
      ${btn(done || busy || error ? tp('Close', '關閉') : tp('Later', '稍後'), () => m.close(), { kind: 'text' })}
      ${done || busy ? nothing : btn(tp('Restart now', '立即重新啟動'), restart, { icon: 'restart_alt', important: true })}
    </div>`, { label: title });

  async function restart() {
    if (busy || done) return;
    busy = true;
    error = '';
    modal.redraw();
    try {
      const result = await runBridge({ op: 'node-restart' });
      done = result.ok;
      if (!done) error = result.error || result.output || tp('Restart not verified.', '未能確認重新啟動。');
    } catch {
      error = tp('Connection lost. Check the connection status.', '連線中斷，請檢查連線狀態。');
    } finally {
      busy = false;
      modal.redraw();
      refresh('people:');
      refresh('home:node');
    }
  }
}
