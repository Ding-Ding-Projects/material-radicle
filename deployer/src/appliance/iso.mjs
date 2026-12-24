// A very small ISO 9660 writer for a cloud-init "NoCloud" seed disk: a few files in the root.
const SECTOR = 2048;

const both32 = (n) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32BE(n, 4); return b; };
const both16 = (n) => { const b = Buffer.alloc(4); b.writeUInt16LE(n, 0); b.writeUInt16BE(n, 2); return b; };

function record(name, sector, size, isFolder) {
  const length = 33 + name.length + (name.length % 2 ? 0 : 1);
  const out = Buffer.alloc(length);
  out[0] = length;
  both32(sector).copy(out, 2);
  both32(size).copy(out, 10);
  out[25] = isFolder ? 2 : 0;
  both16(1).copy(out, 28);
  out[32] = name.length;
  name.copy(out, 33);
  return out;
}

// files: { 'meta-data': '...', 'user-data': '...' }. Linux shows the names in lower case.
export function isoImage(volume, files) {
  const list = Object.entries(files).map(([name, text]) => ({ name: Buffer.from(`${name.toUpperCase()};1`, 'ascii'), data: Buffer.from(text, 'utf8') })).sort((a, b) => Buffer.compare(a.name, b.name));
  const ROOT = 20;
  let next = ROOT + 1;
  for (const file of list) {
    file.sector = next;
    next += Math.max(1, Math.ceil(file.data.length / SECTOR));
  }
  const out = Buffer.alloc(next * SECTOR);
  const root = [record(Buffer.from([0]), ROOT, SECTOR, true), record(Buffer.from([1]), ROOT, SECTOR, true), ...list.map((f) => record(f.name, f.sector, f.data.length, false))];
  Buffer.concat(root).copy(out, ROOT * SECTOR);

  const pvd = out.subarray(16 * SECTOR, 17 * SECTOR);
  pvd[0] = 1;
  pvd.write('CD001', 1, 'ascii');
  pvd[6] = 1;
  pvd.fill(' ', 8, 72).fill(' ', 190, 813);
  pvd.write(volume, 40, 32, 'ascii');
  both32(next).copy(pvd, 80);
  both16(1).copy(pvd, 120);
  both16(1).copy(pvd, 124);
  both16(SECTOR).copy(pvd, 128);
  both32(10).copy(pvd, 132);
  pvd.writeUInt32LE(18, 140);
  pvd.writeUInt32BE(19, 148);
  record(Buffer.from([0]), ROOT, SECTOR, true).copy(pvd, 156);
  pvd[881] = 1;

  const end = out.subarray(17 * SECTOR, 18 * SECTOR);
  end[0] = 255;
  end.write('CD001', 1, 'ascii');
  end[6] = 1;

  for (const [sector, big] of [[18, false], [19, true]]) {
    const table = out.subarray(sector * SECTOR, sector * SECTOR + 10);
    table[0] = 1;
    if (big) { table.writeUInt32BE(ROOT, 2); table.writeUInt16BE(1, 6); } else { table.writeUInt32LE(ROOT, 2); table.writeUInt16LE(1, 6); }
  }
  for (const file of list) file.data.copy(out, file.sector * SECTOR);
  return out;
}
