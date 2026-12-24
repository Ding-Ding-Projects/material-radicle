// The narrator. One line at a time, English then Cantonese when both are chosen, each in its own
// voice. Voices that arrive late are picked up, and the page says which voice it is really using.
import { settings } from '../settings';
import { tp } from '../i18n';

export type Lang = 'en' | 'yue';
export interface Line { lang: Lang; text: string; category: string }
const synth = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);
export const matches = (v: { lang: string }, lang: Lang) => (lang === 'en' ? /^en/i : /^(yue|zh[-_]HK)/i).test(v.lang);

/** What will be spoken, in order, for a message that may hold both languages. */
export function linesFor(text: string, category: string, mode: 'en' | 'yue' | 'both'): Line[] {
  const at = text.lastIndexOf(' · ');
  const [en, yue] = mode === 'both' && at > 0 && /[㐀-鿿]/.test(text.slice(at)) ? [text.slice(0, at), text.slice(at + 3)] : [text, text];
  const langs: Lang[] = mode === 'both' ? ['en', 'yue'] : [mode];
  return langs.map((lang) => ({ lang, text: lang === 'en' ? en : yue, category }));
}

export function voiceStatus(lang: Lang, voices: { voiceURI: string; name: string; lang: string; localService?: boolean }[], wanted: string): string {
  const usable = voices.filter((v) => matches(v, lang));
  const chosen = usable.find((v) => v.voiceURI === wanted);
  const using = chosen ?? usable[0];
  const notes: string[] = [];
  if (wanted && !chosen) notes.push(tp('The voice you chose is not installed here. Your choice is kept.', '你揀嘅聲呢部機冇裝，個選擇照留住。'));
  if (!using) notes.push(tp('No voice for this language on this computer.', '呢部機冇呢種語言嘅聲。'));
  else {
    notes.push(`${tp('Using', '用緊')}: ${using.name} (${using.lang})`);
    if (using.localService === false) notes.push(tp('This voice needs the network.', '呢把聲要上網。'));
  }
  return notes.join(' ');
}

const queue: Line[] = [];
const last = new Map<string, number>();
let speaking = false;
let screenReader = false;

export async function checkScreenReader(): Promise<void> {
  const api = (globalThis as any).window?.materialRadicle?.accessibility;
  if (api) screenReader = Boolean(await api.screenReader().catch(() => false));
}

function next() {
  const speech = synth();
  if (speaking || !speech) return;
  const line = queue.shift();
  if (!line) return;
  const s = settings.effective();
  const u = new SpeechSynthesisUtterance(line.text);
  const all = speech.getVoices().filter((v) => matches(v, line.lang));
  const voice = all.find((v) => v.voiceURI === (line.lang === 'en' ? s.narrationVoiceEn : s.narrationVoiceYue)) ?? all[0];
  if (voice) u.voice = voice;
  u.lang = line.lang === 'yue' ? 'zh-HK' : 'en';
  u.rate = s.narrationRate;
  u.pitch = s.narrationPitch;
  speaking = true;
  u.onend = u.onerror = () => { speaking = false; next(); };
  speech.speak(u);
}

export function say(text: string, category = 'info', now = Date.now()): boolean {
  const s = settings.effective();
  if (!s.narration || !synth()) return false;
  // A screen reader is already reading: two voices at once help nobody.
  if (screenReader) return false;
  // Errors always speak; other lines of one kind are spaced out.
  if (category !== 'error' && category !== 'try' && now - (last.get(category) ?? -Infinity) < 4000) return false;
  last.set(category, now);
  // A newer line replaces a waiting one of the same kind.
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].category === category) queue.splice(i, 1);
  queue.push(...linesFor(text, category, s.schoolMode ? 'en' : s.language));
  next();
  return true;
}

export const screenReaderOn = () => screenReader;
export const resetNarrator = () => { queue.length = 0; last.clear(); speaking = false; synth()?.cancel(); };

export function watchVoices(changed: () => void): () => void {
  const speech = synth();
  if (!speech?.addEventListener) return () => {};
  speech.addEventListener('voiceschanged', changed);
  return () => speech.removeEventListener('voiceschanged', changed);
}
