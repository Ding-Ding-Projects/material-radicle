// Every piece of work the app does is a job with timed steps, so the confusion tab can say
// exactly what is happening right now, what waits, and what failed.
export interface JobStep { label: string; at: number }
export interface Job { id: number; kind: string; title: string; steps: JobStep[]; state: 'running' | 'queued' | 'done' | 'failed'; error?: string; waitsOn?: string; started: number; ended?: number }

type Listener = () => void;

class Jobs {
  private list: Job[] = [];
  private next = 1;
  private listeners = new Set<Listener>();
  start(kind: string, title: string, steps: string[] = []): number {
    const now = Date.now();
    const job: Job = { id: this.next++, kind, title, steps: steps.map((label) => ({ label, at: now })), state: 'running', started: now };
    this.list.unshift(job);
    this.trim();
    this.emit();
    return job.id;
  }
  queue(kind: string, title: string, waitsOn: string): number {
    const id = this.start(kind, title);
    const j = this.find(id)!;
    j.state = 'queued';
    j.waitsOn = waitsOn;
    this.emit();
    return id;
  }
  step(id: number, label: string): void {
    const j = this.find(id);
    if (!j) return;
    if (j.state === 'queued') { j.state = 'running'; j.waitsOn = undefined; }
    j.steps.push({ label, at: Date.now() });
    this.emit();
  }
  finish(id: number): void {
    const j = this.find(id);
    if (!j) return;
    j.state = 'done';
    j.ended = Date.now();
    j.steps.push({ label: 'Finished', at: j.ended });
    this.emit();
  }
  fail(id: number, error: string): void {
    const j = this.find(id);
    if (!j) return;
    j.state = 'failed';
    j.error = error;
    j.ended = Date.now();
    j.steps.push({ label: 'Failed', at: j.ended });
    this.emit();
  }
  all(): Job[] { return this.list; }
  running(): Job[] { return this.list.filter((j) => j.state === 'running'); }
  queued(): Job[] { return this.list.filter((j) => j.state === 'queued'); }
  failed(): Job[] { return this.list.filter((j) => j.state === 'failed').slice(0, 20); }
  done(): Job[] { return this.list.filter((j) => j.state === 'done').slice(0, 20); }
  subscribe(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  private find(id: number) { return this.list.find((j) => j.id === id); }
  private trim() { if (this.list.length > 300) this.list = this.list.filter((j) => j.state === 'running' || j.state === 'queued').concat(this.list.filter((j) => j.state !== 'running' && j.state !== 'queued').slice(0, 200)); }
  private emit() { for (const l of this.listeners) l(); }
}

export const jobs = new Jobs();
