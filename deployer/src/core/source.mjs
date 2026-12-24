// The source code packed into the app at build time (scripts/make-source.mjs).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { StepError } from './errors.mjs';
import { L } from './text.mjs';
import { sha256File } from './download.mjs';

export function createSource(folder) {
  const info = () => {
    const file = join(folder, 'source.json');
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  };
  return {
    info,
    // Returns the archive path only after its checksum matches the one recorded at build time.
    async verify() {
      const meta = info();
      const archive = join(folder, 'source.tar.gz');
      const recovery = [L('Reinstall the app, or use the published image instead.', '重新安裝呢個程式，或者改用已發佈嘅映像。')];
      if (!meta || !existsSync(archive)) throw new StepError(L('This build does not include the source code.', '呢個版本冇附帶原始碼。'), { recovery });
      if ((await sha256File(archive)) !== meta.sha256) throw new StepError(L('The included source code does not match its checksum, so it was not used.', '附帶嘅原始碼同校驗碼唔吻合，所以冇使用。'), { recovery });
      return { archive, ...meta };
    },
  };
}
