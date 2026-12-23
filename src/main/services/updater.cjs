'use strict';
/**
 * Actualizaciones dentro de la app contra GitHub Releases de
 * SoyHckrcitoo/moonclient. Al arrancar (si el ajuste está activo) y con
 * «Buscar actualizaciones» en Ajustes: compara la última release con la
 * versión instalada y, si hay nueva, avisa dentro de la app con notas.
 * «Actualizar ahora» descarga el instalador Setup de esa release con
 * progreso y lo lanza para instalar ENCIMA, sin desinstalar: los datos
 * de %APPDATA%/MoonClient se conservan. «Más tarde» lo pospone. Sin
 * forzar, sin telemetría; el error de red al arrancar es silencioso y
 * solo se muestra en búsqueda manual.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { compareSemver, ensureDir } = require('./util.cjs');
const { fetchJson, downloadFile } = require('./download.cjs');

const RELEASES_URL = 'https://api.github.com/repos/SoyHckrcitoo/moonclient/releases/latest';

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

class Updater {
  constructor(currentVersion, emit, options = {}) {
    this.currentVersion = currentVersion;
    this.emit = emit || (() => {});
    this.fetchImpl = options.fetchImpl || null;
    this.downloadDir = options.downloadDir || null;
    this.launchInstaller = options.launchInstaller || null;
    this.downloadFn = options.downloadFn || downloadFile;
    this.release = null;
    this.status = { state: 'sin-comprobar', currentVersion, latestVersion: '', url: '', notes: '', assetName: '' };
  }
  getStatus() { return { ...this.status }; }
  setStatus(patch) {
    this.status = { ...this.status, ...patch, currentVersion: this.currentVersion };
    this.emit('update:status', this.getStatus());
    return this.getStatus();
  }
  async check({ manual = false } = {}) {
    try {
      const release = this.fetchImpl
        ? await this.fetchImpl(RELEASES_URL)
        : await fetchJson(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' } });
      const latest = String(release.tag_name || '').replace(/^v/, '');
      const asset = pickSetupAsset(release.assets);
      this.release = { ...release, latestVersion: latest, asset };
      return this.setStatus({
        state: isNewer(latest, this.currentVersion) ? 'actualizacion-disponible' : 'actualizado',
        latestVersion: latest,
        url: release.html_url || 'https://github.com/SoyHckrcitoo/moonclient/releases',
        notes: String(release.body || '').slice(0, 4000),
        assetName: asset ? asset.name : '',
        manual: Boolean(manual),
        detail: '',
      });
    } catch (e) {
      return this.setStatus({
        state: e.status === 404 ? 'sin-releases' : 'error',
        latestVersion: '', notes: '', assetName: '',
        url: 'https://github.com/SoyHckrcitoo/moonclient/releases',
        manual: Boolean(manual),
        detail: e.status === 404 ? 'Aún no hay releases publicadas de MoonClient' : e.message,
      });
    }
  }
  /** Descarga el Setup con progreso y lo lanza para instalar encima. */
  async downloadAndLaunch() {
    if (!this.release || !isNewer(this.release.latestVersion, this.currentVersion)) {
      await this.check({ manual: true });
    }
    const asset = this.release && this.release.asset;
    if (!asset) {
      throw new Error('La última release no trae instalador Setup para Windows. Puedes descargarla desde GitHub con el enlace de la release.');
    }
    if (!this.downloadDir) throw new Error('Sin carpeta de descarga para la actualización.');
    ensureDir(this.downloadDir);
    const dest = path.join(this.downloadDir, asset.name);
    this.setStatus({ state: 'descargando', progress: 0, detail: `Descargando ${asset.name}…` });
    await this.downloadFn(asset.browser_download_url, dest, {
      size: asset.size || undefined,
      onProgress: (done, total) => {
        const percent = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
        this.emit('update:progress', { done, total, percent, assetName: asset.name });
        this.status = { ...this.status, state: 'descargando', progress: percent };
      },
    });
    if (asset.size && fs.statSync(dest).size !== asset.size) {
      throw new Error('La descarga no tiene el tamaño esperado; no se ha lanzado el instalador.');
    }
    this.setStatus({ state: 'instalando', progress: 100, detail: 'Instalador descargado. Se abrirá para instalar encima, sin borrar tus datos.' });
    if (this.launchInstaller) {
      await this.launchInstaller(dest);
    } else {
      const child = spawn(dest, [], { detached: true, stdio: 'ignore' });
      child.unref();
    }
    return { launched: true, filePath: dest, version: this.release.latestVersion };
  }
}
module.exports = { Updater, pickSetupAsset, isNewer, RELEASES_URL };
