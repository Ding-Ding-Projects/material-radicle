// The installer builder: one folder with a program in it becomes one setup exe for the current
// account. It needs no administrator rights, lists itself under installed apps and can remove
// itself. It is not signed.
import { constants, copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler, freeName, plan } from './pack.mjs';
import { writeZip } from './zip.mjs';
import { problem } from './problem.mjs';

export function product({ name, version, publisher = '' }) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9](?:[A-Za-z0-9 ._-]{0,38}[A-Za-z0-9_-])?$/.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))
    throw problem('For the program name use English letters, numbers, spaces, dots and dashes, up to 40.', '程式名用英文字母、數字、空格、點同橫線，最多 40 個。');
  if (typeof version !== 'string' || !/^\d{1,5}(\.\d{1,5}){0,3}$/.test(version)) throw problem('Write the version as numbers and dots, such as 1.0.0.', '版本用數字同點，例如 1.0.0。');
  if (typeof publisher !== 'string' || publisher.length > 60 || /[\x00-\x1f\u2028\u2029]/.test(publisher)) throw problem('The publisher name is up to 60 characters on one line.', '出版者名最多 60 個字，一行。');
  return { name, version, publisher };
}

const text = (value) => JSON.stringify(value);

// The setup program. /quiet shows nothing; /dir=PATH chooses the folder; /plain writes no Start
// menu shortcut and no installed apps entry; /uninstall removes what an install wrote.
export const setupSource = ({ name, version, publisher, main }) => `using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

static class Setup {
  const string Name = ${text(name)};
  const string Version = ${text(version)};
  const string Publisher = ${text(publisher)};
  const string Main_ = ${text(main.replaceAll('/', '\\'))};
  const string List = "installed-files.txt";
  const string Remover = "uninstall.exe";
  const string Key = @"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\" + Name;

  static string Inside(string root, string name) {
    string full = Path.GetFullPath(Path.Combine(root, name));
    if (!full.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException(name);
    return full;
  }
  static string Shortcut() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Name + ".lnk"); }
  // The Start menu entry and the Windows app list entry carry only the product name, so another app
  // of the same name could own them. They are changed or removed only when they point at this folder.
  static string KeyLocation() {
    using (var key = Registry.CurrentUser.OpenSubKey(Key)) return key == null ? null : key.GetValue("InstallLocation") as string;
  }
  static string LinkTarget() {
    if (!File.Exists(Shortcut())) return null;
    Type shell = Type.GetTypeFromProgID("WScript.Shell");
    object link = shell.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, Activator.CreateInstance(shell), new object[] { Shortcut() });
    return link.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, link, null) as string;
  }
  static bool Here(string path, string root) { return path != null && path.StartsWith(root, StringComparison.OrdinalIgnoreCase); }
  static bool Ask(bool quiet, string question) {
    return quiet || MessageBox.Show(question, Name + " " + Version, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) == DialogResult.OK;
  }

  [STAThread]
  static int Main(string[] args) {
    bool quiet = false, plain = false, remove = false;
    string exe = Assembly.GetExecutingAssembly().Location;
    string dir = null;
    foreach (string a in args) {
      if (a == "/quiet") quiet = true;
      else if (a == "/plain") plain = true;
      else if (a == "/uninstall") remove = true;
      else if (a.StartsWith("/dir=")) dir = a.Substring(5);
    }
    if (dir == null) dir = Path.GetFileName(exe).Equals(Remover, StringComparison.OrdinalIgnoreCase) ? Path.GetDirectoryName(exe)
      : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Name);
    try {
      string root = Path.GetFullPath(dir).TrimEnd('\\\\') + "\\\\";
      if (remove || Path.GetFileName(exe).Equals(Remover, StringComparison.OrdinalIgnoreCase)) return Remove(root, quiet, plain);
      return Install(root, exe, quiet, plain);
    } catch (Exception e) {
      if (!quiet) MessageBox.Show(e.Message, Name, MessageBoxButtons.OK, MessageBoxIcon.Error);
      return 1;
    }
  }

  static int Install(string root, string exe, bool quiet, bool plain) {
    if (Directory.Exists(root) && Directory.GetFileSystemEntries(root).Length > 0 && !File.Exists(root + List))
      throw new IOException("This folder already holds something else: " + root);
    if (!plain) {
      string owner = KeyLocation();
      if (owner != null && !owner.Equals(root, StringComparison.OrdinalIgnoreCase)) throw new IOException("Another copy of " + Name + " is installed in " + owner + ". Remove that one first, or choose /plain.");
      string target = LinkTarget();
      if (target != null && !Here(target, root)) throw new IOException("A Start menu entry named " + Name + " already opens " + target + ". Rename it, or choose /plain.");
    }
    if (!Ask(quiet, "Install " + Name + " " + Version + " for this account into " + root + "?\\n\\u88dd\\u5728\\u5462\\u500b\\u5e33\\u6236\\u55ce\\uff1f")) return 2;
    var written = new List<string>();
    if (File.Exists(root + List)) written.AddRange(File.ReadAllLines(root + List));
    Directory.CreateDirectory(root);
    using (var zip = new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))) {
      foreach (var entry in zip.Entries) {
        string to = Inside(root, entry.FullName.Replace('/', '\\\\'));
        string name = to.Substring(root.Length);
        if (!written.Contains(name)) { written.Add(name); File.WriteAllLines(root + List, written); }
        Directory.CreateDirectory(Path.GetDirectoryName(to));
        entry.ExtractToFile(to, true);
      }
    }
    File.Copy(exe, root + Remover, true);
    if (!plain) {
      Type shell = Type.GetTypeFromProgID("WScript.Shell");
      object link = shell.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, Activator.CreateInstance(shell), new object[] { Shortcut() });
      link.GetType().InvokeMember("TargetPath", BindingFlags.SetProperty, null, link, new object[] { root + Main_ });
      link.GetType().InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, link, new object[] { Path.GetDirectoryName(root + Main_) });
      link.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
      using (var key = Registry.CurrentUser.CreateSubKey(Key)) {
        key.SetValue("DisplayName", Name);
        key.SetValue("DisplayVersion", Version);
        key.SetValue("Publisher", Publisher);
        key.SetValue("InstallLocation", root);
        key.SetValue("DisplayIcon", root + Main_);
        key.SetValue("UninstallString", "\\"" + root + Remover + "\\"");
        key.SetValue("QuietUninstallString", "\\"" + root + Remover + "\\" /quiet");
      }
    }
    if (!quiet) MessageBox.Show(Name + " is installed. Find it in the Start menu.\\n\\u88dd\\u597d\\u55ae\\uff0c\\u5728\\u958b\\u59cb\\u529f\\u80fd\\u8868\\u63c0\\u3002", Name);
    return 0;
  }

  static int Remove(string root, bool quiet, bool plain) {
    if (!File.Exists(root + List)) throw new IOException("Nothing was installed in " + root);
    if (!Ask(quiet, "Remove " + Name + " from " + root + "? Files you added yourself stay.\\n\\u79fb\\u9664\\u55ce\\uff1f")) return 2;
    var folders = new List<string>();
    foreach (string name in File.ReadAllLines(root + List)) {
      string path = Inside(root, name);
      if (File.Exists(path)) File.Delete(path);
      for (string d = Path.GetDirectoryName(path); d.Length >= root.Length; d = Path.GetDirectoryName(d)) if (!folders.Contains(d)) folders.Add(d);
    }
    File.Delete(root + List);
    folders.Sort((a, b) => b.Length - a.Length);
    foreach (string d in folders) if (Directory.Exists(d) && Directory.GetFileSystemEntries(d).Length == 0) Directory.Delete(d);
    if (!plain) {
      if (Here(LinkTarget(), root)) File.Delete(Shortcut());
      string owner = KeyLocation();
      if (owner != null && owner.Equals(root, StringComparison.OrdinalIgnoreCase)) Registry.CurrentUser.DeleteSubKeyTree(Key, false);
    }
    if (!quiet) MessageBox.Show(Name + " is removed.\\n\\u5df2\\u7d93\\u79fb\\u9664\\u3002", Name);
    // A running program cannot delete itself, so a hidden command does it a moment later.
    string self = root + Remover;
    // %, ^ and & in a folder name mean something to cmd, so such a folder keeps its remover file.
    if (File.Exists(self) && root.IndexOfAny(new[] { '%', '^', '&', '"', '!' }) < 0) Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/c ping -n 3 127.0.0.1 >nul & del /f /q \\"" + self + "\\" & rmdir \\"" + root.TrimEnd('\\\\') + "\\"") { CreateNoWindow = true, UseShellExecute = false });
    return 0;
  }
}
`;

export async function preview(folder) {
  const p = await plan(folder);
  const programs = p.files.map((f) => f.name).filter((n) => /\.exe$/i.test(n)).slice(0, 100);
  return { folder: p.root, count: p.files.length, bytes: p.bytes, programs, left: p.left.slice(0, 500), leftCount: p.left.length };
}

export async function build(run, env, request) {
  const about = product(request);
  const p = await plan(request.folder);
  if (!p.files.some((f) => f.name === request.main && /\.exe$/i.test(f.name))) throw problem('Choose the program that the Start menu opens.', '揀開始功能表要開邊個程式。');
  if (p.files.some((f) => /^(installed-files\.txt|uninstall\.exe)$/i.test(f.name))) throw problem('The folder has a file named uninstall.exe or installed-files.txt. The installer needs those names.', '資料夾入面有 uninstall.exe 或者 installed-files.txt，安裝程式要用呢兩個名。');
  const target = await freeName(`${p.root}-setup-${about.version}`, '.exe');
  const work = await mkdtemp(join(tmpdir(), 'mr-setup-'));
  try {
    const [zip, source, exe] = ['payload.zip', 'setup.cs', 'setup.exe'].map((n) => join(work, n));
    await writeZip(zip, p.files);
    await writeFile(source, setupSource({ ...about, main: request.main }));
    const r = await run(compiler(env), ['/nologo', '/target:winexe', `/out:${exe}`, `/resource:${zip},payload`, '/reference:System.IO.Compression.dll', '/reference:System.IO.Compression.FileSystem.dll', '/reference:System.Windows.Forms.dll', source], { timeoutMs: 10 * 60_000 });
    if (!r.ok) throw problem('The Windows C# compiler could not make the installer.', 'Windows 嘅 C# 編譯器整唔到個安裝程式。');
    await copyFile(exe, target, constants.COPYFILE_EXCL);
    return { target, count: p.files.length, leftCount: p.left.length };
  } finally { await rm(work, { recursive: true, force: true }); }
}
