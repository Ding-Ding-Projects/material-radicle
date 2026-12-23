// Filtering shared by the issue and patch lists.
export interface Filterable { title: string; labels: string[]; assignees: { id: string }[]; author: { id: string; alias?: string }; state: string; reason?: string }
export interface Filters { label: string; assignee: string; reason: string }
export const noFilters = (): Filters => ({ label: '', assignee: '', reason: '' });

export function applyFilters<T extends Filterable>(list: T[], f: Filters, match: (text: string) => boolean): T[] {
  return list.filter((x) =>
    (!f.label || x.labels.includes(f.label)) &&
    (!f.assignee || (f.assignee === '-' ? !x.assignees.length : x.assignees.some((a) => a.id === f.assignee))) &&
    (!f.reason || (f.reason === 'solved') === (x.reason === 'solved')) &&
    match(`${x.title} ${x.labels.join(' ')} ${x.author.alias ?? x.author.id}`));
}
