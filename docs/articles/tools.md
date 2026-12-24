---
title: The API client and local models
title_yue: API client 同本機模型
summary: Send and check web requests from your own host, and use Ollama models on the computer that hosts the app.
summary_yue: 由自己部主機寄同檢查網絡請求，喺架起程式嗰部電腦用 Ollama 模型。
category: code
order: 9
features: api-client, local-models
---

## What it does

Two of the tools on the **Tools** page work through your host. The **API client** builds, sends and checks web requests. **Local models** works with an Ollama that is already installed.

## How to do it

- **Requests.** Open the read-only collection of the host's own API, or make a collection of your own. Set parameters, sign in, headers, body and checks, then press **Send**.
- **Variables.** Write `{{name}}` in a request and keep values in environments. Secrets are saved on the host and are used by name.
- **Runs.** Send a whole collection or folder in order and see which checks passed. A request with a variable that has no value is not sent, and is listed as not sent.
- **Import and export.** Postman 2.0 and 2.1 collections. An export, or saving the documentation, stops if a password or token is typed in as plain text.
- **Code.** The same request as code in fourteen languages.
- **Allowed addresses.** The host only sends to addresses you added.
- **Local models.** See what is installed, download a model by name, chat with it and remove it.

## Settings

Set `OLLAMA_URL` on the host if Ollama does not listen on `http://127.0.0.1:11434`.

## What can go wrong

- **An address is refused.** Add it under Allowed addresses. Link-local and cloud metadata addresses are always refused.
- **No host is connected.** The browser sends the request itself, with browser limits and no saved secrets.
- **Ollama does not answer.** Start it on the computer that hosts the app. The app does not install or start it.

## Security

The host looks each name up once, connects to that address, and checks every redirect again. Sign-in headers and the body do not follow a redirect to another address. Secrets are sealed on the host, with the key kept on the same computer, and are masked in answers.

## How it was checked

Automated tests run the sending rules against local servers. A run in a headless browser against a real host process allowed an address, sent requests and saved a secret. Local models were only tried against a stand-in server, not a real Ollama. The desktop app was not opened.

## Next steps

- [Use Git in the app](git.md)

Not built yet: scripts, mock servers, live connections (WebSocket, server-sent events, gRPC, MQTT), OAuth 2.0, a command for build servers, comparing two runs, running in containers or over SSH, and starting other programs with a local model.
