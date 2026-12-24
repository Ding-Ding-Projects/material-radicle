// Pictures, sound and video stills. These use the browser's own decoders, so they run on the page.
import { TARGETS, resultName } from './catalog';
import { Converted } from './convert';

const PIXEL_LIMIT = 100_000_000;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The picture cannot be read: it may be cut short or damaged.'));
    img.src = url;
  });
}

async function draw(source: CanvasImageSource, w: number, h: number, mime: string): Promise<Uint8Array> {
  if (!w || !h) throw new Error('The picture has no size.');
  if (w * h > PIXEL_LIMIT) throw new Error('The picture is over the 100 megapixel limit.');
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw pictures.');
  if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(source, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime, 0.82));
  if (!blob || blob.type !== mime) throw new Error(`This browser cannot write ${mime.slice(6).toUpperCase()}.`);
  return new Uint8Array(await blob.arrayBuffer());
}

/** An ICO file holding one PNG. */
export function wrapIco(png: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(22 + png.length);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true); view.setUint16(4, 1, true);
  out[6] = w % 256; out[7] = h % 256;
  view.setUint16(10, 1, true); view.setUint16(12, 32, true);
  view.setUint32(14, png.length, true); view.setUint32(18, 22, true);
  out.set(png, 22);
  return out;
}

export function writeWav(channels: Float32Array[], rate: number): Uint8Array {
  const frames = channels[0]?.length ?? 0;
  const bytes = frames * channels.length * 2;
  const out = new Uint8Array(44 + bytes);
  const view = new DataView(out.buffer);
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
  text(0, 'RIFF'); view.setUint32(4, 36 + bytes, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels.length, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * channels.length * 2, true);
  view.setUint16(32, channels.length * 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, bytes, true);
  let at = 44;
  for (let i = 0; i < frames; i++) for (const c of channels) { const v = Math.max(-1, Math.min(1, c[i])); view.setInt16(at, v < 0 ? v * 0x8000 : v * 0x7fff, true); at += 2; }
  return out;
}

async function sound(bytes: Uint8Array): Promise<Uint8Array> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('This browser cannot read sound files.');
  const ctx = new Ctx();
  try {
    const audio = await ctx.decodeAudioData(bytes.slice().buffer).catch(() => { throw new Error('This browser cannot read the sound in this file.'); });
    if (audio.length * audio.numberOfChannels * 2 > 500_000_000) throw new Error('As WAV this would be over the 500 MB limit.');
    return writeWav(Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)), audio.sampleRate);
  } finally { void ctx.close(); }
}

async function still(url: string, mime: string): Promise<Uint8Array> {
  const video = document.createElement('video');
  video.muted = true; video.preload = 'auto';
  const wait = (event: string) => new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The video did not open in time.')), 15_000);
    video.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
    video.addEventListener('error', () => { clearTimeout(timer); reject(new Error('This browser cannot play this video.')); }, { once: true });
  });
  const loaded = wait('loadeddata');
  video.src = url;
  await loaded;
  const seeked = wait('seeked');
  video.currentTime = Math.min(1, (video.duration || 0) / 2);
  await seeked;
  return draw(video, video.videoWidth, video.videoHeight, mime);
}

export const isMedia = (from: string, to: string): boolean => ['png', 'jpeg', 'webp', 'ico', 'wav', 'still-png', 'still-jpeg'].includes(to) && from !== 'base64';

export async function convertMedia(bytes: Uint8Array, name: string, from: string, to: string): Promise<Converted> {
  const done = (b: Uint8Array) => ({ bytes: b, name: resultName(name, to) });
  if (to === 'wav') return done(await sound(bytes));
  const type = from === 'svg' ? 'image/svg+xml' : from === 'ico' ? 'image/x-icon' : from === 'mp4' || from === 'webm' ? `video/${from}` : `image/${from}`;
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  try {
    if (to.startsWith('still-')) return done(await still(url, to === 'still-png' ? 'image/png' : 'image/jpeg'));
    const img = await loadImage(url);
    let w = img.naturalWidth || 512, h = img.naturalHeight || 512;
    if (to === 'ico') {
      const k = Math.min(1, 256 / Math.max(w, h));
      w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
      return done(wrapIco(await draw(img, w, h, 'image/png'), w, h));
    }
    const result = await draw(img, w, h, `image/${TARGETS[to].id}`);
    // Opened again before it is called done.
    const check = URL.createObjectURL(new Blob([result as BlobPart], { type: `image/${to}` }));
    try { const again = await loadImage(check); if (again.naturalWidth !== w) throw new Error('The new picture did not read back at the right size.'); }
    finally { URL.revokeObjectURL(check); }
    return done(result);
  } finally { URL.revokeObjectURL(url); }
}
