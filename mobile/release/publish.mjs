// Puts one phone app into the release of this build, and into the release "phone-latest", whose
// addresses never change: AltStore reads its list there. Usage: publish.mjs <android|ios> <file>
// Android and iOS are built apart and finish in any order, so whoever is first makes the release.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';

const [kind, file] = process.argv.slice(2);
const { PHONE_BUILD, GITHUB_REPOSITORY: repo, GITHUB_SHA: sha } = process.env;
// The iOS build may write the notes for both. Once this file is there, cert.sh lets no other key through.
const lasting = existsSync(new URL('android-cert.txt', import.meta.url));
const version = `0.1.${PHONE_BUILD}`, tag = `phone-v${version}`, web = `https://github.com/${repo}`;
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const tries = (what) => { for (let i = 0; ; i++) { try { return what(); } catch (e) { if (i > 3) throw e; execFileSync('sleep', ['8']); } } };
const exists = (t) => { try { execFileSync('gh', ['release', 'view', t], { stdio: 'ignore' }); return true; } catch { return false; } };

const notes = `## Material Radicle ${version} for phones

The phone app connects to a Material Radicle host you run. Storage, the tools and looking around public servers work without one.

### Android 8 or newer
Open **Material-Radicle-${version}-android.apk** on the phone and allow the install.
${lasting ? 'It installs over any version from 0.1.26 on, and your files in Storage stay. Version 0.1.21 or older had a test key: make a backup copy in Storage, remove the app, install this one, and bring the backup copy back.' : '**This is a test build**, signed with a key that is thrown away. The next version cannot be installed over it, and removing the app deletes the files in Storage: make a backup copy in Storage first.'}

### iPhone and iPad, iOS 16 or newer
**Material-Radicle-${version}-ios-unsigned.ipa** has no signature, so it cannot be opened directly. A tool such as AltStore signs it with your own Apple Account and installs it. In AltStore, add this source:

\`\`\`
${web}/releases/download/phone-latest/altstore.json
\`\`\`

With a free Apple Account the app stops opening after 7 days until AltStore refreshes it. Its files stay.

### Good to know
- A file appears here when its own build has passed its tests in an emulator or a simulator. No build was tried on a real phone.
- Deleting the app deletes the files in Storage. A forgotten Storage password cannot be recovered.
- What a phone leaves out, and why: [docs/phone-apps.md](${web}/blob/main/docs/phone-apps.md)

Source: ${sha}
`;

mkdirSync('publish', { recursive: true });
writeFileSync('publish/notes.md', notes);
const sum = (f) => { writeFileSync(`${f}.sha256`, `${createHash('sha256').update(readFileSync(f)).digest('hex')}  ${basename(f)}\n`); return `${f}.sha256`; };

// GitHub refuses a tag on a commit whose workflow files differ from the ones on main now. Then the tag
// goes to main as it is, and the notes still name the commit the app was built from.
const make = (...where) => { if (!exists(tag)) gh('release', 'create', tag, ...where, '--latest=false', '--title', `Phone apps ${version}`, '--notes-file', 'publish/notes.md'); };
try { make('--target', sha); } catch { tries(() => make()); }
tries(() => gh('release', 'upload', tag, file, sum(file), '--clobber'));

const fixed = [join('publish', kind === 'ios' ? 'Material-Radicle-ios-unsigned.ipa' : 'Material-Radicle-android.apk')];
copyFileSync(file, fixed[0]);
if (kind === 'ios') {
  const plist = readFileSync('ios/App/App/Info.plist', 'utf8');
  const privacy = Object.fromEntries([...plist.matchAll(/<key>(NS\w+UsageDescription)<\/key>\s*<string>([^<]*)</g)].map((m) => [m[1], m[2]]));
  const icon = `https://raw.githubusercontent.com/${repo}/${sha}/mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512%402x.png`;
  writeFileSync('publish/altstore.json', JSON.stringify({
    name: 'Material Radicle', identifier: 'dev.dingding.materialradicle.source', subtitle: 'Your code on your own Radicle host, and an encrypted Storage', iconURL: icon, website: web, tintColor: '#0b57d0',
    apps: [{
      name: 'Material Radicle', bundleIdentifier: 'dev.dingding.materialradicle.phone', developerName: 'Ding-Ding Projects', subtitle: 'Radicle, from your phone', category: 'developer', tintColor: '#0b57d0', iconURL: icon,
      localizedDescription: 'Connects to a Material Radicle host you run: repositories, issues, patches and your inbox. Storage keeps your own files on this phone, encrypted with one password.',
      versions: [{ version, buildVersion: PHONE_BUILD, date: new Date().toISOString(), localizedDescription: `Build ${PHONE_BUILD}.`, downloadURL: `${web}/releases/download/${tag}/${basename(file)}`, size: statSync(file).size, minOSVersion: '16.0' }],
      appPermissions: { entitlements: [], privacy },
    }],
    news: [],
  }, null, 2));
  fixed.push('publish/altstore.json');
}
tries(() => { if (!exists('phone-latest')) gh('release', 'create', 'phone-latest', '--target', sha, '--latest=false', '--title', 'Phone apps, newest build', '--notes', `Always the newest phone apps. What is new and how to install: ${web}/releases/tag/${tag}`); });
tries(() => gh('release', 'edit', 'phone-latest', '--latest=false', '--notes', `Always the newest phone apps. How to install them: ${web}/releases/tag/${tag}`));
tries(() => gh('release', 'upload', 'phone-latest', ...fixed, '--clobber'));
console.log(`${web}/releases/tag/${tag}`);
