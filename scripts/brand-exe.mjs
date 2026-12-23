// electron-builder afterPack hook: puts the app's own name, company, version and icon in its .exe.
// Squirrel names the shortcuts after these, so without them the app is installed as "Electron" by
// "GitHub, Inc.". Done here because electron-builder's own editing step also needs its signing tools.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';

const LANG = { lang: 1033, codepage: 1200 };

export function brand(bytes, icon, { name, company, version, description }) {
  const exe = NtExecutable.from(bytes, { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const info = Resource.VersionInfo.fromEntries(res.entries)[0];
  const [major, minor, patch] = version.split(/[.-]/).map(Number);
  for (const lang of info.getAllLanguagesForStringValues()) info.removeAllStringValues(lang);
  info.setFileVersion(major, minor, patch, 0, LANG.lang);
  info.setProductVersion(major, minor, patch, 0, LANG.lang);
  info.setStringValues(LANG, { ProductName: name, FileDescription: name, CompanyName: company, Comments: description, FileVersion: version, ProductVersion: version, InternalName: name, OriginalFilename: `${name}.exe`, LegalCopyright: company });
  info.outputToResourceEntries(res.entries);
  const group = Resource.IconGroupEntry.fromEntries(res.entries)[0];
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, Data.IconFile.from(icon).icons.map((i) => i.data));
  res.outputResource(exe);
  return Buffer.from(exe.generate());
}

export default async function afterPack({ electronPlatformName, appOutDir, packager }) {
  if (electronPlatformName !== 'win32') return;
  const { productName, companyName, version, description } = packager.appInfo;
  const file = join(appOutDir, `${packager.appInfo.productFilename}.exe`);
  const icon = readFileSync(new URL('../desktop/build/icon.ico', import.meta.url));
  writeFileSync(file, brand(readFileSync(file), icon, { name: productName, company: companyName, version, description }));
}
