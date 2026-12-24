// What the converter can read and write on this device. One table drives the queue, the formats
// page and the tests, so the list cannot promise more than the converter does.

export type Kind = 'documents' | 'images' | 'audio' | 'video' | 'archives' | 'data' | 'code' | 'binary';
export interface Format { id: string; name: string; reads: string; kind: Kind; to: string[]; missing?: string }

const f = (id: string, name: string, reads: string, kind: Kind, to: string[], missing?: string): Format => ({ id, name, reads, kind, to, missing });
const data = (...to: string[]) => [...to, 'base64'];

export const FORMATS: Format[] = [
  f('pdf', 'PDF', 'pdf', 'documents', data()),
  f('markdown', 'Markdown', 'md', 'documents', data('html', 'text')),
  f('html', 'HTML', 'html htm', 'documents', data('markdown', 'text')),
  f('text', 'Plain text', 'txt log', 'documents', data('html', 'markdown', 'utf-16', 'lf', 'crlf', 'spaces', 'tabs')),
  f('docx', 'Word', 'docx', 'documents', [], 'LibreOffice'),
  f('odt', 'OpenDocument text', 'odt', 'documents', [], 'LibreOffice'),
  f('rtf', 'Rich text', 'rtf', 'documents', [], 'LibreOffice'),
  f('epub', 'E-book', 'epub', 'documents', [], 'Pandoc'),
  f('png', 'PNG', 'png', 'images', data('jpeg', 'webp', 'ico', 'png')),
  f('jpeg', 'JPEG', 'jpg jpeg', 'images', data('png', 'webp', 'ico')),
  f('webp', 'WebP', 'webp', 'images', data('png', 'jpeg', 'ico')),
  f('svg', 'SVG', 'svg', 'images', data('png', 'jpeg', 'webp')),
  f('gif', 'GIF', 'gif', 'images', data('png', 'jpeg')),
  f('bmp', 'BMP', 'bmp', 'images', data('png', 'jpeg', 'webp')),
  f('avif', 'AVIF', 'avif', 'images', data('png', 'jpeg', 'webp')),
  f('ico', 'Icon', 'ico', 'images', data('png')),
  f('heic', 'iPhone photo', 'heic heif', 'images', [], 'libheif'),
  f('tiff', 'TIFF', 'tif tiff', 'images', [], 'libtiff'),
  f('raw', 'Camera raw', 'cr2 cr3 nef arw dng', 'images', [], 'LibRaw'),
  f('wav', 'WAV', 'wav', 'audio', data('wav')),
  f('mp3', 'MP3', 'mp3', 'audio', data('wav')),
  f('flac', 'FLAC', 'flac', 'audio', data('wav')),
  f('ogg', 'Ogg Vorbis and Opus', 'ogg oga opus', 'audio', data('wav')),
  f('m4a', 'AAC', 'm4a aac', 'audio', data('wav')),
  f('wma', 'Windows Media', 'wma wmv', 'audio', [], 'FFmpeg'),
  f('mp4', 'MP4 video', 'mp4 m4v', 'video', data('still-png', 'still-jpeg')),
  f('webm', 'WebM video', 'webm', 'video', data('still-png', 'still-jpeg')),
  f('mkv', 'Matroska', 'mkv', 'video', [], 'FFmpeg'),
  f('mov', 'QuickTime', 'mov', 'video', [], 'FFmpeg'),
  f('zip', 'ZIP', 'zip', 'archives', data('tar', 'targz')),
  f('tar', 'TAR', 'tar', 'archives', data('zip', 'targz')),
  f('targz', 'TAR.GZ', 'tgz tar.gz', 'archives', data('zip', 'tar')),
  f('gzip', 'GZIP', 'gz', 'archives', data('unpacked')),
  f('7z', '7z', '7z', 'archives', [], '7-Zip'),
  f('rar', 'RAR', 'rar', 'archives', [], '7-Zip'),
  f('zst', 'Zstandard', 'zst', 'archives', [], 'zstd'),
  f('csv', 'CSV', 'csv', 'data', data('json', 'ndjson', 'tsv', 'yaml')),
  f('tsv', 'TSV', 'tsv', 'data', data('csv', 'json', 'ndjson')),
  f('json', 'JSON', 'json', 'data', data('csv', 'yaml', 'toml', 'xml', 'ndjson', 'json-2', 'json-4', 'json-min')),
  f('ndjson', 'NDJSON', 'ndjson jsonl', 'data', data('csv', 'json')),
  f('yaml', 'YAML', 'yaml yml', 'data', data('json', 'toml')),
  f('toml', 'TOML', 'toml', 'data', data('json', 'yaml')),
  f('xml', 'XML', 'xml', 'data', data('json')),
  f('xlsx', 'Excel', 'xlsx xls', 'data', [], 'a spreadsheet reader'),
  f('parquet', 'Parquet', 'parquet', 'data', [], 'a Parquet reader'),
  f('code', 'Source code', 'ts js py rs go c h cpp java css sh', 'code', data('lf', 'crlf', 'spaces', 'tabs', 'utf-16')),
  f('base64', 'Base64', 'b64 base64', 'binary', ['original']),
  f('hex', 'Hex', 'hex', 'binary', ['original']),
  f('base32', 'Base32', 'b32', 'binary', ['original']),
  f('ascii85', 'Ascii85', 'a85 ascii85', 'binary', ['original']),
  f('binary', 'Other file', 'any', 'binary', ['base64', 'hex', 'base32', 'ascii85', 'gzip']),
];

export const byId = (id: string): Format => FORMATS.find((x) => x.id === id) ?? FORMATS[FORMATS.length - 1];

export interface Target { id: string; name: string; ext: string; en: string; yue: string; lost?: [string, string] }
const to = (id: string, name: string, ext: string, en: string, yue: string, lost?: [string, string]): Target => ({ id, name, ext, en, yue, lost });
const NOTES: [string, string] = ['Camera and place notes in the file', '檔案入面嘅相機同地點資料'];
const STYLE: [string, string] = ['Layout and styling', '版面同樣式'];

export const TARGETS: Record<string, Target> = Object.fromEntries([
  to('png', 'PNG', 'png', 'Same pixels, packed again', '像素一樣，重新打包', NOTES),
  to('jpeg', 'JPEG', 'jpg', 'Small, no see-through parts', '細，冇透明位', ['See-through parts, fine detail and camera notes', '透明位、細節同相機資料']),
  to('webp', 'WebP', 'webp', 'Smaller, for the web', '更細，啱上網', ['Fine detail and camera notes', '細節同相機資料']),
  to('ico', 'ICO', 'ico', 'App icon, up to 256 px', '程式圖示，最大 256 px', ['Size above 256 px', '大過 256 px 嘅尺寸']),
  to('html', 'HTML', 'html', 'One page, no scripts', '一版，冇腳本'),
  to('markdown', 'Markdown', 'md', 'Headings, lists and links kept', '保留標題、清單同連結', STYLE),
  to('text', 'Plain text', 'txt', 'Without the marks', '唔要格式記號', STYLE),
  to('utf-16', 'UTF-16', 'txt', 'The same text in UTF-16', '同一段字，UTF-16'),
  to('lf', 'LF line endings', 'txt', 'Unix style line ends', 'Unix 式換行'),
  to('crlf', 'CRLF line endings', 'txt', 'Windows style line ends', 'Windows 式換行'),
  to('spaces', 'Tabs to spaces', 'txt', 'Two spaces per tab', '一個 tab 換兩個空格'),
  to('tabs', 'Spaces to tabs', 'txt', 'Two leading spaces per tab', '行首兩個空格換一個 tab'),
  to('wav', 'WAV', 'wav', 'Not packed, 16 bit', '無壓縮，16 bit', ['Song title and artist', '歌名同歌手']),
  to('still-png', 'Still as PNG', 'png', 'The picture one second in', '第一秒嗰格畫面', ['Everything but one picture, and the sound', '淨返一格畫面，冇聲']),
  to('still-jpeg', 'Still as JPEG', 'jpg', 'The same still, smaller', '同一格，細啲', ['Everything but one picture, and the sound', '淨返一格畫面，冇聲']),
  to('zip', 'ZIP', 'zip', 'Opens everywhere', '邊度都開到', ['Owners and permissions', '擁有者同權限']),
  to('tar', 'TAR', 'tar', 'One file, not packed', '一個檔，唔壓縮'),
  to('targz', 'TAR.GZ', 'tar.gz', 'TAR, packed', '壓縮咗嘅 TAR'),
  to('gzip', 'GZIP', 'gz', 'Packed', '壓縮'),
  to('unpacked', 'The file inside', '', 'Unpacks it', '解壓'),
  to('csv', 'CSV', 'csv', 'Rows and columns', '行同欄', ['Nesting and value kinds', '巢狀結構同資料類型']),
  to('tsv', 'TSV', 'tsv', 'Tabs instead of commas', '用 tab 代替逗號'),
  to('json', 'JSON', 'json', 'A list of objects or one value', '物件清單或者一個值'),
  to('ndjson', 'NDJSON', 'ndjson', 'One object a line', '一行一個物件'),
  to('json-2', 'JSON, 2 spaces', 'json', 'Easy to read', '易睇'),
  to('json-4', 'JSON, 4 spaces', 'json', 'Easy to read, wider', '易睇，闊啲'),
  to('json-min', 'JSON on one line', 'json', 'Smallest', '最細'),
  to('yaml', 'YAML', 'yaml', 'Easier to read by eye', '用眼睇舒服啲'),
  to('toml', 'TOML', 'toml', 'Settings file style', '設定檔格式', ['A list at the top level, and empty values', '最外層清單同空值']),
  to('xml', 'XML', 'xml', 'Tagged text', '標籤式文字', ['Value kinds', '資料類型']),
  to('base64', 'Base64', 'b64', 'Plain letters', '純字母'),
  to('hex', 'Hex', 'hex', 'Two letters a byte', '一個 byte 兩個字'),
  to('base32', 'Base32', 'b32', 'Capitals and digits', '大楷同數字'),
  to('ascii85', 'Ascii85', 'a85', 'Denser than Base64', '比 Base64 密'),
  to('original', 'The original file', '', 'Reads it back into bytes', '還原做原本嘅 bytes'),
].map((t) => [t.id, t]));

const starts = (b: Uint8Array, ...sig: number[]) => sig.every((v, i) => b[i] === v);
const ascii = (b: Uint8Array, from: number, to2: number) => String.fromCharCode(...b.subarray(from, to2));

/** What the file really is, by its first bytes; the name only decides between kinds of text. */
export function detect(bytes: Uint8Array, name: string): { id: string; misnamed: boolean } {
  const lower = name.toLowerCase();
  const byName = lower.endsWith('.tar.gz') ? 'targz' : FORMATS.find((x) => x.reads.split(' ').includes(lower.split('.').pop() ?? ''))?.id;
  let id: string | undefined;
  if (starts(bytes, 0x89, 0x50, 0x4e, 0x47)) id = 'png';
  else if (starts(bytes, 0xff, 0xd8, 0xff)) id = 'jpeg';
  else if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') id = 'webp';
  else if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE') id = 'wav';
  else if (ascii(bytes, 0, 4) === 'GIF8') id = 'gif';
  else if (ascii(bytes, 0, 2) === 'BM' && byName === 'bmp') id = 'bmp';
  else if (starts(bytes, 0, 0, 1, 0)) id = 'ico';
  else if (ascii(bytes, 0, 5) === '%PDF-') id = 'pdf';
  else if (starts(bytes, 0x50, 0x4b, 3, 4)) id = ['docx', 'odt', 'epub', 'xlsx'].includes(byName ?? '') ? byName : 'zip';
  else if (starts(bytes, 0x1f, 0x8b)) id = byName === 'targz' ? 'targz' : 'gzip';
  else if (ascii(bytes, 257, 262) === 'ustar') id = 'tar';
  else if (ascii(bytes, 0, 4) === 'fLaC') id = 'flac';
  else if (ascii(bytes, 0, 4) === 'OggS') id = 'ogg';
  else if (ascii(bytes, 0, 3) === 'ID3' || starts(bytes, 0xff, 0xfb)) id = 'mp3';
  else if (ascii(bytes, 4, 8) === 'ftyp') { const brand = ascii(bytes, 8, 12); id = /^(heic|heix|mif1)/.test(brand) ? 'heic' : brand.startsWith('avif') ? 'avif' : brand.startsWith('M4A') ? 'm4a' : brand.startsWith('qt') ? 'mov' : 'mp4'; }
  else if (starts(bytes, 0x1a, 0x45, 0xdf, 0xa3)) id = byName === 'mkv' ? 'mkv' : 'webm';
  else if (ascii(bytes, 0, 4) === 'Rar!') id = 'rar';
  else if (starts(bytes, 0x37, 0x7a, 0xbc, 0xaf)) id = '7z';
  if (id) return { id, misnamed: !!byName && byName !== id };
  const head = bytes.subarray(0, 4096);
  // UTF-16 text is full of zero bytes, so its mark at the start counts first.
  const textual = starts(head, 0xff, 0xfe) || !head.some((c) => c < 9 || (c > 13 && c < 32));
  if (!textual) return { id: 'binary', misnamed: !!byName && byName !== 'binary' };
  // Only kinds that are text may be chosen by name; the rest have their own first bytes.
  if (byName && ['markdown', 'html', 'text', 'svg', 'csv', 'tsv', 'json', 'ndjson', 'yaml', 'toml', 'xml', 'code', 'base64', 'hex', 'base32', 'ascii85'].includes(byName)) return { id: byName, misnamed: false };
  if (byName && byId(byName).missing) return { id: byName, misnamed: false };
  return { id: 'text', misnamed: !!byName };
}

/** The result's name: the old name with the new ending, or the ending removed when unpacking. */
export function resultName(name: string, target: string): string {
  if (target === 'unpacked' || target === 'original') return name.replace(/\.(gz|b64|base64|hex|b32|a85|ascii85)$/i, '') === name ? `${name}.out` : name.replace(/\.(gz|b64|base64|hex|b32|a85|ascii85)$/i, '');
  if (['lf', 'crlf', 'spaces', 'tabs', 'utf-16', 'json-2', 'json-4', 'json-min'].includes(target)) return name.replace(/(\.[^.]*)?$/, (ext) => `-${target}${ext}`);
  if (['base64', 'hex', 'base32', 'ascii85', 'gzip'].includes(target)) return `${name}.${TARGETS[target].ext}`;
  return `${name.replace(/\.(tar\.gz|[^.]+)$/i, '')}.${TARGETS[target].ext}`;
}

/** A name not used yet: nothing made here overwrites something made before it. */
export function freeName(name: string, taken: Set<string>): string {
  let out = name;
  for (let n = 1; taken.has(out); n++) out = name.replace(/(\.[^.]*)?$/, (ext) => ` (${n})${ext}`);
  taken.add(out);
  return out;
}
