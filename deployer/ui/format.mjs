// Page logic with no DOM in it, so it can be tested.

export function duration(ms, lang = 'en') {
  const total = Math.max(1, Math.round(ms / 1000));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  const zh = lang === 'zh-HK';
  if (!min) return zh ? `${sec} 秒` : `${sec} s`;
  return zh ? `${min} 分 ${sec} 秒` : `${min} min ${sec} s`;
}

// One word for how an instance is, from its record and its last health check. Never "running"
// unless the check answered.
export function statusOf(item, health) {
  if (!health) return 'checking';
  if (health.ok) return 'answering';
  if (item.status === 'data-kept') return 'dataKept';
  if (item.status === 'incomplete') return 'notFinished';
  return health.state === 'stopped' ? 'stopped' : 'noAnswer';
}

export const STATUS_LOOK = {
  checking: ['plain', 'hourglass_empty'],
  answering: ['ok', 'check'],
  dataKept: ['plain', 'database'],
  notFinished: ['warn', 'pending'],
  stopped: ['plain', 'stop_circle'],
  noAnswer: ['bad', 'error'],
};

// How the target list groups and draws each target. A detect() result may override group, icon and badge.
const LOOK = {
  'docker-local': ['here', 'deployed_code'],
  vmware: ['here', 'desktop_windows'],
  virtualbox: ['here', 'view_in_ar'],
  'docker-ssh': ['away', 'terminal'],
  usb: ['away', 'usb'],
  'raspberry-pi': ['away', 'memory'],
  'aws-container': ['cloud', 'cloud'],
  'aws-appliance': ['cloud', 'cloud'],
};
export const GROUPS = ['here', 'away', 'cloud'];
export const lookOf = (target) => ({ group: target.group ?? LOOK[target.id]?.[0] ?? 'away', icon: target.icon ?? LOOK[target.id]?.[1] ?? 'dns' });

// The state badge of a target row: [string key or text, tone, icon].
export function badgeOf(target) {
  if (target.available === undefined) return ['checking', 'plain', 'hourglass_empty'];
  if (target.badge) return [target.badge.text, target.badge.tone ?? 'plain', target.badge.icon ?? 'info'];
  if (!target.available) return ['notReady', 'plain', 'block'];
  if (target.id.startsWith('aws')) return ['costsMoney', 'warn', 'payments'];
  if (target.id === 'docker-ssh') return ['needsAddress', 'plain', 'edit'];
  return ['ready', 'ok', 'check'];
}

// The route stops with the state each one is in, from the steps of a run.
export function routeStates(stops, job, ended) {
  return stops.map((stop) => {
    const step = job?.steps.get(stop.step)?.state;
    let state = 'todo';
    if (ended === 'result') state = 'done';
    else if (step === 'failed') state = 'fail';
    else if (step === 'running') state = ended ? 'todo' : 'active';
    else if (step === 'done') state = 'done';
    return { ...stop, state };
  });
}

// Fields the person has not touched stay empty, so the plan still picks a free value itself.
export function submitted(fields, values, touched, suggested, visible) {
  return Object.fromEntries(fields.filter((f) => f.type === 'hidden' || visible(f, values)).map((f) => {
    const untouched = !touched.has(f.name) && f.name in suggested && !f.required;
    return [f.name, untouched ? '' : values[f.name]];
  }));
}

// The instance search: plain text, or a regular expression when asked. A broken pattern says why
// and keeps the whole list.
export function filterInstances(items, query, regex, textOf) {
  if (!query) return { list: items };
  let pattern;
  try {
    pattern = new RegExp(regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  } catch (error) {
    return { list: items, error: error.message };
  }
  return { list: items.filter((item) => textOf(item).some((part) => pattern.test(part ?? ''))) };
}

// What a step is called: its title from the plan, else what it says about itself, else its id.
export const stepName = (id, step) => step.title ?? step.detail ?? id;
