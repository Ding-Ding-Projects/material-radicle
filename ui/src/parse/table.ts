// Helpers for the boxed text tables rad prints. Only the content is read, never column positions,
// because the padding between columns is not something we can rely on.

/** Removes terminal colour codes. */
export function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
}

/** The text inside a `│ … │` row, or null for any other line. */
export function boxRow(line: string): string | null {
  const m = /^\s*│(.*?)│?\s*$/.exec(line);
  return m ? m[1].trim() : null;
}

export function lines(output: string): string[] {
  return stripAnsi(output).split(/\r?\n/);
}
