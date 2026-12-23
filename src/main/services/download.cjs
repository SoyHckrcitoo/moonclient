'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { USER_AGENT, ensureDir, fileMatches } = require('./util.cjs');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, options = {}, retries = 3) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...options, headers: { 'User-Agent': USER_AGENT, ...(options.headers || {}) }, redirect: 'follow' });
      if (res.status >= 500 && attempt < retries) { await sleep(600 * (attempt + 1)); continue; }
      return res;
    } catch (e) { lastErr = e; if (attempt < retries) await sleep(600 * (attempt + 1)); }
  }
  throw new Error(`No se pudo conectar con ${new URL(url).host}: ${lastErr ? lastErr.message : 'error de red'}`);
}
async function fetchJson(url, options = {}) {
  const res = await fetchWithRetry(url, options);
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* no JSON */ }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} al pedir ${new URL(url).pathname}`);
    err.status = res.status; err.body = json || text.slice(0, 500);
    throw err;
  }
  if (json == null) throw new Error(`Respuesta no JSON de ${new URL(url).host}`);
  return json;
}
async function fetchText(url, options = {}) {
  const res = await fetchWithRetry(url, options);
  if (!res.ok) { const e = new Error(`HTTP ${res.status} al pedir ${new URL(url).pathname}`); e.status = res.status; throw e; }
  return res.text();
}
/**
 * Descarga a destino verificando hash. Si el archivo ya existe y el hash cuadra, no descarga.
 * onProgress(bytesDescargados, bytesTotales|null)
 */
async function downloadFile(url, dest, { sha1, sha512, size, onProgress, retries = 3 } = {}) {
  if (await fileMatches(dest, { sha1, sha512, size })) {
    if (onProgress) onProgress(size || fs.statSync(dest).size, size || fs.statSync(dest).size, true);
    return { path: dest, cached: true };
  }
  ensureDir(path.dirname(dest));
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const tmp = `${dest}.part-${process.pid}-${attempt}`;
    try {
      const res = await fetchWithRetry(url, {}, 0);
      if (!res.ok) { const e = new Error(`HTTP ${res.status} descargando ${path.basename(dest)}`); e.status = res.status; throw e; }
      const total = size || Number(res.headers.get('content-length')) || null;
      const algo = sha512 ? 'sha512' : sha1 ? 'sha1' : null;
      const hash = algo ? crypto.createHash(algo) : null;
      let done = 0;
      const src = Readable.fromWeb(res.body);
      src.on('data', (chunk) => { done += chunk.length; if (hash) hash.update(chunk); if (onProgress) onProgress(done, total, false); });
      await pipeline(src, fs.createWriteStream(tmp));
      if (hash) {
        const expected = String(sha512 || sha1).toLowerCase();
        if (hash.digest('hex') !== expected) throw new Error(`Hash no coincide en ${path.basename(dest)} (archivo corrupto o cambiado en origen)`);
      }
      if (size != null && fs.statSync(tmp).size !== size) throw new Error(`Tamaño incorrecto en ${path.basename(dest)}`);
      fs.renameSync(tmp, dest);
      return { path: dest, cached: false };
    } catch (e) {
      lastErr = e;
      try { fs.unlinkSync(tmp); } catch { /* nada */ }
      if (e.status && e.status < 500 && e.status !== 429) break;
      if (attempt < retries) await sleep(700 * (attempt + 1));
    }
  }
  throw lastErr;
}
/** Descarga una lista {url,dest,sha1,sha512,size,label} con concurrencia limitada y progreso agregado. */
async function downloadMany(items, { concurrency = 6, onProgress } = {}) {
  const totalBytes = items.reduce((s, i) => s + (i.size || 0), 0);
  let doneFiles = 0; let doneBytes = 0;
  const perFile = new Map();
  const report = (label) => {
    if (!onProgress) return;
    const bytes = [...perFile.values()].reduce((s, v) => s + v, 0);
    onProgress({ label, done: doneFiles, total: items.length, bytes, totalBytes, percent: totalBytes ? Math.min(100, Math.round((bytes / totalBytes) * 100)) : (items.length ? Math.round((doneFiles / items.length) * 100) : 100) });
  };
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const item = items[index++];
      await downloadFile(item.url, item.dest, {
        sha1: item.sha1, sha512: item.sha512, size: item.size,
        onProgress: (done) => { perFile.set(item.dest, done); report(item.label || path.basename(item.dest)); },
      });
      perFile.set(item.dest, item.size || perFile.get(item.dest) || 0);
      doneFiles++; doneBytes += item.size || 0;
      report(item.label || path.basename(item.dest));
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, worker);
  await Promise.all(workers);
  return { files: items.length, bytes: doneBytes };
}
module.exports = { fetchWithRetry, fetchJson, fetchText, downloadFile, downloadMany };
