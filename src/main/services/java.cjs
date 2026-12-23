'use strict';
/** Detección de Java instalado + runtime oficial de Mojang (launchermeta). */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const { ensureDir, osName, parseJavaVersion, fileMatches } = require('./util.cjs');
const { fetchJson, downloadMany } = require('./download.cjs');

const RUNTIME_INDEX = 'https://launchermeta.mojang.com/v1/products/java-runtime/2ec0c244061b9d86e1258dc6db90a4e0/all.json';
const exeName = () => (process.platform === 'win32' ? 'java.exe' : 'java');

function probeJava(javaPath) {
  return new Promise((resolve) => {
    execFile(javaPath, ['-version'], { timeout: 8000, windowsHide: true }, (err, stdout, stderr) => {
      const parsed = parseJavaVersion(`${stderr || ''}\n${stdout || ''}`);
      if (!parsed) return resolve(null);
      resolve({ path: javaPath, version: parsed.version, major: parsed.major, vendor: parsed.vendor });
    });
  });
}
function candidatePaths(store) {
  const set = new Set();
  const add = (p) => { if (p) set.add(p); };
  add('java'); // PATH
  if (process.env.JAVA_HOME) add(path.join(process.env.JAVA_HOME, 'bin', exeName()));
  const scan = (root, depth = 2) => {
    if (!root || depth < 0) return;
    let entries = [];
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const full = path.join(root, e.name);
      const javaBin = path.join(full, 'bin', exeName());
      if (fs.existsSync(javaBin)) add(javaBin);
      else if (depth > 0) scan(full, depth - 1);
    }
  };
  if (process.platform === 'win32') {
    for (const root of ['C:\\Program Files\\Java', 'C:\\Program Files\\Eclipse Adoptium', 'C:\\Program Files\\Microsoft', 'C:\\Program Files\\Zulu', 'C:\\Program Files (x86)\\Java']) scan(root, 1);
    scan(path.join(os.homedir(), 'AppData', 'Local', 'Programs'), 2);
  } else {
    scan('/usr/lib/jvm', 1); scan('/opt', 2); scan(path.join(os.homedir(), '.sdkman', 'candidates', 'java'), 1);
  }
  if (store) scan(path.join(store.sharedDir, 'runtimes'), 4);
  return [...set];
}
async function listJava(store) {
  const found = [];
  const seen = new Set();
  for (const candidate of candidatePaths(store)) {
    const info = await probeJava(candidate);
    if (!info) continue;
    const key = `${info.path}|${info.version}`;
    if (seen.has(key)) continue;
    seen.add(key); found.push(info);
  }
  return found.sort((a, b) => (b.major || 0) - (a.major || 0));
}
/** Elige un Java compatible: exacto al mayor pedido si existe; si no, el más nuevo >= pedido. */
function pickJava(list, majorWanted) {
  if (!list.length) return null;
  if (!majorWanted) return list[0];
  return list.find((j) => j.major === majorWanted)
    || list.filter((j) => (j.major || 0) > majorWanted).sort((a, b) => a.major - b.major)[0]
    || null;
}
function runtimePlatformKey() {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  if (process.platform === 'win32') return arch === 'arm64' ? 'windows-arm64' : 'windows-x64';
  if (process.platform === 'darwin') return arch === 'arm64' ? 'mac-os-arm64' : 'mac-os';
  return arch === 'arm64' ? 'linux-arm64' : 'linux';
}
/**
 * Descarga el runtime oficial de Mojang para el componente pedido
 * (p. ej. java-runtime-delta para 1.21). Devuelve la ruta al ejecutable java.
 */
async function ensureRuntime(store, component, onProgress) {
  const comp = component || 'java-runtime-delta';
  const destRoot = path.join(store.sharedDir, 'runtimes', comp);
  const javaBin = path.join(destRoot, 'bin', exeName());
  const marker = path.join(destRoot, '.moonclient-complete.json');
  if (fs.existsSync(javaBin) && fs.existsSync(marker)) {
    const info = await probeJava(javaBin);
    if (info) return { path: javaBin, ...info, component: comp, cached: true };
  }
  const index = await fetchJson(RUNTIME_INDEX);
  const platform = runtimePlatformKey();
  const entries = index[platform]?.[comp];
  if (!entries?.length) throw new Error(`Mojang no ofrece el runtime ${comp} para ${platform}`);
  const manifest = await fetchJson(entries[0].manifest.url);
  const items = [];
  const links = [];
  for (const [rel, file] of Object.entries(manifest.files || {})) {
    const dest = path.join(destRoot, rel);
    if (file.type === 'directory') { ensureDir(dest); continue; }
    if (file.type === 'link') { links.push({ dest, target: file.target }); continue; }
    if (file.type === 'file' && file.downloads?.raw) {
      items.push({
        url: file.downloads.raw.url, dest, sha1: file.downloads.raw.sha1,
        size: file.downloads.raw.size, label: `Java: ${path.basename(rel)}`, executable: file.executable,
      });
    }
  }
  await downloadMany(items, {
    concurrency: 8,
    onProgress: (p) => onProgress && onProgress({ phase: 'java', label: p.label, done: p.done, total: p.total, percent: p.percent }),
  });
  for (const item of items) {
    if (item.executable && process.platform !== 'win32') { try { fs.chmodSync(item.dest, 0o755); } catch { /* nada */ } }
    if (item.sha1 && !(await fileMatches(item.dest, { sha1: item.sha1, size: item.size }))) {
      throw new Error(`El runtime de Java quedó corrupto en ${path.basename(item.dest)}`);
    }
  }
  for (const link of links) {
    try { fs.mkdirSync(path.dirname(link.dest), { recursive: true }); fs.symlinkSync(link.target, link.dest); } catch { /* ya existe */ }
  }
  const info = await probeJava(javaBin);
  if (!info) throw new Error('Se descargó el runtime oficial de Java pero no se pudo ejecutar');
  fs.writeFileSync(marker, JSON.stringify({ component: comp, version: info.version, at: new Date().toISOString() }));
  return { path: javaBin, ...info, component: comp, cached: false };
}
module.exports = { listJava, pickJava, probeJava, ensureRuntime, runtimePlatformKey };
