// Text for the GitHub-style layouts, which exist only with GitHub words (or are written without any
// word that differs between the two). Each sentence is given in English and in Cantonese.
import { applyVocabulary } from '../../vocab';
import { settings } from '../../settings';
import { wordsMode } from '../../words';

export const hub = (): boolean => wordsMode() === 'github';

export function bi(en: string, zh: string): string {
  const s = settings.effective();
  en = applyVocabulary(en);
  const lang = s.schoolMode ? 'en' : s.language;
  return lang === 'yue' ? zh : lang === 'both' ? `${en} / ${zh}` : en;
}
