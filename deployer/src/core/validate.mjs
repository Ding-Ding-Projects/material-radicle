// Checks form values against the field descriptions a target returned. Unknown keys are refused.
import { StepError } from './errors.mjs';
import { L, textOf } from './text.mjs';

const CONTROL = /[\u0000-\u001f\u007f]/;

export function shown(field, values) {
  return [field.showIf ?? []].flat().every((rule) => values[rule.name] === rule.equals);
}

export function validateValues(fields, values = {}) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new StepError('The form values are not an object.');
  const names = new Set(fields.map((f) => f.name));
  const extra = Object.keys(values).find((k) => !names.has(k));
  if (extra) throw new StepError(`Unknown form value: ${extra}`);
  const out = {};
  const given = Object.fromEntries(fields.map((f) => [f.name, values[f.name] ?? f.default]));
  for (const field of fields) {
    if (!shown(field, given)) continue;
    const label = textOf(field.label);
    const zh = textOf(field.label, 'zh-HK');
    const bad = (en, cn) => new StepError(L(`${label}: ${en}`, `${zh}：${cn}`), { field: field.name });
    let value = given[field.name];
    if (field.type === 'checkbox') {
      if (value !== undefined && typeof value !== 'boolean') throw bad('must be on or off.', '只可以開或者關。');
      out[field.name] = value === true;
      if (field.required && !out[field.name]) throw bad('this must be ticked to continue.', '要剔選先可以繼續。');
      continue;
    }
    if (value === undefined || value === null || value === '') {
      if (field.required) throw bad('is needed.', '必須填寫。');
      out[field.name] = '';
      continue;
    }
    if (field.type === 'port' || field.type === 'number') {
      const number = Number(value);
      const min = field.min ?? (field.type === 'port' ? 1 : -Infinity);
      const max = field.max ?? (field.type === 'port' ? 65535 : Infinity);
      if (!Number.isInteger(number) || number < min || number > max) throw bad(`must be a whole number from ${min} to ${max}.`, `必須係 ${min} 至 ${max} 嘅整數。`);
      out[field.name] = number;
      continue;
    }
    if (typeof value !== 'string' || value.length > 1000 || CONTROL.test(value)) throw bad('is not valid text.', '唔係有效嘅文字。');
    if (field.type !== 'secret') value = value.trim();
    if (field.type === 'select' && !field.options.some((o) => o.value === value)) throw bad('is not one of the choices.', '唔係可選項目。');
    if (field.pattern && !new RegExp(`^(?:${field.pattern})$`).test(value)) throw bad(textOf(field.patternHelp) || 'has characters that are not allowed.', textOf(field.patternHelp, 'zh-HK') || '包含唔准使用嘅字元。');
    out[field.name] = value;
  }
  return out;
}
