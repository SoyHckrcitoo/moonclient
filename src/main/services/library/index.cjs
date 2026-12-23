'use strict';
/**
 * Moon Library — registro IPC (library:*, mods:*, modpacks:*).
 * Contrato: docs/IPC-CONTRACT.md. handle(channel, fn) ya envuelve {ok,data}.
 *
 * Asunciones sobre el core (documentadas para quien lo integre):
 * - getSettings() devuelve settings internos, con curseforgeApiKey real
 *   (solo vive en main; nunca se devuelve al renderer).
 * - getInstance(id) → instancia {id,name,mcVersion,loader,...} o null.
 * - instanceDir(id) → ruta absoluta de la instancia.
 * - downloadFile(url, dest, {sha1, sha512, onProgress}) descarga y verifica;
 *   Moon Library re-verifica los hashes igualmente por seguridad.
 * - emit(event, payload) manda eventos al renderer.
 * - dataDir → raíz de datos; los modpacks crean instances/<slug>/ con
 *   instance.json {id,name,kind,mcVersion,loader,loaderVersion,createdAt}.
 */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { LibraryError, normalizeType } = require('./util.cjs');
const modrinth = require('./modrinth.cjs');
const curseforge = require('./curseforge.cjs');
const mods = require('./mods.cjs');
const modpacks = require('./modpacks.cjs');

function registerLibrary({ handle, getSettings, getInstance, instanceDir, downloadFile, emit, dataDir }) {
  const ctx = {
    getSettings, getInstance, instanceDir, downloadFile,
    emit: typeof emit === 'function' ? emit : () => {},
    dataDir,
  };

  function instanciaOError(instanceId) {
    if (!instanceId) throw new LibraryError('Elige primero una instancia/perfil.', 'SIN_INSTANCIA');
    const instance = getInstance(instanceId);
    if (!instance) throw new LibraryError(`No existe la instancia «${instanceId}».`, 'NO_EXISTE');
    return { instance, instancePath: instanceDir(instanceId) };
  }

  // ---------------------------------------------------------- library:*
  handle('library:search', async (p = {}) => {
    const source = p.source || 'both';
    const query = {
      query: p.query || '', type: normalizeType(p.type),
      mcVersion: p.mcVersion, loader: p.loader, offset: p.offset || 0, limit: p.limit || 20,
    };
    if (source === 'modrinth') return { ...(await modrinth.search(query)), warnings: [] };
    if (source === 'curseforge') return { ...(await curseforge.search(ctx, query)), warnings: [] };
    // both: si una fuente falla (p. ej. CurseForge sin clave) se devuelve
    // la otra con el aviso, nunca una lista vacía fingiendo que no hay nada.
    const [mr, cf] = await Promise.allSettled([modrinth.search(query), curseforge.search(ctx, query)]);
    if (mr.status === 'rejected' && cf.status === 'rejected') throw mr.reason;
    const warnings = [];
    if (mr.status === 'rejected') warnings.push(`Modrinth: ${mr.reason.message}`);
    if (cf.status === 'rejected') warnings.push(`CurseForge: ${cf.reason.message}`);
    const hits = [
      ...(mr.status === 'fulfilled' ? mr.value.hits : []),
      ...(cf.status === 'fulfilled' ? cf.value.hits : []),
    ].sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    return {
      hits,
      total: (mr.status === 'fulfilled' ? mr.value.total : 0) + (cf.status === 'fulfilled' ? cf.value.total : 0),
      warnings,
    };
  });

  handle('library:project', async (p = {}) => {
    const { source, id, instanceId } = p;
    if (!id) throw new LibraryError('Falta el proyecto a consultar.', 'SIN_PROYECTO');
    const instance = instanceId ? getInstance(instanceId) : null;
    const compat = {
      mcVersion: p.mcVersion || (instance && instance.mcVersion),
      loader: p.loader || (instance && instance.loader),
    };
    if (source === 'curseforge') {
      const project = await curseforge.getProject(ctx, id);
      const versions = await curseforge.getVersions(ctx, id, compat).catch(() => []);
      return { project, versions };
    }
    const project = await modrinth.getProject(id);
    const versions = await modrinth.getVersions(id, compat).catch(() => []);
    return { project, versions };
  });

  handle('library:install', async (p = {}) => {
    const { source = 'modrinth', projectId, versionId, instanceId, type } = p;
    if (!projectId) throw new LibraryError('Falta el proyecto a instalar.', 'SIN_PROYECTO');
    const { instance, instancePath } = instanciaOError(instanceId);

    // Modpack desde la tienda: descargar el archivo e importarlo como
    // instancia nueva aislada (no se mete dentro de la instancia actual).
    const esModpack = normalizeType(type) === 'modpack';
    if (esModpack) {
      const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'moonclient-pack-'));
      try {
        let filePath;
        if (source === 'curseforge') {
          const versions = versionId
            ? [await curseforge.getFile(ctx, projectId, versionId)]
            : await curseforge.getVersions(ctx, projectId, { mcVersion: instance.mcVersion });
          const v = versions[0];
          if (!v) throw new LibraryError('Ese modpack no tiene archivo para tu versión en CurseForge.', 'SIN_VERSION');
          if (!v.file.url) {
            const project = await curseforge.getProject(ctx, projectId);
            throw curseforge.blockedError(project, v);
          }
          filePath = path.join(tmp, v.file.filename);
          const { downloadVerified } = require('./util.cjs');
          await downloadVerified(ctx, v.file.url, filePath, { sha1: v.file.sha1 || undefined });
        } else {
          const versions = versionId
            ? [await modrinth.getVersion(versionId)]
            : await modrinth.getVersions(projectId, { mcVersion: instance.mcVersion });
          const v = versions[0];
          if (!v || !v.file) throw new LibraryError('Ese modpack no tiene archivo descargable en Modrinth.', 'SIN_VERSION');
          filePath = path.join(tmp, v.file.filename);
          const { downloadVerified } = require('./util.cjs');
          await downloadVerified(ctx, v.file.url, filePath, { sha1: v.file.sha1, sha512: v.file.sha512 });
        }
        return await modpacks.importModpack(ctx, filePath);
      } finally {
        await fsp.rm(tmp, { recursive: true, force: true });
      }
    }

    const instalador = source === 'curseforge' ? curseforge.install : modrinth.install;
    return instalador(ctx, { projectId, versionId, instance, instancePath, type });
  });

  // ------------------------------------------------------------- mods:*
  handle('mods:list', async (p = {}) => {
    const { instancePath } = instanciaOError(p.instanceId);
    return mods.listMods(instancePath);
  });
  handle('mods:toggle', async (p = {}) => {
    const { instancePath } = instanciaOError(p.instanceId);
    return mods.toggleMod(instancePath, p.file);
  });
  handle('mods:remove', async (p = {}) => {
    const { instancePath } = instanciaOError(p.instanceId);
    return mods.removeMod(instancePath, p.file);
  });
  handle('mods:checkUpdates', async (p = {}) => {
    const { instance, instancePath } = instanciaOError(p.instanceId);
    return mods.checkUpdates(ctx, instancePath, instance);
  });
  handle('mods:update', async (p = {}) => {
    const { instance, instancePath } = instanciaOError(p.instanceId);
    return mods.updateMod(ctx, instancePath, instance, p.file);
  });

  // --------------------------------------------------------- modpacks:*
  handle('modpacks:import', async (p = {}) => {
    if (!p.filePath) throw new LibraryError('Elige el archivo del modpack (.mrpack o .zip de CurseForge).', 'SIN_ARCHIVO');
    if (!fs.existsSync(p.filePath)) throw new LibraryError(`No existe el archivo ${p.filePath}.`, 'NO_EXISTE');
    return modpacks.importModpack(ctx, p.filePath);
  });
  handle('modpacks:export', async (p = {}) => {
    const { instance, instancePath } = instanciaOError(p.instanceId);
    if (!p.filePath) throw new LibraryError('Elige dónde guardar el .mrpack exportado.', 'SIN_ARCHIVO');
    if (p.format && p.format !== 'mrpack') {
      throw new LibraryError(`Formato de exportación no soportado: ${p.format}. Solo .mrpack.`, 'FORMATO');
    }
    return modpacks.exportMrpack(ctx, { instance, instancePath, filePath: p.filePath });
  });
}

module.exports = {
  registerLibrary,
  // Para tests y para el core si necesita piezas sueltas:
  _internals: {
    modrinth, curseforge, mods, modpacks,
    zip: require('./zip.cjs'), util: require('./util.cjs'),
  },
};
