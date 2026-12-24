// `rad inbox list`: one boxed table per repository. A row starts with the notification id, which is
// what `rad inbox show` and `rad inbox clear` take; a "●" after it marks an unread item. The rest of
// the row is shown as rad wrote it.
import { boxRow, lines } from './table';

export interface InboxItem { id: string; unread: boolean; text: string }
export interface InboxGroup { repository: string; items: InboxItem[] }
export interface Inbox { groups: InboxGroup[]; empty: boolean; unread: number; total: number; unreadable: boolean }

/** The type column of a row, in GitHub words. Titles and names are left alone. */
export const inboxText = (text: string, github: boolean): string => (github ? text.replace(/^patch(?=\s)/, 'pull request') : text);

export function parseInbox(output: string): Inbox {
  const groups: InboxGroup[] = [];
  let group: InboxGroup | null = null;
  let wantTitle = false;
  let skipped = false;
  for (const line of lines(output)) {
    if (/^\s*╭/.test(line)) { wantTitle = true; group = null; continue; }
    const row = boxRow(line);
    if (row === null || !row) continue;
    const item = /^(●\s*)?(\d{1,9})\s+(●\s*)?(.+)$/.exec(row);
    if (item) {
      if (!group) { group = { repository: 'Notifications', items: [] }; groups.push(group); }
      group.items.push({ id: item[2], unread: !!(item[1] || item[3]), text: item[4].replace(/\s{2,}/g, '  ').trim() });
      wantTitle = false;
    } else if (wantTitle) {
      group = { repository: row, items: [] };
      groups.push(group);
      wantTitle = false;
    } else skipped = true;
  }
  const found = groups.filter((g) => g.items.length);
  const items = found.flatMap((g) => g.items);
  const empty = !output.trim() || /inbox is empty/i.test(output);
  return { groups: found, empty, unread: items.filter((i) => i.unread).length, total: items.length, unreadable: !empty && (skipped || !items.length) };
}
