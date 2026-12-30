// What Storage needs from the phone's disk and key store. native.ts talks to the phone; the tests
// use a folder that can fail at any step.
export interface Writer { append(data: Uint8Array): Promise<void>; /** Waits until the bytes are really on the disk. */ close(): Promise<void>; abort(): Promise<void> }
export interface Disk {
  list(): Promise<{ name: string; size: number }[]>;
  read(name: string, offset: number, length: number): Promise<Uint8Array>;
  /** Starts a file from nothing, replacing one of the same name. */
  create(name: string): Promise<Writer>;
  /** Puts a finished file in its place in one step. */
  rename(from: string, to: string): Promise<void>;
  remove(name: string): Promise<void>;
  free(): Promise<number>;
}
/** The phone's own key store. `guarded` asks for the face or fingerprint each time it is read. */
export interface KeyStore {
  save(value: string, guarded: boolean): Promise<void>;
  /** The kept value, or null when there is none, the phone refused, or the person cancelled. */
  load(): Promise<string | null>;
  remove(): Promise<void>;
  state(): Promise<'none' | 'open' | 'guarded'>;
}
/** Something that can be read from any place: a chosen file, or one in Storage. */
export interface Source { size: number; read(offset: number, length: number): Promise<Uint8Array> }
export const fromBlob = (b: Blob): Source => ({ size: b.size, read: async (o, n) => new Uint8Array(await b.slice(o, o + n).arrayBuffer()) });
