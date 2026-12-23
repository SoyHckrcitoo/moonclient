'use strict';
/** Manifiesto oficial de Mojang + loaders Fabric/Quilt (meta API) y Forge/NeoForge (installer oficial). */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { ensureDir, readJson, writeJsonAtomic } = require('./util.cjs');
const { fetchJson, fetchText, downloadFile } = require('./download.cjs');

const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';

function neoForgePrefix(mcVersion) {
  const parts = String(mcVersion).split('.').map((n) => parseInt(n, 10));
  if (parts[0] !== 1 || parts.length < 2) return null;
  return `${parts[1]}.${parts[2] || 0}.`;
}
function parseMavenVersions(xml) {
  return [...String(xml).matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]);
}

class Versions {
  constructor(store) {
    this.store = store;
    this.cacheFile = path.join(store.dataDir, 'cache', 'version-manifest.json');
    this.manifest = null;
  }
  async getManifest(force = false) {
    if (this.manifest && !force) return this.manifest;
    try {
      this.manifest = await fetchJson(MANIFEST_URL);
      writeJsonAtomic(this.cacheFile, { fetchedAt: Date.now(), manifest: this.manifest });
    } catch (e) {
      const cached = readJson(this.cacheFile, null);
      if (cached?.manifest) { this.manifest = cached.manifest; return this.manifest; }
      throw new Error(`No se pudo descargar la lista oficial de versiones de Mojang: ${e.message}`);
    }
    return this.manifest;
  }
  async list(type) {
    const manifest = await this.getManifest();
    return manifest.versions
      .filter((v) => !type || v.type === type)
      .map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime }));
  }
  async latestRelease() {
    const manifest = await this.getManifest();
    return manifest.latest?.release || '';
  }
  localVersionJson(id) {
    const file = path.join(this.store.sharedDir, 'versions', id, `${id}.json`);
    return readJson(file, null);
  }
  async versionJson(id) {
    const local = this.localVersionJson(id);
    if (local) return local;
    const manifest = await this.getManifest();
    const entry = manifest.versions.find((v) => v.id === id);
    if (!entry) throw new Error(`Versión ${id} no encontrada en el manifiesto oficial de Mojang`);
    const json = await fetchJson(entry.url);
    const dir = ensureDir(path.join(this.store.sharedDir, 'versions', id));
    writeJsonAtomic(path.join(dir, `${id}.json`), json);
    return json;
  }
  /** Resuelve inheritsFrom fusionando libraries/arguments/descargas (el hijo manda). */
  async resolveVersion(id, depth = 0) {
    if (depth > 5) throw new Error(`Cadena de herencia de versiones demasiado larga en ${id}`);
    const json = await this.versionJson(id);
    if (!json.inheritsFrom) return { ...json, resolvedId: id };
    const parent = await this.resolveVersion(json.inheritsFrom, depth + 1);
    const libByName = new Map();
    for (const lib of [...(parent.libraries || []), ...(json.libraries || [])]) libByName.set(lib.name, lib);
    const mergeArgs = (kind) => [...(parent.arguments?.[kind] || []), ...(json.arguments?.[kind] || [])];
    return {
      ...parent, ...json,
      resolvedId: id,
      mainClass: json.mainClass || parent.mainClass,
      assetIndex: json.assetIndex || parent.assetIndex,
      assets: json.assets || parent.assets,
      javaVersion: json.javaVersion || parent.javaVersion,
      downloads: { ...(parent.downloads || {}), ...(json.downloads || {}) },
      libraries: [...libByName.values()],
      arguments: (json.arguments || parent.arguments)
        ? { jvm: mergeArgs('jvm'), game: mergeArgs('game') } : undefined,
      minecraftArguments: json.minecraftArguments || parent.minecraftArguments,
      logging: json.logging || parent.logging,
      inheritsFrom: undefined,
    };
  }

  async loaders(mcVersion) {
    const out = { fabric: [], quilt: [], forge: [], neoforge: [] };
    const jobs = [
      fetchJson(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`)
        .then((r) => { out.fabric = [...r].sort((a, b) => Number(b.loader.stable) - Number(a.loader.stable)).map((e) => e.loader.version); }).catch(() => {}),
      fetchJson(`https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(mcVersion)}`)
        .then((r) => { out.quilt = [...r].sort((a, b) => Number(!/beta|alpha|pre/i.test(b.loader.version)) - Number(!/beta|alpha|pre/i.test(a.loader.version))).map((e) => e.loader.version); }).catch(() => {}),
      fetchText('https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml')
        .then((xml) => {
          out.forge = parseMavenVersions(xml)
            .filter((v) => v.startsWith(`${mcVersion}-`))
            .map((v) => v.slice(mcVersion.length + 1)).reverse();
        }).catch(() => {}),
      fetchText('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml')
        .then((xml) => {
          const prefix = neoForgePrefix(mcVersion);
          out.neoforge = prefix ? parseMavenVersions(xml).filter((v) => v.startsWith(prefix)).reverse() : [];
        }).catch(() => {}),
    ];
    await Promise.all(jobs);
    return out;
  }

  /**
   * Instala el loader de la instancia y devuelve el id de versión a lanzar.
   * javaPath solo hace falta para Forge/NeoForge (installer oficial).
   */
  async installLoader(instance, { javaPath, emitLog } = {}) {
    const { mcVersion, loader } = instance;
    let loaderVersion = instance.loaderVersion;
    if (!loader || loader === 'vanilla') return mcVersion;
    if (!loaderVersion) {
      const available = await this.loaders(mcVersion);
      loaderVersion = available[loader]?.[0];
      if (!loaderVersion) throw new Error(`No hay ${loader} disponible para Minecraft ${mcVersion}`);
      this.store.updateInstance(instance.id, { loaderVersion });
      instance.loaderVersion = loaderVersion;
    }
    if (loader === 'fabric' || loader === 'quilt') {
      const id = `${loader}-loader-${loaderVersion}-${mcVersion}`;
      if (!this.localVersionJson(id)) {
        const base = loader === 'fabric' ? 'https://meta.fabricmc.net/v2' : 'https://meta.quiltmc.org/v3';
        const profile = await fetchJson(`${base}/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(loaderVersion)}/profile/json`);
        const dir = ensureDir(path.join(this.store.sharedDir, 'versions', id));
        writeJsonAtomic(path.join(dir, `${id}.json`), profile);
      }
      return id;
    }
    if (loader === 'forge' || loader === 'neoforge') {
      const id = loader === 'forge' ? `${mcVersion}-forge-${loaderVersion}` : `neoforge-${loaderVersion}`;
      if (this.localVersionJson(id)) return id;
      if (!javaPath) throw new Error(`Para instalar ${loader} hace falta Java y no se encontró ninguno`);
      const url = loader === 'forge'
        ? `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${loaderVersion}/forge-${mcVersion}-${loaderVersion}-installer.jar`
        : `https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/neoforge-${loaderVersion}-installer.jar`;
      const installer = path.join(this.store.sharedDir, 'installers', `${loader}-${mcVersion}-${loaderVersion}-installer.jar`);
      await downloadFile(url, installer, {});
      // El installer oficial espera un directorio tipo .minecraft con launcher_profiles.json.
      const mcDir = ensureDir(this.store.sharedDir);
      const profiles = path.join(mcDir, 'launcher_profiles.json');
      if (!fs.existsSync(profiles)) writeJsonAtomic(profiles, { profiles: {}, version: 3 });
      await this.versionJson(mcVersion); // el installer necesita la versión base presente
      await runInstaller(javaPath, installer, mcDir, emitLog);
      // El installer puede nombrar la versión de otra forma: buscar la que herede de mcVersion.
      if (this.localVersionJson(id)) return id;
      const versionsDir = path.join(mcDir, 'versions');
      for (const name of fs.existsSync(versionsDir) ? fs.readdirSync(versionsDir) : []) {
        const json = this.localVersionJson(name);
        if (json && json.inheritsFrom === mcVersion && name.toLowerCase().includes(loader)) return name;
      }
      throw new Error(`El installer oficial de ${loader} terminó pero no apareció su perfil de versión. Revisa el log.`);
    }
    throw new Error(`Loader no soportado: ${loader}`);
  }
}
function runInstaller(javaPath, installer, mcDir, emitLog) {
  return new Promise((resolve, reject) => {
    const child = spawn(javaPath, ['-jar', installer, '--installClient', mcDir], { windowsHide: true });
    let tail = '';
    const onData = (d) => {
      const text = d.toString();
      tail = (tail + text).slice(-4000);
      if (emitLog) text.split(/\r?\n/).filter(Boolean).forEach((line) => emitLog(line));
    };
    child.stdout.on('data', onData); child.stderr.on('data', onData);
    child.on('error', (e) => reject(new Error(`No se pudo ejecutar el installer oficial: ${e.message}`)));
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`El installer oficial falló (código ${code}). Últimas líneas:\n${tail.split(/\r?\n/).slice(-8).join('\n')}`));
    });
  });
}
module.exports = { Versions, neoForgePrefix, parseMavenVersions, MANIFEST_URL };
