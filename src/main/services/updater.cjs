'use strict';
/**
 * Actualizaciones automáticas estilo Discord/Lunar contra GitHub Releases
 * de SoyHckrcitoo/moonclient:
 *  - Comprueba al arrancar y cada 4 h (si el ajuste está activo).
 *  - Si hay versión nueva, descarga el Setup EN SEGUNDO PLANO sin
 *    bloquear la app, verificando tamaño y SHA-256 (digest de la API de
 *    GitHub o hash publicado en las notas) antes de darla por buena.
 *  - Con la actualización descargada avisa «Actualización lista»:
 *    «Reiniciar y actualizar» instala en silencio (NSIS /S) encima,
 *    conservando %APPDATA%/MoonClient, y relanza la app; «Más tarde» la
 *    deja pendiente y se aplica al cerrar la app.
 *  - Nunca baja a una versión igual o menor. Errores de red en
 *    automático: silencio (solo quedan en el estado); en manual se
 *    muestran. Sin telemetría.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { compareSemver, ensureDir, hashFile } = require('./util.cjs');
const { fetchJson, downloadFile } = require('./download.cjs');

const RELEASES_URL = 'https://api.github.com/repos/SoyHckrcitoo/moonclient/releases/latest';
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

/** Elige el instalador Setup (nunca el portable ni el APK ni el código). */
function pickSetupAsset(assets) {
  const list = Array.isArray(assets) ? assets : [];
  const exe = list.filter((a) => a && /\.exe$/i.test(a.name || '') && a.browser_download_url);
  return exe.find((a) => /^MoonClient-Setup-.*\.exe$/i.test(a.name))
    || exe.find((a) => /setup/i.test(a.name) && !/portable/i.test(a.name))
    || null;
}
function isNewer(latest, current) {
  return Boolean(latest) && compareSemver(latest, current) > 0;
}
/** SHA-256 esperado: digest de la API, campo sha256 o hash en las notas. */
function expectedSha256(release, asset) {
  if (!asset) return '';
  const digest = String(asset.digest || '');
  const m = digest.match(/^sha256:([0-9a-f]{64})$/i);
  if (m) return m[1].toLowerCase();
  if (/^[0-9a-f]{64}$/i.test(String(asset.sha256 || ''))) return String(asset.sha256).toLowerCase();
  const body = String((release && release.body) || '');
  for (const line of body.split(/\r?\n/)) {
    if (line.includes(asset.name)) {
      const h = line.match(/\b([0-9a-f]{64})\b/i);
      if (h) return h[1].toLowerCase();
    }
  }
  const labelled = body.match(/sha-?256\s*[:=]?\s*([0-9a-f]{64})/i);
  return labelled ? labelled[1].toLowerCase() : '';
}
/**
 * Lanza el instalador NSIS en silencio (/S) encima de la instalación
 * actual. Con relaunch, un ayudante espera a que el instalador termine
 * y vuelve a abrir MoonClient (como Discord). Sin relaunch (al cerrar
 * la app) solo instala.
 */
function defaultLaunchInstaller(file, { exePath = '', relaunch = true, platform = process.platform, spawnFn = spawn } = {}) {
  const psQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;
  if (platform === 'win32' && relaunch && exePath) {
    const script = `$p = Start-Process -FilePath ${psQuote(file)} -ArgumentList '/S' -PassThru; `
      + `$p.WaitForExit(); Start-Process -FilePath ${psQuote(exePath)}`;
    const child = spawnFn('powershell.exe',
      ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { detached: true, stdio: 'ignore', windowsHide: true });
    if (child && child.unref) child.unref();
    return child;
  }
  const child = spawnFn(file, platform === 'win32' ? ['/S'] : [], { detached: true, stdio: 'ignore' });
  if (child && child.unref) child.unref();
  return child;
}

class Updater {
  constructor(currentVersion, emit, options = {}) {
    this.currentVersion = currentVersion;
    this.emit = emit || (() => {});
    this.fetchImpl = options.fetchImpl || null;
    this.downloadDir = options.downloadDir || null;
    this.launchInstaller = options.launchInstaller || null;
    this.exePath = options.exePath || '';
    this.downloadFn = options.downloadFn || downloadFile;
    this.hashFn = options.hashFn || ((file) => hashFile(file, 'sha256'));
    this.isAutoEnabled = options.isAutoEnabled || (() => true);
    this.intervalMs = options.intervalMs || CHECK_INTERVAL_MS;
    this.setIntervalFn = options.setIntervalFn || setInterval;
    this.clearIntervalFn = options.clearIntervalFn || clearInterval;
    this.now = options.now || (() => new Date());
    this.release = null;
    this.pending = null; // {version, file, assetName, size, sha256}
    this.timer = null;
    this.checking = null;
    this.downloading = null;
    this.installing = false;
    this.status = {
      state: 'sin-comprobar', currentVersion, latestVersion: '', url: '', notes: '',
      assetName: '', progress: 0, lastCheckAt: '', downloadedVersion: '', detail: '',
    };
  }
  getStatus() { return { ...this.status }; }
  setStatus(patch) {
    this.status = { ...this.status, ...patch, currentVersion: this.currentVersion };
    this.emit('update:status', this.getStatus());
    return this.getStatus();
  }
  pendingFile() { return this.downloadDir ? path.join(this.downloadDir, 'pending-update.json') : null; }
  savePending() {
    const f = this.pendingFile();
    if (!f) return;
    ensureDir(this.downloadDir);
    if (this.pending) fs.writeFileSync(f, JSON.stringify(this.pending, null, 2));
    else { try { fs.unlinkSync(f); } catch { /* ya no estaba */ } }
  }
  /** Recupera una actualización descargada en una sesión anterior. */
  async loadPending() {
    const f = this.pendingFile();
    if (!f) return this.getStatus();
    let pending = null;
    try { pending = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return this.getStatus(); }
    if (!pending || !isNewer(pending.version, this.currentVersion) || !pending.file || !fs.existsSync(pending.file)) {
      // Igual o menor que la instalada (ya se aplicó) o archivo perdido: limpiar.
      this.pending = null; this.savePending();
      if (pending && pending.file && !isNewer(pending.version, this.currentVersion)) {
        try { fs.unlinkSync(pending.file); } catch { /* nada */ }
      }
      return this.getStatus();
    }
    try {
      await this.verifyFile(pending.file, pending);
    } catch {
      try { fs.unlinkSync(pending.file); } catch { /* nada */ }
      this.pending = null; this.savePending();
      return this.setStatus({ state: 'error', detail: 'La actualización descargada no pasó la verificación y se descartó.' });
    }
    this.pending = pending;
    return this.setStatus({
      state: 'lista', latestVersion: pending.version, downloadedVersion: pending.version,
      assetName: pending.assetName || path.basename(pending.file), progress: 100,
      detail: `Actualización ${pending.version} lista para instalar.`,
    });
  }
  async verifyFile(file, { size, sha256 } = {}) {
    const actualSize = fs.statSync(file).size;
    if (size && actualSize !== size) {
      throw new Error(`La descarga no tiene el tamaño esperado (${actualSize} de ${size} bytes); se descartó.`);
    }
    if (sha256) {
      const actual = String(await this.hashFn(file)).toLowerCase();
      if (actual !== String(sha256).toLowerCase()) {
        throw new Error('La descarga no coincide con el SHA-256 publicado; se descartó por seguridad.');
      }
    }
    return true;
  }
  /** Arranca el ciclo automático: comprobación ya + cada intervalMs. */
  startAuto() {
    this.stopAuto();
    const tick = () => {
      let enabled = true;
      try { enabled = this.isAutoEnabled(); } catch { enabled = true; }
      if (enabled) this.check({ manual: false }).catch(() => {});
    };
    tick();
    this.timer = this.setIntervalFn(tick, this.intervalMs);
    if (this.timer && this.timer.unref) this.timer.unref();
    return this.timer;
  }
  stopAuto() {
    if (this.timer) { this.clearIntervalFn(this.timer); this.timer = null; }
  }
  async check({ manual = false } = {}) {
    if (this.checking) return this.checking;
    if (this.status.state === 'lista' || this.status.state === 'descargando' || this.status.state === 'instalando') {
      return this.getStatus();
    }
    this.checking = (async () => {
      this.setStatus({ state: 'comprobando', manual: Boolean(manual), detail: '' });
      try {
        const release = this.fetchImpl
          ? await this.fetchImpl(RELEASES_URL)
          : await fetchJson(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' } });
        const latest = String(release.tag_name || '').replace(/^v/, '');
        const asset = pickSetupAsset(release.assets);
        this.release = { ...release, latestVersion: latest, asset };
        const newer = isNewer(latest, this.currentVersion);
        const status = this.setStatus({
          state: newer ? 'actualizacion-disponible' : 'actualizado',
          latestVersion: latest,
          url: release.html_url || 'https://github.com/SoyHckrcitoo/moonclient/releases',
          notes: String(release.body || '').slice(0, 4000),
          assetName: asset ? asset.name : '',
          progress: 0,
          lastCheckAt: this.now().toISOString(),
          manual: Boolean(manual),
          detail: newer && !asset ? 'La release no trae instalador Setup para Windows.' : '',
        });
        // Descarga automática en segundo plano, sin bloquear.
        let auto = false;
        try { auto = this.isAutoEnabled(); } catch { auto = false; }
        if (newer && asset && auto) {
          this.downloadInBackground().catch(() => {});
        }
        return status;
      } catch (e) {
        return this.setStatus({
          state: e.status === 404 ? 'sin-releases' : 'error',
          lastCheckAt: this.now().toISOString(),
          url: 'https://github.com/SoyHckrcitoo/moonclient/releases',
          manual: Boolean(manual),
          detail: e.status === 404 ? 'Aún no hay releases publicadas de MoonClient' : e.message,
        });
      } finally {
        this.checking = null;
      }
    })();
    return this.checking;
  }
  /** Descarga y verifica el Setup; deja el estado en «lista». */
  async download() {
    if (this.downloading) return this.downloading;
    if (this.pending && isNewer(this.pending.version, this.currentVersion)) return this.getStatus();
    this.downloading = (async () => {
      if (!this.release || !isNewer(this.release.latestVersion, this.currentVersion)) {
        await this.check({ manual: true });
        if (this.downloading && this.status.state === 'descargando') return this.downloading;
      }
      const asset = this.release && this.release.asset;
      if (!asset || !isNewer(this.release.latestVersion, this.currentVersion)) {
        throw new Error('La última release no trae instalador Setup para Windows. Puedes descargarla desde GitHub con el enlace de la release.');
      }
      if (!this.downloadDir) throw new Error('Sin carpeta de descarga para la actualización.');
      ensureDir(this.downloadDir);
      const dest = path.join(this.downloadDir, asset.name);
      const sha256 = expectedSha256(this.release, asset);
      this.setStatus({
        state: 'descargando', progress: 0, latestVersion: this.release.latestVersion,
        assetName: asset.name, detail: `Descargando MoonClient ${this.release.latestVersion} en segundo plano…`,
      });
      try {
        await this.downloadFn(asset.browser_download_url, dest, {
          size: asset.size || undefined,
          onProgress: (done, total) => {
            const percent = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
            this.emit('update:progress', { done, total, percent, assetName: asset.name });
            this.status = { ...this.status, state: 'descargando', progress: percent };
          },
        });
        await this.verifyFile(dest, { size: asset.size || 0, sha256 });
      } catch (e) {
        try { fs.unlinkSync(dest); } catch { /* nada que borrar */ }
        this.setStatus({ state: 'error', progress: 0, detail: e.message });
        throw e;
      }
      this.pending = {
        version: this.release.latestVersion, file: dest, assetName: asset.name,
        size: asset.size || fs.statSync(dest).size, sha256,
        downloadedAt: this.now().toISOString(),
      };
      this.savePending();
      return this.setStatus({
        state: 'lista', progress: 100, downloadedVersion: this.pending.version,
        detail: `Actualización ${this.pending.version} lista. Reinicia MoonClient para aplicarla.`,
      });
    })();
    try { return await this.downloading; } finally { this.downloading = null; }
  }
  downloadInBackground() {
    if (!this.downloading) this.download().catch(() => {}); // el error queda en el estado
    return this.downloading;
  }
  /** Instala la actualización descargada y relanza la app. */
  async installAndRestart() {
    if (this.installing) return { launched: true, version: this.pending && this.pending.version };
    if (!this.pending) await this.download();
    if (!this.pending) throw new Error('No hay ninguna actualización descargada para instalar.');
    this.installing = true;
    const { file, version } = this.pending;
    this.setStatus({ state: 'instalando', progress: 100, detail: `Instalando MoonClient ${version}… la app se reiniciará sola.` });
    if (this.launchInstaller) await this.launchInstaller(file, { relaunch: true });
    else defaultLaunchInstaller(file, { exePath: this.exePath, relaunch: true });
    return { launched: true, filePath: file, version };
  }
  /** Compatibilidad: descargar (si falta) e instalar reiniciando. */
  async downloadAndLaunch() { return this.installAndRestart(); }
  /**
   * Al cerrar la app con una actualización lista: instala en silencio
   * encima sin relanzar (como Discord). Devuelve true si la lanzó.
   */
  applyOnQuit() {
    if (this.installing || !this.pending || !isNewer(this.pending.version, this.currentVersion)) return false;
    this.installing = true;
    try {
      if (this.launchInstaller) {
        const r = this.launchInstaller(this.pending.file, { relaunch: false });
        if (r && r.catch) r.catch(() => {});
      } else {
        defaultLaunchInstaller(this.pending.file, { exePath: this.exePath, relaunch: false });
      }
      return true;
    } catch {
      this.installing = false;
      return false;
    }
  }
  hasPendingUpdate() {
    return Boolean(this.pending && isNewer(this.pending.version, this.currentVersion));
  }
}
module.exports = {
  Updater, pickSetupAsset, isNewer, expectedSha256, defaultLaunchInstaller,
  RELEASES_URL, CHECK_INTERVAL_MS,
};
