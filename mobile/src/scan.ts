// Reads a host's address from the code its Hosts page shows, with the camera.
import { nothing } from 'lit';
import { html } from '../../ui/src/words';
import { tp } from '../../ui/src/i18n';
import { openModal } from '../../ui/src/modal';
import { readQr } from '../../ui/src/personal/authenticator';
import { note } from './parts.ts';

/** The address in a code, when it is one a host can have. */
export function addressIn(text: string): string | null {
  try { const u = new URL(text.trim()); return /^https?:$/.test(u.protocol) && !u.username && !u.password && u.pathname === '/' && !u.search ? u.origin : null; } catch { return null; }
}

export function scanHost(): Promise<string | null> {
  return new Promise((resolve) => {
    let camera: MediaStream | null = null, found: string | null = null, problem = '', over = false;
    const title = tp('Scan the code of your host', '掃主機個碼');
    const m = openModal(() => html`<div class="sheet-head"><h2>${title}</h2><button class="plain-btn sheet-close" aria-label=${tp('Close', '閂')} @click=${() => m.close()}>×</button></div>
      <p class="help">${tp('On the computer, open Hosts in Material Radicle and choose Use on a phone.', '喺電腦開 Material Radicle 嘅「主機」頁，揀「喺電話用」。')}</p>
      ${problem ? note('no_photography', problem, 'bad') : html`<video class="phone-scan" playsinline muted></video>`}${nothing}`, { label: title, className: 'sheet phone-sheet', onClose: () => { over = true; camera?.getTracks().forEach((t) => t.stop()); resolve(found); } });
    const canvas = document.createElement('canvas');
    const look = (video: HTMLVideoElement) => {
      if (over) return;
      if (video.videoWidth) {
        const k = Math.min(1, 900 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = video.videoWidth * k; canvas.height = video.videoHeight * k;
        const g = canvas.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(video, 0, 0, canvas.width, canvas.height);
        const text = readQr(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        found = text ? addressIn(text) : null;
        if (found) { m.close(); return; }
      }
      setTimeout(() => look(video), 200);
    };
    void (async () => {
      try {
        camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (over) { camera.getTracks().forEach((t) => t.stop()); return; }
        const video = document.querySelector<HTMLVideoElement>('.phone-scan')!;
        video.srcObject = camera;
        await video.play();
        look(video);
      } catch { if (!over) { problem = tp('The camera could not be opened. Allow it in the settings of the phone, or type the address.', '開唔到相機。喺電話設定准許佢，或者自己打地址。'); m.redraw(); } }
    })();
  });
}
