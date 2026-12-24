// The extensions that come with the app. They are ordinary extensions: each can be switched off or
// removed, and they are only rewritten while nobody has edited them.

const READ = `let text = '';
for await (const chunk of process.stdin) text += chunk;
const { input } = JSON.parse(text);
const answer = (value) => process.stdout.write(JSON.stringify(value));
`;

export const BUILTINS = [
  {
    manifest: { id: 'release-notes', name: 'Release notes', version: '1.0.0', api: 1, description: 'Sorts recent commit subjects into a release note.', hooks: ['repo.commits'], permissions: ['history.read'], run: ['node', 'main.mjs'] },
    main: `${READ}const groups = [['Added', /^(add|feat)/i], ['Fixed', /^fix/i], ['Changed', /./]];
const left = (input.commits ?? []).map((c) => String(c.subject ?? ''));
let out = '';
for (const [title, match] of groups) {
  const mine = left.filter((s) => match.test(s));
  for (const s of mine) left.splice(left.indexOf(s), 1);
  if (mine.length) out += '## ' + title + '\\n\\n' + mine.map((s) => '- ' + s).join('\\n') + '\\n\\n';
}
answer({ text: out.trim() || 'No commits.' });
`,
  },
  {
    manifest: { id: 'commit-check', name: 'Commit message check', version: '1.0.0', api: 1, description: 'Points out a long first line or a missing empty second line.', hooks: ['commit.message'], permissions: ['commit.read'], run: ['node', 'main.mjs'] },
    main: `${READ}const [first = '', second = ''] = String(input.message ?? '').split('\\n');
const notes = [];
if (first.length > 72) notes.push('The first line is ' + first.length + ' characters; 72 or fewer reads best.');
if (/\\.$/.test(first)) notes.push('The first line ends with a full stop.');
if (second.trim()) notes.push('Leave the second line empty.');
answer({ notes: notes.length ? notes : ['The message looks fine.'] });
`,
  },
  {
    manifest: { id: 'tidy-issue', name: 'Tidy issue text', version: '1.0.0', api: 1, description: 'Trims stray spaces and blank lines from a new issue.', hooks: ['issue.new'], permissions: ['issue.read', 'issue.write'], run: ['node', 'main.mjs'] },
    main: `${READ}answer({
  title: String(input.title ?? '').trim().replace(/\\s+/g, ' '),
  description: String(input.description ?? '').replace(/[ \\t]+$/gm, '').replace(/\\n{3,}/g, '\\n\\n').trim(),
});
`,
  },
];
