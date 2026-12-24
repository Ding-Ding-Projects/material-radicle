// Words the tool logic produces (errors, step names, format names) in the reader's language. The
// logic itself stays in plain English so that it can run in the worker.
import { tp } from '../../i18n';

const NAMES: Record<string, string> = {
  'Plain text': '純文字', 'OpenDocument text': 'OpenDocument 文件', 'Rich text': '格式文字', 'E-book': '電子書', 'Icon': '圖示', 'iPhone photo': 'iPhone 相', 'Camera raw': '相機原始檔',
  'Ogg Vorbis and Opus': 'Ogg Vorbis 同 Opus', 'MP4 video': 'MP4 影片', 'WebM video': 'WebM 影片', 'Source code': '程式原始碼', 'Other file': '其他檔案', 'Word': 'Word', 'a spreadsheet reader': '試算表讀取器', 'a Parquet reader': 'Parquet 讀取器',
  'LF line endings': 'LF 換行', 'CRLF line endings': 'CRLF 換行', 'Tabs to spaces': 'Tab 轉空格', 'Spaces to tabs': '空格轉 Tab', 'Still as PNG': '截圖做 PNG', 'Still as JPEG': '截圖做 JPEG', 'The file inside': '入面嗰個檔', 'JSON, 2 spaces': 'JSON，2 格', 'JSON, 4 spaces': 'JSON，4 格', 'JSON on one line': 'JSON 一行過', 'The original file': '原本個檔',
  std: '標準',
};
export const named = (name: string): string => tp(name, NAMES[name] ?? name);

const PATTERNS: [RegExp, string][] = [
  [/^Opened$/, '開咗'], [/^Changed the text$/, '改咗文字'], [/^Changed kind of (.*)$/, '改咗 $1 嘅種類'], [/^Changed (.*)$/, '改咗 $1'], [/^Renamed (.*)$/, '改咗 $1 個名'], [/^Added to (.*)$/, '喺 $1 加咗嘢'], [/^Copied (.*)$/, '整多咗個 $1'], [/^Moved (.*)$/, '移咗 $1'], [/^Deleted (.*)$/, '刪咗 $1'],
  [/^Encoded$/, '編咗碼'], [/^Decoded$/, '解咗碼'], [/^Converted to (.*)$/, '轉咗做 $1'], [/^Saved PDF$/, '存咗 PDF'], [/^Types made$/, '整咗類型'],
  [/^Instance type "(.*)" is invalid\. Expected "(.*)"\.$/, '種類係「$1」，應該係「$2」。'], [/^Instance does not have required property "(.*)"\.$/, '少咗必要嘅欄「$1」。'],
  [/^The document is over the 5 MB limit\.$/, '份文件大過 5 MB。'], [/^This text has no closing quote.*$/, '呢段字冇收尾引號，或者有要跳脫嘅字元。'], [/^This is nested more than 500 levels deep\.$/, '叠咗超過 500 層。'], [/^The end comes too early\.$/, '未完就冇咗。'], [/^A name in quotes belongs here\.$/, '呢度要一個有引號嘅名。'], [/^A colon belongs here\.$/, '呢度要冒號。'], [/^A comma or (.) belongs here\.$/, '呢度要逗號或者 $1。'], [/^This is not a value\.$/, '呢個唔係一個值。'], [/^Something is left after the end\.$/, '完咗之後仲有嘢。'], [/^This is not JSON\.$/, '呢個唔係 JSON。'],
  [/^The schema names a kind that does not exist at (.*)$/, 'Schema 喺 $1 寫咗個唔存在嘅種類'], [/^A schema is a group of rules\.$/, 'Schema 要係一組規則。'],
  [/^The archive holds an unsafe name: (.*)$/, '壓縮檔有危險嘅名：$1'], [/^Unpacked, this (archive|file) is over the 500 MB limit\.$/, '解壓之後大過 500 MB。'], [/^invalid zip data$/, '壓縮檔壞咗。'], [/^invalid gzip data$|^unexpected EOF$/, '壓縮資料壞咗或者唔齊。'], [/^The TAR file ends too early\.$/, 'TAR 檔斷咗。'],
  [/^A quoted cell never ends\.$/, '有個引號格冇收尾。'], [/^Line (\d+) is not JSON\.$/, '第 $1 行唔係 JSON。'], [/^The XML is broken at line (\d+): (.*)$/, 'XML 喺第 $1 行壞咗：$2'], [/^TOML needs a group.*$/, 'TOML 最外層要係一組名，唔可以係清單或者單一個值。'],
  [/^This file is not UTF-8 or UTF-16 text\.$/, '呢個檔唔係 UTF-8 或者 UTF-16 文字。'], [/^This is not hex.*$/, '呢個唔係 hex，要一對對嘅 0 至 9、a 至 f。'], [/^"(.*)" is not an? (Base32|Ascii85|Base64) character.*$/, '「$1」唔係 $2 字元。'], [/^The Ascii85 text is cut off\.$|^The text is cut off$/, '段字斷咗。'], [/^The = signs are wrong$/, '= 號唔啱。'],
  [/^The result did not match the original.*$/, '讀返出嚟同原本唔一樣，結果已經掉咗。'], [/^Cannot (turn|read|write) .*$/, '呢個轉換做唔到。'],
  [/^A data address starts with "data:"\.$/, 'Data 地址要由「data:」開始。'], [/^A data address needs a comma.*$/, 'Data 地址內容前面要有逗號。'], [/^A % sign in the content.*$/, '內容入面有個 % 後面唔係兩個 hex 字。'],
  [/^The picture cannot be read.*$/, '讀唔到張相，可能唔齊或者壞咗。'], [/^The picture has no size\.$/, '張相冇尺寸。'], [/^The picture is over.*$/, '張相大過一億像素。'], [/^This browser cannot draw pictures\.$/, '呢個瀏覽器畫唔到圖。'], [/^This browser cannot write (.*)\.$/, '呢個瀏覽器寫唔到 $1。'], [/^This browser cannot read.*sound.*$/, '呢個瀏覽器讀唔到呢啲聲音。'], [/^As WAV this would be over.*$/, '轉做 WAV 會大過 500 MB。'], [/^The video did not open in time\.$/, '段片開得太耐。'], [/^This browser cannot play this video\.$/, '呢個瀏覽器播唔到呢段片。'], [/^The new picture did not read back.*$/, '新張相讀返出嚟尺寸唔啱。'],
  [/^Keep at least one page\.$/, '最少要留一版。'], [/^.*more than 2,000 pages\.$/, '超過 2,000 版。'], [/^The new PDF did not read back.*$/, '新 PDF 讀返出嚟版數唔啱，已經掉咗。'],
  [/^The source is over the 2 MB limit\.$/, '來源大過 2 MB。'], [/^This schema points to (.*)\. Paste.*$/, '呢個 schema 指去 $1，請將成份貼喺同一份文件。'], [/^This file is over the 200 MB limit\.$/, '個檔大過 200 MB。'], [/^The background work stopped.*$/, '背景工序停咗，個檔可能大過呢部機應付到。重新載入版面再試。'],
  [/^The compressed data is damaged.*$/, '壓縮資料壞咗：核對碼唔啱。'], [/^This archive is locked with a password.*$/, '個壓縮檔上咗密碼鎖，讀唔到。'], [/^The archive holds two files called (.*), so one would be lost\.$/, '壓縮檔有兩個叫 $1 嘅檔，會唔見咗一個。'], [/^The archive holds a link or a special file, which cannot be carried over: (.*)$/, '壓縮檔有連結或者特別檔案，搬唔到：$1'], [/^The TAR file is damaged.*$/, 'TAR 檔壞咗：檔頭對唔上數。'],
  [/^The number (.*) is too large to keep exactly, so nothing was converted\.$/, '數字 $1 太大，保唔到原樣，所以冇轉。'], [/^The number (.*) is too large to keep exactly\.$/, '數字 $1 太大，保唔到原樣。'], [/^Tables and data are read whole.*$/, '表格同資料要成個讀入，上限 50 MB。'], [/^This is not Ascii85: a group is too large\.$/, '呢個唔係 Ascii85：有組數太大。'], [/^Latin-1 has no "(.*)"$/, 'Latin-1 冇「$1」呢個字。'],
];

/** English as it came; Chinese from the table, or the English when it is a library's own message. */
export function say(message: string): string {
  const hit = PATTERNS.find(([re]) => re.test(message));
  return tp(message, hit ? message.replace(hit[0], hit[1]) : message);
}
