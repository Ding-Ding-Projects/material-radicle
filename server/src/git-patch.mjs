// Builds a patch for one hunk, or some of its lines, from a diff that git itself produced. The
// browser only says which hunk and which lines; it never sends patch text to be applied.

/** Splits a one-file unified diff into its header and hunks. */
export function parseDiff(text) {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  const header = [];
  const hunks = [];
  for (const line of lines) {
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(line);
    if (m) hunks.push({ header: line, oldStart: +m[1], newStart: +m[2], context: m[3], lines: [] });
    else if (hunks.length) hunks[hunks.length - 1].lines.push(line);
    else header.push(line);
  }
  return { header, hunks };
}

/**
 * The patch for one hunk. `selected` lists line numbers within the hunk (null means all of it).
 * `reverse` is for patches applied with -R (unstage and discard).
 */
export function buildPatch(diff, hunkIndex, selected, reverse) {
  const hunk = diff.hunks[hunkIndex];
  if (!hunk) return null;
  const pick = selected === null ? null : new Set(selected);
  // Gather each line with its "no newline at end of file" marker.
  const items = [];
  hunk.lines.forEach((text, index) => {
    if (text.startsWith('\\')) { if (items.length) items[items.length - 1].noEol = text; }
    else items.push({ kind: text[0] || ' ', body: text.slice(1), index, noEol: '' });
  });
  const kept = [];
  let changes = 0;
  for (const it of items) {
    if (it.kind === ' ') { kept.push(it); continue; }
    if (!pick || pick.has(it.index)) { kept.push(it); changes++; continue; }
    // An unselected line either stays as it is (context) or is left out entirely.
    const stays = reverse ? it.kind === '+' : it.kind === '-';
    if (stays) kept.push({ ...it, kind: ' ' });
  }
  if (!changes) return null;
  const out = [];
  let oldCount = 0;
  let newCount = 0;
  kept.forEach((it, i) => {
    // A context line without a final newline cannot have lines after it on one side only.
    const later = it.kind === ' ' && it.noEol ? kept.slice(i + 1) : [];
    const moreOld = later.some((x) => x.kind !== '+');
    const moreNew = later.some((x) => x.kind !== '-');
    if (moreOld !== moreNew) {
      out.push(`-${it.body}`, ...(moreOld ? [] : [it.noEol]), `+${it.body}`, ...(moreNew ? [] : [it.noEol]));
      oldCount++;
      newCount++;
      return;
    }
    out.push(it.kind + it.body);
    // A line stays unterminated only if nothing follows it on the side or sides it is on.
    const followed = it.noEol && kept.slice(i + 1).some((x) => (it.kind !== '+' && x.kind !== '+') || (it.kind !== '-' && x.kind !== '-'));
    if (it.noEol && !followed) out.push(it.noEol);
    if (it.kind !== '+') oldCount++;
    if (it.kind !== '-') newCount++;
  });
  const oldStart = oldCount === 0 ? 0 : Math.max(hunk.oldStart, 1);
  const newStart = newCount === 0 ? 0 : Math.max(hunk.newStart, 1);
  return [...diff.header, `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@${hunk.context}`, ...out].join('\n') + '\n';
}
