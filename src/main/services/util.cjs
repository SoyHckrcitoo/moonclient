'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const USER_AGENT = 'SoyHckrcitoo/MoonClient/0.2.1 (github.com/SoyHckrcitoo/moonclient)';

function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); return dir; }
function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJsonAtomic(file, value) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}
function newId(prefix = 'id') { return `${prefix}-${crypto.randomUUID().slice(0, 8)}`; }
function osName(platform = process.platform) {
  if (platform === 'win32') return 'windows';
  if (platform === 'darwin') return 'osx';
  return 'linux';
}
function hashFile(file, algo = 'sha1') {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash(algo);
    const s = fs.createReadStream(file);
    s.on('error', reject); s.on('data', (d) => h.update(d)); s.on('end', () => resolve(h.digest('hex')));
  });
}
async function fileMatches(file, { sha1, sha512, size } = {}) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return false;
    if (size != null && st.size !== size) return false;
    if (sha512) return (await hashFile(file, 'sha512')) === String(sha512).toLowerCase();
    if (sha1) return (await hashFile(file, 'sha1')) === String(sha1).toLowerCase();
    return true;
  } catch { return false; }
}
/** Evalúa las `rules` de un JSON de versión de Mojang. Sin rules = permitido. */
function rulesAllow(rules, ctx = {}) {
  if (!Array.isArray(rules) || rules.length === 0) return true;
  const os = ctx.os || osName();
  const arch = ctx.arch || process.arch;
  const features = ctx.features || {};
  let allowed = false;
  for (const rule of rules) {
    let match = true;
    if (rule.os) {
      if (rule.os.name && rule.os.name !== os) match = false;
      if (rule.os.arch && !new RegExp(rule.os.arch).test(arch)) match = false;
      if (rule.os.version && ctx.osVersion && !new RegExp(rule.os.version).test(ctx.osVersion)) match = false;
    }
    if (rule.features) {
      for (const [k, v] of Object.entries(rule.features)) {
        if (Boolean(features[k]) !== Boolean(v)) { match = false; break; }
      }
    }
    if (match) allowed = rule.action === 'allow';
  }
  return allowed;
}
function replacePlaceholders(str, map) {
  return String(str).replace(/\$\{([^}]+)\}/g, (m, key) => (key in map ? String(map[key]) : m));
}
/** "group:artifact:version[:classifier]" -> ruta Maven relativa. */
function mavenPath(coord) {
  const [group, artifact, version, classifier] = String(coord).split(':');
  if (!group || !artifact || !version) throw new Error(`Coordenada Maven no válida: ${coord}`);
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ''}.jar`;
  return [...group.split('.'), artifact, version, file].join('/');
}
function splitArgs(str) {
  const out = []; let cur = ''; let quote = null;
  for (const ch of String(str || '')) {
    if (quote) { if (ch === quote) quote = null; else cur += ch; }
    else if (ch === '"' || ch === "'") quote = ch;
    else if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = ''; } }
    else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
/** Parsea la salida de `java -version` (stderr). */
function parseJavaVersion(output) {
  const text = String(output || '');
  const m = text.match(/version "([^"]+)"/) || text.match(/openjdk (\d[\w.+-]*)/i);
  if (!m) return null;
  const raw = m[1];
  let major;
  if (raw.startsWith('1.')) major = parseInt(raw.split('.')[1], 10);
  else major = parseInt(raw.split(/[.+_-]/)[0], 10);
  const vendorLine = text.split(/\r?\n/).find((l) => /runtime|openjdk|temurin|zulu|corretto|microsoft|oracle/i.test(l)) || '';
  return { version: raw, major: Number.isFinite(major) ? major : null, vendor: vendorLine.trim() };
}
function compareSemver(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
  return 0;
}
function safeJoin(base, rel) {
  const dest = path.resolve(base, rel);
  const root = path.resolve(base);
  if (dest !== root && !dest.startsWith(root + path.sep)) throw new Error(`Ruta fuera del directorio permitido: ${rel}`);
  return dest;
}
module.exports = { USER_AGENT, ensureDir, readJson, writeJsonAtomic, newId, osName, hashFile, fileMatches, rulesAllow, replacePlaceholders, mavenPath, splitArgs, parseJavaVersion, compareSemver, safeJoin };
