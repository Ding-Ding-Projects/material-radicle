// "For the curious": below the progress of a job, small files that say how far it is. Each file is
// one reading, built from the few fields named here and nothing else: no names, paths, messages,
// logs or addresses. Saving one never touches the job.
import { nothing, render } from 'lit';
import { html } from './words';
import { tp } from './i18n';
import { settings } from './settings';
import { btn, plain } from './c';
import { download } from './exports';

export type CuriousState = 'waiting' | 'running' | 'paused' | 'done' | 'failed' | 'cancelled' | 'skipped';
export interface CuriousStage { stage: string; state: CuriousState; done?: number; total?: number; unit?: string; at?: number }
export interface Snapshot {
  /** What kind of work it is, in plain fixed English. */
  job: string;
  state: CuriousState;
  stages: CuriousStage[];
  done?: number; total?: number; unit?: string;
  started?: number; ended?: number;
  /** The last result that was checked: an image digest or a commit id. */
  reference?: string;
}

// Only short fixed wording passes. A path, an address, a name with @ or a long text does not.
const words = (s: unknown): string | null => (typeof s === 'string' && /^[A-Z][A-Za-z0-9 ,.'()+-]{0,79}$/.test(s) && !/\.\w{2,}|\b[0-9a-f]{12,}\b/.test(s) ? s : null);
const count = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null);
const unit = (s: unknown): string | null => (typeof s === 'string' && /^[a-z]{1,16}$/.test(s) ? s : null);
const time = (n: unknown): string | null => (typeof n === 'number' && n > 0 && n < 8.64e15 ? new Date(n).toISOString() : null);
const reference = (s: unknown): string | null => (typeof s === 'string' && /^(sha256:[0-9a-f]{64}|[0-9a-f]{40})$/.test(s) ? s : null);
const STATES: CuriousState[] = ['waiting', 'running', 'paused', 'done', 'failed', 'cancelled', 'skipped'];
const state = (s: unknown): CuriousState | null => (STATES.includes(s as CuriousState) ? (s as CuriousState) : null);

/** The record every file is written from. What is not known is null, never a guess. */
export function record(s: Snapshot, now = Date.now()) {
  const stages = s.stages.slice(0, 200).map((x, i) => ({ number: i + 1, stage: words(x.stage), state: state(x.state), done: count(x.done), total: count(x.total), unit: unit(x.unit), at: time(x.at) }));
  const current = stages.find((x) => x.state === 'running') ?? null;
  return {
    format: 'material-radicle-progress', version: 1, purpose: 'Inspection only. Nothing in this file runs or changes the job. An empty value means unavailable.', recorded_at: time(now), job: words(s.job), state: state(s.state),
    current_stage: current && { number: current.number, stage: current.stage },
    counted: { done: count(s.done), total: count(s.total), unit: unit(s.unit) }, started_at: time(s.started), ended_at: time(s.ended),
    last_verified_reference: reference(s.reference), stages,
  };
}
type Rec = ReturnType<typeof record>;
const said = (v: unknown): string => (v === null || v === undefined ? 'unavailable' : String(v));

export const FORMATS = {
  json: { ext: 'json', type: 'application/json', name: 'JSON', about: () => tp('Every counted field and stage.', '所有數到嘅欄位同階段。'), write: (r: Rec) => `${JSON.stringify(r, null, 2)}\n` },
  csv: { ext: 'csv', type: 'text/csv', name: 'CSV', about: () => tp('One row for each stage.', '每個階段一行。'),
    write: (r: Rec) => ['recorded_at,number,stage,state,done,total,unit,at', ...r.stages.map((x) => [r.recorded_at, x.number, x.stage === null ? 'unavailable' : `"${x.stage}"`, ...[x.state, x.done, x.total, x.unit, x.at].map(said)].join(','))].join('\r\n') + '\r\n' },
  dockerfile: { ext: 'Dockerfile', type: 'text/plain', name: 'Dockerfile', about: () => tp('A record written as an empty image. It builds and runs nothing.', '寫成空映像嘅記錄，唔會建立或者執行任何嘢。'),
    write: (r: Rec) => ['# Inspection record of an image job. It is empty on purpose: it installs, copies and runs nothing.', 'FROM scratch', ...labels(r).map(([k, v]) => `LABEL progress.${k}=${JSON.stringify(v)}`), ''].join('\n') },
  compose: { ext: 'compose.yaml', type: 'application/yaml', name: 'Compose', about: () => tp('A record with no services, so nothing can start.', '冇任何服務嘅記錄，所以冇嘢會啟動。'),
    write: (r: Rec) => ['# Inspection record of an image job. It has no services on purpose, so nothing starts.', 'services: {}', 'x-progress:', ...labels(r).map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`), '  stages:', ...r.stages.map((x) => `    - ${JSON.stringify(`${x.number} ${said(x.stage)}: ${said(x.state)}`)}`), ''].join('\n') },
};
export type CuriousFormat = keyof typeof FORMATS;
const labels = (r: Rec): [string, string][] => [['recorded_at', said(r.recorded_at)], ['job', said(r.job)], ['state', said(r.state)], ['current_stage', said(r.current_stage?.stage ?? null)], ['done', said(r.counted.done)], ['total', said(r.counted.total)], ['unit', said(r.counted.unit)], ['last_verified_reference', said(r.last_verified_reference)]];

export type Saved = 'saved' | 'handed' | 'cancelled' | 'failed';
/** Saves through the system's own save window where there is one; it asks before it replaces a file. */
export async function save(name: string, text: string, type: string): Promise<Saved> {
  const pick = (globalThis as unknown as { showSaveFilePicker?: (o: object) => Promise<{ createWritable(): Promise<{ write(t: string): Promise<void>; close(): Promise<void> }> }> }).showSaveFilePicker;
  if (pick) {
    try {
      const out = await (await pick({ suggestedName: name })).createWritable();
      await out.write(text); await out.close();
      return 'saved';
    } catch (e) {
      const why = (e as Error).name;
      if (why === 'AbortError') return 'cancelled';
      if (why !== 'SecurityError' && why !== 'NotAllowedError') return 'failed';
    }
  }
  try { download(name, text, type); return 'handed'; } catch { return 'failed'; }
}
const OUTCOME: Record<Saved, () => string> = {
  saved: () => tp('Saved.', '儲存咗。'), handed: () => tp('Handed to your downloads.', '交咗俾下載。'),
  cancelled: () => tp('Nothing was saved.', '冇儲存。'), failed: () => tp('The file could not be written. The job is not affected.', '寫唔到個檔。份工作唔受影響。'),
};

const Base = (typeof HTMLElement === 'undefined' ? class {} : HTMLElement) as typeof HTMLElement;
class Curious extends Base {
  private reader?: () => Snapshot;
  private outcome = '';
  images = false;
  set read(fn: () => Snapshot) { this.reader = fn; this.draw(); }
  connectedCallback() { this.draw(); }
  private draw() {
    if (!this.isConnected || !this.reader) return;
    const list = (Object.keys(FORMATS) as CuriousFormat[]).filter((f) => this.images || f === 'json' || f === 'csv');
    render(html`<details class="curious"><summary>${tp('For the curious', '俾好奇嘅你')}</summary>
      <p class="help">${tp('How far this is, as a file to look at. It holds counts and times only, and does not touch the job.', '去到邊，存做檔案俾你睇。入面淨係有數目同時間，唔會郁到份工作。')}</p>
      <ul class="curious-list">${list.map((f) => html`<li>${btn(FORMATS[f].name, () => void this.save(f), { kind: 'outlined', icon: plain() ? undefined : 'download', title: tp(`Save the progress as ${FORMATS[f].name}`, `將進度存做 ${FORMATS[f].name}`) })}<span>${FORMATS[f].about()}</span></li>`)}</ul>
      <p role="status" class="help">${this.outcome || nothing}</p></details>`, this);
  }
  private async save(f: CuriousFormat) {
    const now = Date.now(), r = record(this.reader!(), now); // one reading for the whole file
    const result = await save(`progress-${new Date(now).toISOString().slice(0, 19).replace(/:/g, '-')}.${FORMATS[f].ext}`, FORMATS[f].write(r), FORMATS[f].type);
    this.outcome = `${FORMATS[f].name}: ${OUTCOME[result]()}`;
    this.draw();
  }
}
if (typeof customElements !== 'undefined' && !customElements.get('mr-curious')) customElements.define('mr-curious', Curious);

/** The section itself. `images` adds the two records for work on a container image. */
export const curious = (read: () => Snapshot, images = false) => html`<mr-curious lang=${settings.get().language === 'yue' ? 'yue-Hant-HK' : 'en'} .images=${images} .read=${read}></mr-curious>`;
