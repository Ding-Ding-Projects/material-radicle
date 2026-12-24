# Writing an extension

An extension is a folder with an `extension.json` and a program. Add it on the **Extensions** page
from a folder inside the workspace. It stays off until you allow it.

**An extension is a program.** It runs on the computer that runs the app, with the same rights as
the app. The permissions below limit what the app hands to it and accepts back, not what the program
can do by itself. Allow only extensions you trust.

## extension.json

```json
{
  "id": "my-check",
  "name": "My check",
  "version": "1.0.0",
  "api": 1,
  "description": "One or two sentences shown before it is allowed.",
  "hooks": ["commit.message"],
  "permissions": ["commit.read"],
  "run": ["node", "main.mjs"]
}
```

| Field | Rule |
| --- | --- |
| `id` | Lower-case letters, digits and dashes, up to 50. |
| `run` | The program, then its arguments. No shell is used. `node` means the app's own Node. |

## Hooks and permissions

| Hook | It is given | It may answer | Permissions |
| --- | --- | --- | --- |
| `issue.new` | `title`, `description` | `title`, `description`, `notes` | `issue.read`, `issue.write` |
| `commit.message` | `message` | `message`, `notes` | `commit.read`, `commit.write` |
| `repo.commits` | `commits` (each with a `subject`) | `text` | `history.read` |

The program reads one JSON object, `{ "api": 1, "hook": "...", "input": { } }`, from standard input
and writes one JSON object to standard output.

```js
let text = '';
for await (const chunk of process.stdin) text += chunk;
const { input } = JSON.parse(text);
process.stdout.write(JSON.stringify({ notes: [`${String(input.message).length} characters`] }));
```

## Limits

- 10 seconds to answer, 256 KB of answer.
- 200 files and 5 MB, with no links inside the folder.
- Only a few environment variables are passed on; the host's settings and tokens are not.
- Changing any file of an extension switches it off until it is allowed again.
