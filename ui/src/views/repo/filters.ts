// Filtering shared by the issue and patch lists.
export interface Filterable { title: string; labels: string[]; assignees: { id: string }[]; author: { id: string; alias?: string }; state: string; reason?: string }
export type Order = 'newest' | 'oldest' | 'comments';
export interface Filters { label: string; assignee: string; reason: string; author: string; sort: Order }
export const noFilters = (): Filters => ({ label: '', assignee: '', reason: '', author: '', sort: 'newest' });

export function applyFilters<T extends Filterable>(list: T[], f: Filters, match: (text: string) => boolean): T[] {
  return list.filter((x) =>
    (!f.label || x.labels.includes(f.label)) &&
    (!f.assignee || (f.assignee === '-' ? !x.assignees.length : x.assignees.some((a) => a.id === f.assignee))) &&
    (!f.author || x.author.id === f.author) &&
    (!f.reason || (f.reason === 'solved') === (x.reason === 'solved')) &&
    match(`${x.title} ${x.labels.join(' ')} ${x.author.alias ?? x.author.id}`));
}

export function sortItems<T extends { timestamp: number }>(list: T[], order: Order, comments: (x: T) => number): T[] {
  return [...list].sort((a, b) => (order === 'oldest' ? a.timestamp - b.timestamp : order === 'comments' ? comments(b) - comments(a) || b.timestamp - a.timestamp : b.timestamp - a.timestamp));
}
