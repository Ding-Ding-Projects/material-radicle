// Writes a small CD image holding a few files in its top folder, with long names (Joliet), which is
// where Windows Setup looks for its answer file. Each listing must fit in one 2048 byte sector.
const SECTOR = 2048;
const FIRST_FILE = 25;

const both16 = (b, at, v) => { b.writeUInt16LE(v, at); b.writeUInt16BE(v, at + 2); };
const both32 = (b, at, v) => { b.writeUInt32LE(v, at); b.writeUInt32BE(v, at + 4); };
const ucs2 = (text) => Buffer.from(text, 'utf16le').swap16();

function entry(name, sector, size, folder, when) {
  const b = Buffer.alloc(33 + name.length + (name.length % 2 ? 0 : 1));
  b[0] = b.length;
  both32(b, 2, sector);
  both32(b, 10, size);
  b.set([when.getUTCFullYear() - 1900, when.getUTCMonth() + 1, when.getUTCDate(), when.getUTCHours(), when.getUTCMinutes(), when.getUTCSeconds(), 0], 18);
  b[25] = folder ? 2 : 0;
  both16(b, 28, 1);
  b[32] = name.length;
  name.copy(b, 33);
  return b;
}

function volume(type, label, total, root, table, when, joliet) {
  const b = Buffer.alloc(SECTOR);
  b[0] = type;
  b.write('CD001', 1, 'latin1');
  b[6] = 1;
  const text = (at, length, value) => {
    const bytes = joliet ? ucs2(value.padEnd(length / 2).slice(0, length / 2)) : Buffer.from(value.padEnd(length).slice(0, length), 'latin1');
    bytes.copy(b, at);
  };
  text(8, 32, '');
  text(40, 32, label);
  both32(b, 80, total);
  if (joliet) b.write('%/E', 88, 'latin1');
  both16(b, 120, 1);
  both16(b, 124, 1);
  both16(b, 128, SECTOR);
  both32(b, 132, 10);
  b.writeUInt32LE(table, 140);
  b.writeUInt32BE(table + 1, 148);
  entry(Buffer.from([0]), root, SECTOR, true, when).copy(b, 156);
  for (const [at, length] of [[190, 128], [318, 128], [446, 128], [574, 128]]) text(at, length, '');
  b[881] = 1;
  return b;
}

/** `files` are { name, data }. Returns the whole image as one buffer. */
export function isoImage(label, files, when = new Date()) {
  const sorted = [...files].sort((a, b) => (a.name.toUpperCase() < b.name.toUpperCase() ? -1 : 1));
  let next = FIRST_FILE;
  const placed = sorted.map((f) => { const at = next; next += Math.max(1, Math.ceil(f.data.length / SECTOR)); return { ...f, at }; });
  const out = Buffer.alloc(next * SECTOR);
  const put = (sector, bytes) => bytes.copy(out, sector * SECTOR);
  const listing = (root, name) => {
    const b = Buffer.concat([entry(Buffer.from([0]), root, SECTOR, true, when), entry(Buffer.from([1]), root, SECTOR, true, when),
      ...placed.map((f) => entry(name(f.name), f.at, f.data.length, false, when))]);
    if (b.length > SECTOR) throw new Error('Too many files for this image.');
    return b;
  };
  const pathTable = (root, big) => {
    const b = Buffer.alloc(10);
    b[0] = 1;
    if (big) { b.writeUInt32BE(root, 2); b.writeUInt16BE(1, 6); } else { b.writeUInt32LE(root, 2); b.writeUInt16LE(1, 6); }
    return b;
  };
  put(16, volume(1, label, next, 23, 19, when, false));
  put(17, volume(2, label, next, 24, 21, when, true));
  put(18, Buffer.from('\xffCD001\x01', 'latin1'));
  for (const [sector, root] of [[19, 23], [21, 24]]) { put(sector, pathTable(root, false)); put(sector + 1, pathTable(root, true)); }
  put(23, listing(23, (n) => Buffer.from(`${n.toUpperCase()};1`, 'latin1')));
  put(24, listing(24, (n) => ucs2(n)));
  for (const f of placed) put(f.at, f.data);
  return out;
}
