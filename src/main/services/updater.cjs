'use strict';
/**
 * Comprobación de actualizaciones contra GitHub Releases de SoyHckrcitoo/moonclient.
 * Sin electron-updater (cero dependencias extra): detecta versión nueva y ofrece abrir
 * la release; nunca descarga ni ejecuta instaladores por su cuenta.
 */
const { compareSemver } = require('./util.cjs');
const { fetchJson } = require('./download.cjs');

class Updater {
  constructor(currentVersion, emit) {
    this.currentVersion = currentVersion;
    this.emit = emit || (() => {});
    this.status = { state: 'sin-comprobar', currentVersion, latestVersion: '', url: '' };
  }
  getStatus() { return { ...this.status }; }
  async check() {
    try {
      const release = await fetchJson('https://api.github.com/repos/SoyHckrcitoo/moonclient/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      const latest = String(release.tag_name || '').replace(/^v/, '');
      this.status = {
        state: latest && compareSemver(latest, this.currentVersion) > 0 ? 'actualizacion-disponible' : 'actualizado',
        currentVersion: this.currentVersion, latestVersion: latest,
        url: release.html_url || 'https://github.com/SoyHckrcitoo/moonclient/releases',
      };
    } catch (e) {
      this.status = {
        state: e.status === 404 ? 'sin-releases' : 'error',
        currentVersion: this.currentVersion, latestVersion: '',
        url: 'https://github.com/SoyHckrcitoo/moonclient/releases',
        detail: e.status === 404 ? 'Aún no hay releases publicadas de MoonClient' : e.message,
      };
    }
    this.emit('update:status', this.getStatus());
    return this.getStatus();
  }
}
module.exports = { Updater };
