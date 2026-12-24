// Types from sample data or a JSON Schema, using quicktype. Runs in the worker.
import { quicktype, InputData, jsonInputForTargetLanguage, JSONSchemaInput, FetchingJSONSchemaStore, defaultTargetLanguages, LanguageName } from 'quicktype-core';

export interface TypesRequest { language: string; source: string; from: 'json' | 'schema'; name: string; enums: boolean; dates: boolean; optional: boolean; options: Record<string, string | boolean> }
export interface LanguageOption { name: string; about: string; kind: 'boolean' | 'choice' | 'text'; fallback: string | boolean; choices: string[] }
export const SOURCE_LIMIT = 2_000_000;

export const LANGUAGES = defaultTargetLanguages.map((l) => ({ id: l.names[0], name: l.displayName, ext: l.extension })).sort((a, b) => a.name.localeCompare(b.name));

interface Definition { name: string; description: string; kind?: string; optionType?: string; defaultValue?: unknown; values?: Record<string, unknown> }

/** The choices quicktype itself offers for a language, in a shape the page can draw. */
export function optionsFor(language: string): LanguageOption[] {
  const target = defaultTargetLanguages.find((l) => l.names[0] === language) as unknown as { getOptions?: () => Record<string, { definition: Definition }> } | undefined;
  return Object.values(target?.getOptions?.() ?? {})
    .map((o) => o.definition)
    .filter((d) => d.kind !== 'secondary')
    .map((d) => {
      const choices = Object.keys(d.values ?? {});
      const kind = d.optionType === 'boolean' ? 'boolean' as const : choices.length ? 'choice' as const : 'text' as const;
      return { name: d.name, about: d.description, kind, fallback: kind === 'boolean' ? d.defaultValue === true : String(d.defaultValue ?? ''), choices };
    });
}

/** The starting choices: types only, where a language has that switch. */
export const startingOptions = (language: string): Record<string, boolean> => (optionsFor(language).some((o) => o.name === 'just-types') ? { 'just-types': true } : {});

export async function makeTypes(req: TypesRequest): Promise<string> {
  if (req.source.length > SOURCE_LIMIT) throw new Error('The source is over the 2 MB limit.');
  const name = req.name.trim() || 'Root';
  const inputData = new InputData();
  if (req.from === 'schema') {
    const input = new JSONSchemaInput(new (class extends FetchingJSONSchemaStore {
      // Nothing is fetched: a schema that points outside itself is refused.
      async fetch(address: string): Promise<never> { throw new Error(`This schema points to ${address}. Paste it all in one document.`); }
    })());
    await input.addSource({ name, schema: req.source });
    inputData.addInput(input);
  } else {
    JSON.parse(req.source);
    const input = jsonInputForTargetLanguage(req.language as LanguageName);
    await input.addSource({ name, samples: [req.source] });
    inputData.addInput(input);
  }
  const rendererOptions: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.options)) rendererOptions[k] = String(v);
  const result = await quicktype({
    inputData,
    lang: req.language as LanguageName,
    inferEnums: req.enums,
    inferDateTimes: req.dates,
    inferBooleanStrings: false,
    inferUuids: false,
    inferIntegerStrings: false,
    allPropertiesOptional: req.optional,
    rendererOptions,
  });
  return result.lines.join('\n').replace(/\n+$/, '') + '\n';
}
