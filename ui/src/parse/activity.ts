// Node log lines and node events.
import { lines } from './table';

export const LEVELS = ['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'] as const;
export type Level = (typeof LEVELS)[number];
export interface LogLine { time: string; level: Level | ''; target: string; message: string }

export function parseLogs(output: string): LogLine[] {
  const out: LogLine[] = [];
  for (const line of lines(output)) {
    if (!line.trim()) continue;
    const m = /^(\d{4}-\d\d-\d\dT\S+)\s+(ERROR|WARN|INFO|DEBUG|TRACE)\s+(\S+)\s+(.*)$/.exec(line);
    if (m) out.push({ time: m[1], level: m[2] as Level, target: m[3], message: m[4] });
    // A line without a time belongs to the entry above it (for example a panic trace).
    else if (out.length) out[out.length - 1].message += `\n${line}`;
    else out.push({ time: '', level: '', target: '', message: line });
  }
  return out;
}

/** Entries at `min` severity or worse whose text the matcher accepts. */
export function filterLogs(entries: LogLine[], min: Level | 'all', test: (v: string) => boolean): LogLine[] {
  const max = min === 'all' ? LEVELS.length : LEVELS.indexOf(min);
  return entries.filter((e) => (min === 'all' || (e.level !== '' && LEVELS.indexOf(e.level) <= max)) && test(`${e.level} ${e.target} ${e.message}`));
}

export interface NodeEvent { kind: string; details: [string, string][]; text: string }

/** Events that are JSON objects are broken into fields; anything else stays as the line rad wrote. */
export function parseEvents(output: string): NodeEvent[] {
  const out: NodeEvent[] = [];
  for (const line of lines(output)) {
    const text = line.trim();
    if (!text || /timed out reading from control socket|^No events in that time/i.test(text)) continue;
    let value: unknown;
    try { value = JSON.parse(text); } catch { value = null; }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const { type, ...rest } = value as Record<string, unknown>;
      out.push({ kind: typeof type === 'string' ? type : 'event', details: Object.entries(rest).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]), text });
    } else out.push({ kind: '', details: [], text });
  }
  return out;
}
