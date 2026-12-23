'use strict';
/**
 * Moon Library — utilidades compartidas.
 * Seguridad: rutas saneadas (sin ../ ni absolutas), solo https, registro local.
 */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const USER_AGENT = 'SoyHckrcitoo/MoonClient/0.1.0 (github.com/SoyHckrcitoo/moonclient)';
const REGISTRY_FILE = 'moonclient-mods.json';
const MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1 GiB por archivo descargado/extraído

class LibraryError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'LibraryError';
    if (code) this.code = code;
  }
}

/** Slug seguro para carpetas de instancia: minúsculas, guiones, sin acentos. */
function slugify(name, fallback = 'instancia') {
  const s = String(name || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || fallback;
}

/**
 * Une `rel` dentro de `base` rechazando escapes (../, absolutas, unidades).
 * Acepta separadores / y \. Devuelve ruta absoluta dentro de base.
 */
function safeJoin(base, rel) {
  if (typeof rel !== 'string' || !rel.trim()) {
    throw new LibraryError('Ruta vacía o no válida.', 'RUTA_INVALIDA');
  }
  const cleaned = rel.replace(/\\/g, '/');
  if (cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned) || cleaned.includes('\0')) {
    throw new LibraryError(`Ruta no permitida: ${rel}`, 'RUTA_INVALIDA');
  }
  const parts = cleaned.split('/').filter((p) => p && p !== '.');
  if (parts.some((p) => p === '..')) {
    throw new LibraryError(`Ruta con «..» no permitida: ${rel}`, 'RUTA_INVALIDA');
  }
  const baseAbs = path.resolve(base);
  const dest = path.resolve(baseAbs, ...parts);
  if (dest !== baseAbs && !dest.startsWith(baseAbs + path.sep)) {
    throw new LibraryError(`La ruta sale de la carpeta destino: ${rel}`, 'RUTA_INVALIDA');
  }
  return dest;
}

/** Nombre de archivo suelto (sin carpetas) saneado. */
function safeFileName(name) {
  const base = path.basename(String(name || '').replace(/\\/g, '/'));
  if (!base || base === '.' || base === '..' || /[<>:"|?*\0]/.test(base)) {
    throw new LibraryError(`Nombre de archivo no válido: ${name}`, 'RUTA_INVALIDA');
  }
  return base;
}

function assertHttps(url, que = 'La URL de descarga') {
  let u;
  try { u = new URL(String(url)); } catch {
    throw new LibraryError(`${que} no es válida: ${url}`, 'URL_INVALIDA');
  }
  if (u.protocol !== 'https:') {
    throw new LibraryError(`${que} no usa https y se ha rechazado: ${url}`, 'URL_INVALIDA');
  }
  return u.toString();
}

/** fetch JSON con User-Agent propio, timeout y un reintento ante 429. */
async function fetchJson(url, { headers = {}, method = 'GET', body, timeoutMs = 30000 } = {}) {
  assertHttps(url, 'La URL de la API');
  for (let intento = 0; intento < 2; intento++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(url, {
        method,
        signal: ctrl.signal,
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      throw new LibraryError(
        e.name === 'AbortError'
          ? 'La petición tardó demasiado. Revisa tu conexión e inténtalo otra vez.'
          : `Sin conexión con el servicio (${e.message}). Revisa tu internet.`,
        'RED');
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 429 && intento === 0) {
      const espera = Math.min(Number(res.headers.get('retry-after')) || 2, 5);
      await new Promise((r) => setTimeout(r, espera * 1000));
      continue;
    }
    const texto = await res.text();
    let datos = null;
    try { datos = texto ? JSON.parse(texto) : null; } catch { /* se trata abajo */ }
    if (!res.ok) {
      const detalle = datos && (datos.description || datos.error || datos.message);
      const err = new LibraryError(
        `El servicio respondió ${res.status}${detalle ? `: ${detalle}` : ''}.`,
        res.status === 401 || res.status === 403 ? 'SIN_PERMISO' : 'API');
      err.status = res.status;
      throw err;
    }
    if (datos === null && texto) throw new LibraryError('El servicio devolvió datos que no se entienden.', 'API');
    return datos;
  }
  throw new LibraryError('El servicio está limitando las peticiones (429). Espera un poco.', 'API');
}

/** Hash de un archivo en disco (sha1/sha512). */
async function hashFile(filePath, algo) {
  const hash = crypto.createHash(algo);
  await new Promise((resolve, reject) => {
    const s = fs.createReadStream(filePath);
    s.on('data', (d) => hash.update(d));
    s.on('end', resolve);
    s.on('error', reject);
  });
  return hash.digest('hex');
}

/**
 * Descarga vía el downloadFile del core y RE-verifica hashes aquí mismo:
 * si el core ya los verificaba, es redundante pero barato; si su firma
 * difiere, Moon Library sigue sin aceptar archivos corruptos.
 */
async function downloadVerified(ctx, url, dest, { sha1, sha512, onProgress } = {}) {
  assertHttps(url);
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  await ctx.downloadFile(url, dest, { sha1, sha512, onProgress });
  const st = await fsp.stat(dest).catch(() => null);
  if (!st || st.size === 0) {
    throw new LibraryError(`La descarga no dejó ningún archivo válido en ${path.basename(dest)}.`, 'DESCARGA');
  }
  if (st.size > MAX_FILE_BYTES) {
    await fsp.rm(dest, { force: true });
    throw new LibraryError(`El archivo ${path.basename(dest)} es demasiado grande y se ha descartado.`, 'DESCARGA');
  }
  for (const [algo, esperado] of [['sha1', sha1], ['sha512', sha512]]) {
    if (!esperado) continue;
    const real = await hashFile(dest, algo);
    if (real.toLowerCase() !== String(esperado).toLowerCase()) {
      await fsp.rm(dest, { force: true });
      throw new LibraryError(
        `El archivo ${path.basename(dest)} no coincide con su huella ${algo.toUpperCase()} oficial y se ha borrado. Inténtalo otra vez.`,
        'HASH');
    }
  }
  return dest;
}

// ---------------------------------------------------------------- registro
async function readRegistry(instancePath) {
  try {
    const raw = await fsp.readFile(path.join(instancePath, REGISTRY_FILE), 'utf8');
    const data = JSON.parse(raw);
    if (Array.isArray(data.entries)) return data;
  } catch { /* sin registro todavía */ }
  return { version: 1, entries: [] };
}

async function writeRegistry(instancePath, registry) {
  await fsp.mkdir(instancePath, { recursive: true });
  const dest = path.join(instancePath, REGISTRY_FILE);
  const tmp = `${dest}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(registry, null, 2), 'utf8');
  await fsp.rename(tmp, dest);
}

/** Añade o sustituye (por fuente+proyecto) una entrada del registro. */
async function upsertRegistry(instancePath, entry) {
  const reg = await readRegistry(instancePath);
  const i = reg.entries.findIndex(
    (e) => e.source === entry.source && String(e.projectId) === String(entry.projectId));
  if (i >= 0) reg.entries[i] = { ...reg.entries[i], ...entry };
  else reg.entries.push(entry);
  await writeRegistry(instancePath, reg);
  return reg;
}

/** Carpeta destino dentro de la instancia según tipo de proyecto. */
const TYPE_DIRS = {
  mod: 'mods',
  shader: 'shaderpacks',
  resourcepack: 'resourcepacks',
  // Los datapacks van por mundo en vanilla; MoonClient los guarda en
  // <instancia>/datapacks/ para que el usuario los copie a su mundo.
  datapack: 'datapacks',
  modpack: 'modpacks',
};

function normalizeType(type) {
  const t = String(type || 'mod').toLowerCase();
  if (t === 'shaderpack') return 'shader';
  if (t === 'resource-pack') return 'resourcepack';
  return TYPE_DIRS[t] ? t : 'mod';
}

module.exports = {
  USER_AGENT, REGISTRY_FILE, MAX_FILE_BYTES, TYPE_DIRS,
  LibraryError, slugify, safeJoin, safeFileName, assertHttps,
  fetchJson, hashFile, downloadVerified,
  readRegistry, writeRegistry, upsertRegistry, normalizeType,
};
