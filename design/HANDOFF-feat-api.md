# API client and local models: from board to code

Steps 1 to 5 are built, the runner part of step 6, and the core of steps 7 and 8. Scripts, comparing runs, the build-server command and steps 9 to 11 are not built. Boards for unbuilt parts show the plan, not the app.
The built pages are simpler than the boards: one Tools page with tool cards, `ui/src/views/tools/api/view.ts` and `ui/src/views/tools/models/view.ts`. The boards live in `tools/boards/feat-api*.mjs`, and the parts
they share are in `tools/api-parts.mjs`. The "Tools" item in the rail is added by `api-parts.mjs`
until `lib.mjs` has one of its own.

## Order of work

| Step | What | Boards | Mostly in |
| --- | --- | --- | --- |
| 1 | Guarded sending: owner session and CSRF, allow list, name looked up once and pinned, every redirect checked again, link-local and metadata ranges always refused, size and time limits | Api-Allowed | `server/src/api-send.mjs` |
| 2 | The app's own API as a Postman 2.1 collection, with a test that compares it with the server's routes | Api-Start, Api-Docs | `docs/postman/` |
| 3 | Requests, answers, history, collections, variables, protected storage for secrets | Api-Request, Api-Body, Api-Answer, Api-History, Api-Collections, Api-Variables | `ui/src/views/tools/api/` |
| 4 | Sign in: none, API key, Bearer, name and password, OAuth 2.0 | Api-Auth | same |
| 5 | Import, export with the secret check, code in thirteen languages | Api-Import, Api-Export, Api-Code | `ui/src/api/` shared with the command |
| 6 | Scripts in a sandbox, the runner, comparing runs, the command for build servers | Api-Scripts, Api-Runner, Api-Compare | same engine for the app and the command |
| 7 | Ollama: runtime, library, one model, downloads | Ollama-Runtime, Ollama-Find, Ollama-Model, Ollama-Downloads | `server/src/ollama.mjs` |
| 8 | Chat with a local model | Ollama-Chat, Phone-Ollama-Chat | `ui/src/views/tools/ollama/` |
| 9 | Mock server and web pages from a collection | Api-Mocks, Api-Docs | `server/src/api-mock.mjs` |
| 10 | WebSocket, server-sent events, GraphQL, then Socket.IO, MQTT and gRPC | Api-Live, Api-Calls | host side for the last two |
| 11 | Containers and SSH, recording, starting a program with a local model, the other sign in kinds | Api-Elsewhere, Api-Capture, Ollama-Launch, Api-Auth | last, because each can do harm |

The browser demo (Api-Browser) grows with every step: a feature a browser cannot do says so there on
the day it is added.

## Rules the code has to keep

- The host never sends for someone who is not signed in as the owner, and never to a place that is
  not allowed. The check uses the address that was found, not the name, and is repeated on a redirect.
- A secret is a name everywhere except in the request itself: not in code, exports, logs, history,
  run results or pictures. An export that finds a typed-in secret stops before writing.
- No answer is ever made up. A saved example is marked as one.
- Scripts from an import stay off until a person has read them.
- Ollama is never installed or started without a press, and its terms are accepted in its own
  installer. Only programs on a fixed list are started, with an argument list and never a shell.
- Containers and images are removed only if the run made them.
- On a phone, the active section tab scrolls into view when a page opens.
