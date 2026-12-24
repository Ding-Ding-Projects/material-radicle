// Text shown to the user is either a plain string or { en, 'zh-HK' }.
export const L = (en, zh) => ({ en, 'zh-HK': zh ?? en });
export const textOf = (value, lang = 'en') => (value && typeof value === 'object' ? value[lang] ?? value.en ?? '' : String(value ?? ''));
