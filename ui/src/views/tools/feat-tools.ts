// The tools that run entirely on this device: nothing is uploaded.
import type { Tool } from './registry';

export const LOCAL_TOOLS: Tool[] = [
  { id: 'converter', icon: 'sync_alt', titleKey: 'tools.converter', about: ['Pictures, sound, tables, archives and PDF pages', '圖片、聲音、表格、壓縮檔同 PDF 頁'], words: 'file convert png jpeg webp csv json yaml pdf zip tar wav markdown', load: () => import('./converter') },
  { id: 'base64', icon: 'code', titleKey: 'tools.base64', about: ['Text and files to Base64 and back, and data URLs', '文字同檔案轉 Base64 再轉返轉頭，仲有 data URL'], words: 'encode decode data url', load: () => import('./base64') },
  { id: 'types', icon: 'data_object', titleKey: 'tools.types', about: ['JSON or JSON Schema into code types', '由 JSON 或者 JSON Schema 整出程式類型'], words: 'quicktype typescript rust go python schema', load: () => import('./types') },
  { id: 'json', icon: 'account_tree', titleKey: 'tools.json', about: ['Tree, text and table over one document, with checks', '一份文件，樹狀、文字、表格任揀，仲會幫你查'], words: 'json editor path query schema validate tidy format', load: () => import('./json') },
];
