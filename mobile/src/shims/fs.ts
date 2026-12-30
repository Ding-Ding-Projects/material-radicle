// The list of saved hosts (names and addresses, no secrets) stays in the page's own storage.
export const mkdir = async (): Promise<void> => {};
export async function readFile(name: string): Promise<string> { const s = localStorage.getItem(name); if (s === null) throw new Error('Nothing saved yet.'); return s; }
export const writeFile = async (name: string, text: string): Promise<void> => { localStorage.setItem(name, text); };
