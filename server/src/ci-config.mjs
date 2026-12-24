// Radicle CI broker settings: the app keeps them as a plain object, checks every field, and writes
// the broker's YAML file from it. Filters are a small tree, written with the broker's !Tag syntax.

const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const NID = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const OID = /^[0-9a-f]{40}$/;
const NAME = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const ENV = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const REF = /^(?!-)(?!.*\.\.)(?!\/)(?!.*\/$)[A-Za-z0-9._/-]{1,200}$/;
const FILE = /^(?!\/)(?!.*\.\.)[^\n\r\0]{1,300}$/;
const DURATION = /^[1-9][0-9]{0,4}(s|min|h)$/;
const COMMAND = /^[A-Za-z0-9._/+-]{1,300}$/;

/** Every filter the broker knows, and what kind of value each one takes. */
export const FILTERS = {
  Allow: 'none', Deny: 'none', AnyDelegate: 'none', DefaultBranch: 'none',
  BranchCreated: 'none', BranchUpdated: 'none', BranchDeleted: 'none',
  TagCreated: 'none', TagUpdated: 'none', TagDeleted: 'none',
  PatchCreated: 'none', PatchUpdated: 'none',
  Repository: 'rid', Branch: 'ref', Tag: 'ref', Patch: 'oid', Node: 'nid', HasFile: 'file',
  And: 'list', Or: 'list', Not: 'list',
};
const VALUE = { rid: RID, ref: REF, oid: OID, nid: NID, file: FILE };

export const defaults = (dir) => ({
  description: 'Radicle CI on this Material Radicle host.',
  max_run_time: '1h',
  concurrent_adapters: 2,
  queue_len_interval: '1min',
  update_job_cobs: true,
  adapters: [{ name: 'native', command: 'radicle-native-ci', env: { RADICLE_NATIVE_CI: `${dir}/native.yaml` }, sensitive_env: {} }],
  // Only a push from a delegate of the repository starts a run: the native adapter runs the
  // repository's own script on this computer without any isolation.
  triggers: [{ adapter: 'native', filters: [{ kind: 'And', of: [{ kind: 'HasFile', value: '.radicle/native.yaml' }, { kind: 'AnyDelegate' }, { kind: 'Or', of: [{ kind: 'DefaultBranch' }, { kind: 'PatchCreated' }, { kind: 'PatchUpdated' }] }] }] }],
});

/** Checks one filter tree. Returns an error text, or null when it is fine. */
export function checkFilter(f, depth = 0, count = { n: 0 }) {
  if (++count.n > 200) return 'A trigger can have at most 200 filter parts.';
  if (depth > 6) return 'Filters can be nested at most 6 deep.';
  if (!f || typeof f !== 'object' || !Object.hasOwn(FILTERS, f.kind)) return 'That filter is not one the broker knows.';
  const type = FILTERS[f.kind];
  if (type === 'none') return Object.keys(f).every((k) => k === 'kind') ? null : `${f.kind} takes no value.`;
  if (type === 'list') {
    if (!Array.isArray(f.of) || !f.of.length) return `${f.kind} needs at least one filter inside it.`;
    for (const x of f.of) { const e = checkFilter(x, depth + 1, count); if (e) return e; }
    return null;
  }
  return typeof f.value === 'string' && VALUE[type].test(f.value) ? null : `The value of ${f.kind} is not valid.`;
}

const map = (m, max = 40) => m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length <= max && Object.entries(m).every(([k, v]) => ENV.test(k) && typeof v === 'string' && v.length <= 4000 && !/[\0]/.test(v));

/** Checks the whole settings object. Returns an error text, or null. */
export function checkSettings(s) {
  if (!s || typeof s !== 'object') return 'The settings are missing.';
  if (typeof s.description !== 'string' || s.description.length > 2000) return 'The description is too long.';
  for (const k of ['max_run_time', 'queue_len_interval']) if (!DURATION.test(s[k] ?? '')) return `Write ${k === 'max_run_time' ? 'the longest run' : 'the queue report interval'} as a number and s, min or h, such as 30min.`;
  if (!Number.isInteger(s.concurrent_adapters) || s.concurrent_adapters < 1 || s.concurrent_adapters > 32) return 'Runs at once must be between 1 and 32.';
  if (typeof s.update_job_cobs !== 'boolean') return 'Choose whether to write job records.';
  if (!Array.isArray(s.adapters) || !s.adapters.length || s.adapters.length > 20) return 'Add at least one adapter, and at most 20.';
  const names = new Set();
  for (const a of s.adapters) {
    if (!a || !NAME.test(a.name ?? '')) return 'An adapter name starts with a letter and has up to 40 letters, digits, dashes or underscores.';
    if (names.has(a.name)) return `There are two adapters named ${a.name}.`;
    names.add(a.name);
    if (!COMMAND.test(a.command ?? '')) return `The command of ${a.name} is not valid. Give a program name or a full path, without options.`;
    if (!map(a.env) || !map(a.sensitive_env)) return `The environment of ${a.name} is not valid.`;
    if (a.config_env !== undefined && !ENV.test(a.config_env)) return `The config variable of ${a.name} is not a valid name.`;
    if (a.config !== undefined && !map(a.config)) return `The configuration of ${a.name} is not valid.`;
  }
  if (!Array.isArray(s.triggers) || s.triggers.length > 50) return 'There can be at most 50 triggers.';
  for (const t of s.triggers) {
    if (!t || !names.has(t.adapter)) return 'Each trigger has to name one of the adapters.';
    if (!Array.isArray(t.filters) || !t.filters.length) return 'Each trigger needs at least one filter.';
    for (const f of t.filters) { const e = checkFilter(f); if (e) return e; }
  }
  return null;
}

const q = (s) => JSON.stringify(String(s));

function filterLines(f, pad) {
  const type = FILTERS[f.kind];
  if (type === 'none') return [`${pad}- !${f.kind}`];
  if (type === 'list') return [`${pad}- !${f.kind}`, ...f.of.flatMap((x) => filterLines(x, `${pad}  `))];
  return [`${pad}- !${f.kind} ${q(f.value)}`];
}

const mapLines = (key, m, pad) => (Object.keys(m ?? {}).length ? [`${pad}${key}:`, ...Object.entries(m).map(([k, v]) => `${pad}  ${k}: ${q(v)}`)] : [`${pad}${key}: {}`]);

/** The broker's YAML file for these settings. `dir` holds the database and the report pages. */
export function toYaml(s, dir) {
  const lines = [
    '# Written by Material Radicle. Change it on the Radicle CI page; edits here are replaced.',
    `description: ${q(s.description)}`,
    `db: ${q(`${dir}/broker.db`)}`,
    `report_dir: ${q(`${dir}/reports`)}`,
    `max_run_time: ${q(s.max_run_time)}`,
    `queue_len_interval: ${q(s.queue_len_interval)}`,
    `concurrent_adapters: ${s.concurrent_adapters}`,
    `update_job_cobs: ${s.update_job_cobs}`,
    'adapters:',
  ];
  for (const a of s.adapters) {
    lines.push(`  ${a.name}:`, `    command: ${q(a.command)}`, ...mapLines('env', a.env, '    '), ...mapLines('sensitive_env', a.sensitive_env, '    '));
    if (a.config_env) lines.push(`    config_env: ${q(a.config_env)}`);
    if (a.config && Object.keys(a.config).length) lines.push(...mapLines('config', a.config, '    '));
  }
  lines.push(s.triggers.length ? 'triggers:' : 'triggers: []');
  for (const t of s.triggers) lines.push(`  - adapter: ${q(t.adapter)}`, '    filters:', ...t.filters.flatMap((f) => filterLines(f, '      ')));
  return `${lines.join('\n')}\n`;
}

/** The settings as the page may see them: secret values are replaced by a mark that they are set. */
export const redact = (s) => ({ ...s, adapters: s.adapters.map((a) => ({ ...a, sensitive_env: Object.fromEntries(Object.keys(a.sensitive_env ?? {}).map((k) => [k, ''])), secrets: Object.keys(a.sensitive_env ?? {}) })) });

/** Puts back secret values the page left empty, because it never had them. */
export function keepSecrets(next, old) {
  return { ...next, adapters: next.adapters.map((a) => {
    const before = old?.adapters?.find((b) => b.name === a.name)?.sensitive_env ?? {};
    const env = Object.fromEntries(Object.entries(a.sensitive_env ?? {}).map(([k, v]) => [k, v === '' && Object.hasOwn(before, k) ? before[k] : v]));
    const { secrets, ...rest } = a;
    return { ...rest, sensitive_env: env };
  }) };
}

/** One filter in plain words, for lists and the run page. */
export function describe(f) {
  const words = { Allow: 'always', Deny: 'never', AnyDelegate: 'a delegate pushed it', DefaultBranch: 'the default branch', BranchCreated: 'a branch is created', BranchUpdated: 'a branch is updated', BranchDeleted: 'a branch is deleted', TagCreated: 'a tag is created', TagUpdated: 'a tag is updated', TagDeleted: 'a tag is deleted', PatchCreated: 'a patch is opened', PatchUpdated: 'a patch is updated' };
  if (words[f.kind]) return words[f.kind];
  const join = { And: ' and ', Or: ' or ' };
  if (join[f.kind]) return f.of.map((x) => (FILTERS[x.kind] === 'list' ? `(${describe(x)})` : describe(x))).join(join[f.kind]);
  if (f.kind === 'Not') return `not (${f.of.map(describe).join(' or ')})`;
  const named = { Repository: 'repository', Branch: 'branch', Tag: 'tag', Patch: 'patch', Node: 'from node', HasFile: 'the commit has' };
  return `${named[f.kind]} ${f.value}`;
}
