// The tools that run on this device: file converter, Base64, and types and JSON.
import home from './feat-tools/home.mjs';
import converter from './feat-tools/converter.mjs';
import base64 from './feat-tools/base64.mjs';
import types from './feat-tools/types.mjs';

export const pages = [['tools', 'Tools'], ['file-converter', 'File converter'], ['base64', 'Base64'], ['types-json', 'Types and JSON']];
export default [...home, ...converter, ...base64, ...types];
