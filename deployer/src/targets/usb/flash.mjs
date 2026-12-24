// Runs the elevated writer and listens to it over a private pipe. Also lists the disks.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const load = (name) => readFile(new URL(name, import.meta.url), 'utf8');
export const encode = (script) => Buffer.from(script, 'utf16le').toString('base64');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const quote = (text) => `'${String(text).replace(/['‘’‚‛]/g, '$&$&')}'`;
const PS = 'powershell.exe';
const BASE = ['-NoProfile', '-NonInteractive', '-EncodedCommand'];

export const driveLetter = (path) => /^([a-z]):/i.exec(path ?? '')?.[1].toUpperCase() ?? '';

export async function listDisks(ctx, { protect = [], minBytes = 0 } = {}) {
  const letters = protect.filter((l) => /^[A-Z]$/.test(l));
  const script = `${await load('./disks.ps1')}
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Get-MrdReport @(${letters.map(quote).join(',')}) ${Math.round(Number(minBytes)) || 0} | ConvertTo-Json -Depth 6 -Compress`;
  const out = await ctx.run(PS, [...BASE, encode(script)], { quiet: true, timeout: 60_000 });
  const report = JSON.parse(out.stdout.slice(out.stdout.indexOf('{')));
  return [report.disks].flat().filter(Boolean).map((d) => ({ ...d, volumes: [d.volumes].flat().filter(Boolean) }));
}

// The same hardware means the same number, serial, size, connection and model. Cheap sticks can
// share or lack a serial, so the chosen disk must also still carry the same partition table.
export const hardwareKey = (d) => `${d.number}|${d.serial}|${d.size}|${d.bus}|${d.model}`;
export const diskKey = (d) => `${hardwareKey(d)}|${d.table ?? ''}`;

// The script that asks Windows for permission and starts the writer. UAC is answered by the person.
export function elevation(boot) {
  return `$ErrorActionPreference = 'Stop'
try {
  $p = Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList '-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand ${boot}' -Verb RunAs -WindowStyle Hidden -PassThru -Wait
  exit $p.ExitCode
} catch {
  Write-Output $_.Exception.Message
  exit 1223
}`;
}

const elevated = (ctx, boot, signal) => ctx.run(PS, [...BASE, encode(elevation(boot))], { signal, timeout: 0, quiet: true, allowFail: true });

// Drive letters that must never be erased: whatever holds the download, this app, its data or the
// temporary files of this run.
export const protectedLetters = (ctx) => [...new Set([ctx.settings.downloads, ctx.dataDir, process.execPath, tmpdir()].map(driveLetter).filter(Boolean))];

// job: { image: { path, sha256, bytes }, target, minBytes, protect }.
// Resolves to { status: 'done' | 'cancelled' | 'failed' | 'denied', erased, code, message, stage, exit }.
export async function flash(ctx, job, { onMessage = () => {}, launch = elevated, grace = 60_000 } = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'mrd-flash-'));
  const name = `mrd-flash-${randomBytes(12).toString('hex')}`;
  const token = randomBytes(24).toString('hex');
  const state = { erased: false };
  let socket;
  let closed;
  let outcome;
  const launcher = new AbortController();
  let cancelTimer;

  const server = createServer((connection) => {
    let buffer = '';
    let trusted = false;
    connection.on('error', () => {});
    connection.setEncoding('utf8');
    connection.on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        let message;
        try { message = JSON.parse(line); } catch { continue; }
        if (!trusted) {
          if (socket || message.type !== 'hello' || message.token !== token) return connection.destroy();
          trusted = true;
          socket = connection;
          closed = new Promise((resolve) => connection.once('close', resolve));
          connection.write(ctx.signal?.aborted ? 'stop\n' : 'go\n');
          continue;
        }
        if (message.type === 'stage' && message.name === 'erasing') state.erased = true;
        if (message.type === 'done') outcome = { status: 'done', erased: true, sha256: message.sha256 };
        else if (message.type === 'error') {
          outcome = { status: message.code === 'cancelled' ? 'cancelled' : 'failed', code: message.code, message: message.message, stage: message.stage, erased: message.erased === true };
        } else onMessage(message);
      }
    });
  });

  const cancel = () => {
    if (!socket) return launcher.abort();
    socket.write('cancel\n');
    cancelTimer = setTimeout(() => launcher.abort(), grace);
  };
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(`\\\\.\\pipe\\${name}`, resolve); });
    const script = `${await load('./disks.ps1')}\n${await load('./writer.ps1')}`.replace(/\r\n/g, '\n');
    const scriptFile = join(folder, 'writer.ps1');
    const jobFile = join(folder, 'job.json');
    const jobText = JSON.stringify({ version: 1, pipe: name, token, protect: [], minBytes: 0, ...job });
    await writeFile(scriptFile, script);
    await writeFile(jobFile, jobText);
    // The script is read once, checked against this hash and run from memory, so a file changed
    // after this point is never run with administrator rights.
    const boot = encode(`$ErrorActionPreference = 'Stop'
$text = [System.IO.File]::ReadAllText(${quote(scriptFile)})
$hash = [BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash([System.Text.Encoding]::UTF8.GetBytes($text))).Replace('-', '').ToLowerInvariant()
if ($hash -ne '${sha256(script)}') { exit 9 }
$MrdJob = ${quote(jobFile)}
$MrdJobSha = '${sha256(jobText)}'
& ([scriptblock]::Create($text))`);

    ctx.signal?.addEventListener('abort', cancel, { once: true });
    let run;
    try {
      if (ctx.signal?.aborted) return { status: 'cancelled', erased: false };
      run = await launch(ctx, boot, launcher.signal);
    } catch (error) {
      if (!launcher.signal.aborted) throw error;
    }
    if (closed) await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 5000).unref())]);
    if (outcome) return { ...outcome, exit: run?.code };
    if (!socket) {
      if (ctx.signal?.aborted) return { status: 'cancelled', erased: false };
      if (run?.code === 1223) return { status: 'denied', erased: false, exit: 1223, message: run.stdout.trim() };
    }
    return {
      status: ctx.signal?.aborted ? 'cancelled' : 'failed', code: 'silent', erased: state.erased || !!socket,
      exit: run?.code, message: (run?.stderr || run?.stdout || '').trim().slice(-500),
    };
  } finally {
    clearTimeout(cancelTimer);
    ctx.signal?.removeEventListener('abort', cancel);
    socket?.destroy();
    server.close();
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}
