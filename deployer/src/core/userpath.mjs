// The "deployer" command for the installed app: a small cmd file in its own folder, and that one
// folder added to (or removed from) the user's PATH. Other entries are kept exactly as they were.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const same = (a, b) => a.replace(/[\\/]+$/, '').toLowerCase() === b.replace(/[\\/]+$/, '').toLowerCase();

export function addEntry(path, folder) {
  const parts = path.split(';');
  if (parts.some((p) => same(p, folder))) return path;
  return path === '' ? folder : `${path}${path.endsWith(';') ? '' : ';'}${folder}`;
}

export function removeEntry(path, folder) {
  return path.split(';').filter((p) => p === '' || !same(p, folder)).join(';');
}

// Read without expanding %VARS%, and write back with the same registry value kind.
const READ = "$k=Get-Item 'HKCU:\\Environment';[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$k.GetValue('Path','','DoNotExpandEnvironmentNames')))";
const WRITE = "$ErrorActionPreference='Stop';$k=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment',$true);$kind=if($k.GetValueNames() -contains 'Path'){$k.GetValueKind('Path')}else{[Microsoft.Win32.RegistryValueKind]::ExpandString};$k.SetValue('Path',[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:MRD_PATH)),$kind);$k.Close()";
// Tells open windows that PATH changed. This waits for each of them, which can take longer than the
// 15 seconds Squirrel gives a setup step, so it runs on its own.
const REFRESH = "[Environment]::SetEnvironmentVariable('MRD_PATH_REFRESH','1','User');[Environment]::SetEnvironmentVariable('MRD_PATH_REFRESH',$null,'User')";

function powershell(script, env = {}) {
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, ...env }, encoding: 'utf8', windowsHide: true, timeout: 10_000 });
  if (result.status !== 0) throw new Error(result.stderr || 'powershell failed');
  return result.stdout.trim();
}

function refreshWindows() {
  spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', REFRESH], { cwd: process.env.SystemRoot, detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
}

export function changeUserPath(change, run = powershell, refresh = run === powershell ? refreshWindows : () => {}) {
  // If reading fails this throws, so PATH is never overwritten from an unknown value.
  const current = Buffer.from(run(READ), 'base64').toString('utf8');
  const next = change(current);
  if (next !== current) { run(WRITE, { MRD_PATH: Buffer.from(next, 'utf8').toString('base64') }); refresh(); }
  return next;
}

export function commandShim(exeName) {
  return `@echo off\r\nstart "" "%~dp0..\\Update.exe" --processStart "${exeName}"\r\n`;
}

// root is the Squirrel install folder, the parent of app-<version>.
export function installCommand(root, exeName, run) {
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'deployer.cmd'), commandShim(exeName));
  changeUserPath((path) => addEntry(path, bin), run);
}

export function uninstallCommand(root, run) {
  const bin = join(root, 'bin');
  changeUserPath((path) => removeEntry(path, bin), run);
  rmSync(bin, { recursive: true, force: true });
}
