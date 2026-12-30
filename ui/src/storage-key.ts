// Each program that shares these parts keeps its own records. The website lives at the same address
// as the demo app, so it names its records differently and neither changes the other's.
export const own = (key: string): string => `${(globalThis as { MR_STORE?: string }).MR_STORE ?? ''}${key}`;
