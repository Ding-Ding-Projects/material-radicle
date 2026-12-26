// Plans, deploys and manages instances. Every run is a job that reports step states, output
// lines, questions and one final outcome: result, failure or cancelled.
import { createContext } from './context.mjs';
import { validateValues } from './validate.mjs';
import { defaultPreview } from './preview.mjs';
import { StepError, CancelledError } from './errors.mjs';
import { newId } from './registry.mjs';
import { L } from './text.mjs';

export const ACTIONS = ['start', 'stop', 'restart', 'logs', 'update', 'duplicate', 'remove', 'health', 'terminal', 'workflow'];

export function failureOf(error, step) {
  const known = error instanceof StepError;
  return {
    message: known ? error.text : String(error?.message ?? error),
    step,
    command: error.command,
    code: error.code,
    tail: error.tail ?? [],
    recovery: known && error.recovery.length ? error.recovery : [L('Read the output above, fix the cause and try again.', '睇上面嘅輸出，解決問題後再試。')],
  };
}

export function createEngine({ targets, base, emit = () => {} }) {
  const plans = new Map();
  const jobs = new Map();
  const questions = new Map();

  const target = (id) => {
    const found = targets.find((t) => t.id === id);
    if (!found) throw new Error(`Unknown target: ${id}`);
    return found;
  };
  const record = (id) => {
    const found = base.registry.get(id);
    if (!found) throw new StepError(L('That instance is not in the list.', '清單入面冇呢個執行個體。'));
    return found;
  };
  const quietCtx = (signal) => createContext(base, { signal });
  // A question for the user; "no" when the run is cancelled before an answer.
  const asker = (send, signal) => (question) => new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const id = newId();
    const done = (answer) => { questions.delete(id); signal?.removeEventListener('abort', no); resolve(answer === true); };
    const no = () => done(false);
    signal?.addEventListener('abort', no, { once: true });
    questions.set(id, done);
    send({ type: 'confirm', confirmId: id, question });
  });

  function startJob(kind, meta, work, secretValues = []) {
    const jobId = newId();
    const abort = new AbortController();
    const steps = new Map();
    let current;
    const send = (event) => emit({ jobId, job: kind, ...meta, ...event });
    const ctx = createContext(base, {
      signal: abort.signal,
      secretValues,
      onLog: (line) => send({ type: 'log', line }),
      onStep: (step) => {
        const merged = { ...steps.get(step.id), ...step };
        steps.set(step.id, merged);
        if (step.state === 'running') current = step.id;
        send({ type: 'step', step: merged });
      },
      confirm: asker(send, abort.signal),
    });
    const finished = (async () => {
      await null;
      try {
        const result = await work(ctx, steps);
        send({ type: 'result', result, left: ctx.leftBehind() });
        return { ok: true, result };
      } catch (error) {
        if (error instanceof CancelledError || abort.signal.aborted) {
          send({ type: 'cancelled', step: current, left: ctx.leftBehind() });
          return { ok: false, cancelled: true };
        }
        if (current) ctx.step(current, 'failed');
        const failure = failureOf(error, steps.get(current));
        send({ type: 'failure', failure, left: ctx.leftBehind() });
        return { ok: false, failure };
      } finally {
        jobs.delete(jobId);
      }
    })();
    jobs.set(jobId, { abort, kind, finished });
    return { jobId, finished };
  }

  async function detectOne(plugin) {
    try {
      const found = await plugin.detect(quietCtx());
      return { id: plugin.id, title: plugin.title, summary: plugin.summary, ...found };
    } catch (error) {
      return { id: plugin.id, title: plugin.title, summary: plugin.summary, available: false, why: error instanceof StepError ? error.text : String(error.message ?? error), facts: [] };
    }
  }

  return {
    detectAll: () => Promise.all(targets.map(detectOne)),
    async fields(id, values = {}) {
      return (await target(id).fields(quietCtx(), values)) ?? [];
    },
    // "What will be made" while the person is still choosing. Reads only.
    async preview(id, values = {}) {
      const plugin = target(id);
      const fields = await this.fields(id, values);
      if (plugin.preview) return plugin.preview(quietCtx(), values);
      return defaultPreview(quietCtx(), plugin, fields, values);
    },
    async call(id, name, args) {
      const calls = target(id).calls ?? {};
      if (!Object.hasOwn(calls, name)) throw new Error(`Unknown call: ${name}`);
      return calls[name](quietCtx(), args);
    },
    async plan(id, values) {
      const plugin = target(id);
      const fields = await this.fields(id, values);
      const clean = validateValues(fields, values);
      const secretValues = fields.filter((f) => f.type === 'secret').map((f) => clean[f.name]).filter(Boolean);
      const confirm = asker((event) => emit({ job: 'plan', target: id, ...event }));
      const ctx = createContext(base, { secretValues, confirm });
      try {
        const plan = await plugin.plan(ctx, clean);
        const planId = newId();
        plans.set(planId, { id, values: clean, plan, secretValues });
        if (plans.size > 20) plans.delete(plans.keys().next().value);
        return { ok: true, planId, plan };
      } catch (error) {
        return { ok: false, failure: failureOf(error) };
      }
    },
    deploy(planId) {
      const saved = plans.get(planId);
      if (!saved) throw new StepError(L('That plan is no longer current. Review the plan again.', '呢個計劃過咗期，請重新檢查計劃。'));
      if ([...jobs.values()].some((j) => j.kind === 'deploy')) throw new StepError(L('A deployment is already running.', '已經有一個部署行緊。'));
      plans.delete(planId);
      const plugin = target(saved.id);
      return startJob('deploy', { target: saved.id }, async (ctx) => {
        for (const step of saved.plan.steps) ctx.step(step.id, 'pending', step.detail);
        const done = await plugin.deploy(ctx, saved.plan, saved.values);
        if (!done?.record) throw new StepError('The target finished without an instance record.');
        const stored = base.registry.add({ status: 'ready', ...done.record, target: saved.id });
        return { title: done.title, url: done.url, ssh: done.ssh, notes: done.notes ?? [], record: stored };
      }, saved.secretValues);
    },
    cancel(jobId) {
      jobs.get(jobId)?.abort.abort();
    },
    answer(confirmId, yes) {
      questions.get(confirmId)?.(yes);
    },
    wait: (jobId) => jobs.get(jobId)?.finished,

    instances() {
      return base.registry.list().map((r) => ({ ...r, actions: Object.keys(targets.find((t) => t.id === r.target)?.actions ?? {}) }));
    },
    async health(instanceId) {
      const item = record(instanceId);
      const check = target(item.target).actions.health;
      const at = new Date().toISOString();
      if (!check) return { ok: false, checkedAt: at, detail: L('This target has no health check.', '呢個目標冇健康檢查。') };
      try {
        return { checkedAt: at, ...(await check(quietCtx(), item)) };
      } catch (error) {
        return { ok: false, checkedAt: at, detail: error instanceof StepError ? error.text : String(error.message ?? error) };
      }
    },
    async removal(instanceId) {
      const item = record(instanceId);
      const preview = target(item.target).removal;
      if (preview) return preview(quietCtx(), item);
      return { removes: item.creates ?? [{ kind: 'instance', name: item.name }], data: [] };
    },
    action(instanceId, name, options = {}) {
      const item = record(instanceId);
      if (!ACTIONS.includes(name)) throw new Error(`Unknown action: ${name}`);
      const run = target(item.target).actions[name];
      if (!run) throw new Error(`This target cannot ${name}.`);
      if ([...jobs.values()].some((j) => j.instanceId === instanceId)) throw new StepError(L('This instance is busy.', '呢個執行個體忙緊。'));
      const clean = { deleteData: options.deleteData === true, tail: 200 };
      const job = startJob('action', { instanceId, action: name }, async (ctx) => {
        const done = (await run(ctx, item, clean)) ?? {};
        if (name === 'remove' && done.forget !== false) base.registry.remove(instanceId);
        else if (done.record) base.registry.add({ ...done.record, target: item.target });
        return done;
      });
      jobs.get(job.jobId).instanceId = instanceId;
      return job;
    },
  };
}
