// What is wrong with a value while it is being typed. An empty string means nothing is wrong.
export const checkRid = (v: string): string => (!v ? '' : !v.startsWith('rad:z') ? 'guide.rid.prefix' : !/^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/.test(v) ? 'guide.rid.chars' : '');
export const checkFolder = (v: string): string => (!v ? '' : /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/.test(v) ? '' : 'guide.folder.bad');
