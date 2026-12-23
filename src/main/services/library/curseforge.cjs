'use strict';
/**
 * Moon Library — CurseForge API v1 oficial (api.curseforge.com).
 * Exige API key propia del usuario (console.curseforge.com) en Ajustes.
 * Sin clave: error claro, nunca se simula ni se usa la clave de otro.
 * Archivos con downloadUrl null = el autor prohibió descargas de terceros:
 * se respeta y se manda a la web oficial, nunca se fuerza el CDN.
 */
const path = require('node:path');
const {
  LibraryError, fetchJson, downloadVerified, upsertRegistry,
  readRegistry, safeFileName, TYPE_DIRS, normalizeType,
} = require('./util.cjs');

const API = 'https://api.curseforge.com/v1';
const GAME_ID = 432; // Minecraft
// classId oficiales de CurseForge para Minecraft:
const CLASS_IDS = { mod: 6, modpack: 4471, shader: 6552, resourcepack: 12, datapack: 6945 };
// modLoaderType oficiales:
const LOADER_TYPES = { forge: 1, fabric: 4, quilt: 5, neoforge: 6 };

function requireKey(ctx) {
  const settings = (ctx.getSettings && ctx.getSettings()) || {};
  const key = settings.curseforgeApiKey;
  if (!key || !String(key).trim()) {
    throw new LibraryError(
      'CurseForge necesita tu clave API gratuita: créala en console.curseforge.com y pégala en Ajustes → Moon Library. Modrinth funciona sin clave.',
      'CURSEFORGE_SIN_CLAVE');
  }
  return String(key).trim();
}

function cfFetch(ctx, ruta, opts = {}) {
  return fetchJson(`${API}${ruta}`, {
    ...opts,
    headers: { 'x-api-key': requireKey(ctx), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
  }).catch((e) => {
    if (e.status === 401 || e.status === 403) {
      throw new LibraryError(
        'CurseForge rechazó tu clave API (401/403). Comprueba en Ajustes → Moon Library que está bien pegada y activa en console.curseforge.com.',
        'CURSEFORGE_CLAVE_INVALIDA');
    }
    throw e;
  });
}

function normalizeHit(m) {
  return {
    source: 'curseforge',
    id: m.id,
    slug: m.slug,
    title: m.name,
    author: (m.authors && m.authors[0] && m.authors[0].name) || '',
    description: m.summary || '',
    iconUrl: (m.logo && m.logo.url) || null,
    downloads: m.downloadCount || 0,
    follows: m.thumbsUpCount || 0,
    versions: [...new Set((m.latestFilesIndexes || []).map((f) => f.gameVersion))],
    categories: (m.categories || []).map((c) => c.name),
    type: 'mod',
    url: (m.links && m.links.websiteUrl) || `https://www.curseforge.com/minecraft/mc-mods/${m.slug}`,
  };
}

async function search(ctx, { query = '', type = 'mod', mcVersion, loader, offset = 0, limit = 20 } = {}) {
  const params = new URLSearchParams({
    gameId: String(GAME_ID),
    classId: String(CLASS_IDS[normalizeType(type)] || CLASS_IDS.mod),
    index: String(Math.max(0, offset | 0)),
    pageSize: String(Math.min(50, Math.max(1, limit | 0 || 20))),
    sortField: query ? '2' : '6', // 2=popularidad con búsqueda, 6=descargas
    sortOrder: 'desc',
  });
  if (query) params.set('searchFilter', String(query));
  if (mcVersion) params.set('gameVersion', String(mcVersion));
  const loaderType = loader && LOADER_TYPES[String(loader).toLowerCase()];
  if (loaderType && normalizeType(type) === 'mod') params.set('modLoaderType', String(loaderType));
  const data = await cfFetch(ctx, `/mods/search?${params}`);
  const hits = (data.data || []).map((m) => ({ ...normalizeHit(m), type: normalizeType(type) }));
  return { hits, total: (data.pagination && data.pagination.totalCount) || hits.length };
}

async function getProject(ctx, id) {
  const data = await cfFetch(ctx, `/mods/${encodeURIComponent(id)}`);
  const m = data.data;
  let body = '';
  try {
    const desc = await cfFetch(ctx, `/mods/${encodeURIComponent(id)}/description`);
    body = String(desc.data || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  } catch { /* la ficha sigue valiendo sin descripción larga */ }
  return { ...normalizeHit(m), body, gallery: (m.screenshots || []).map((s) => s.url) };
}

function normalizeFile(f, projectId) {
  const hashes = {};
  for (const h of f.hashes || []) {
    if (h.algo === 1) hashes.sha1 = h.value;       // 1 = SHA1
    if (h.algo === 2) hashes.md5 = h.value;        // 2 = MD5 (no se usa para verificar)
  }
  return {
    source: 'curseforge',
    id: f.id,
    projectId: projectId ?? f.modId,
    name: f.displayName || f.fileName,
    versionNumber: f.displayName || f.fileName,
    gameVersions: f.gameVersions || [],
    datePublished: f.fileDate,
    downloads: f.downloadCount || 0,
    dependencies: (f.dependencies || []).map((d) => ({
      projectId: d.modId,
      type: d.relationType === 3 ? 'required' : d.relationType === 2 ? 'optional' : 'other',
    })),
    file: {
      filename: f.fileName,
      url: f.downloadUrl || null, // null = autor prohíbe terceros
      size: f.fileLength,
      sha1: hashes.sha1 || null,
    },
  };
}

/** Archivos de un proyecto filtrados por versión/loader (más recientes primero). */
async function getVersions(ctx, id, { mcVersion, loader } = {}) {
  const params = new URLSearchParams({ pageSize: '50', index: '0' });
  if (mcVersion) params.set('gameVersion', String(mcVersion));
  const loaderType = loader && LOADER_TYPES[String(loader).toLowerCase()];
  if (loaderType) params.set('modLoaderType', String(loaderType));
  const data = await cfFetch(ctx, `/mods/${encodeURIComponent(id)}/files?${params}`);
  return (data.data || [])
    .filter((f) => f.releaseType === 1 || f.releaseType === 2 || f.releaseType === 3)
    .map((f) => normalizeFile(f, Number(id)));
}

async function getFile(ctx, projectId, fileId) {
  const data = await cfFetch(ctx, `/mods/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`);
  return normalizeFile(data.data, Number(projectId));
}

/** Varios archivos de golpe (modpacks): POST /v1/mods/files. */
async function getFilesBulk(ctx, fileIds) {
  if (!fileIds.length) return [];
  const data = await cfFetch(ctx, '/mods/files', { method: 'POST', body: { fileIds } });
  return (data.data || []).map((f) => normalizeFile(f, f.modId));
}

function blockedError(project, version) {
  return new LibraryError(
    `El autor de «${project.title}» no permite descargarlo desde launchers de terceros. ` +
    `Descárgalo desde su página oficial (${project.url}) y mete el archivo en la carpeta mods de tu instancia.`,
    'CURSEFORGE_BLOQUEADO');
}

/** Instala un proyecto CurseForge con dependencias obligatorias recursivas. */
async function install(ctx, { projectId, versionId, instance, instancePath, type }) {
  requireKey(ctx);
  const installed = [];
  const skipped = [];
  const visiting = new Set();

  async function installOne(pid, fileId, esDependencia) {
    const key = String(pid);
    if (visiting.has(key)) { skipped.push({ projectId: pid, reason: 'ciclo de dependencias' }); return; }
    visiting.add(key);
    try {
      const project = await getProject(ctx, pid);
      const tipo = normalizeType(type || project.type);
      let version;
      if (fileId) {
        version = await getFile(ctx, pid, fileId);
      } else {
        const versions = await getVersions(ctx, pid, {
          mcVersion: instance && instance.mcVersion,
          loader: tipo === 'mod' && instance ? instance.loader : undefined,
        });
        version = versions[0];
        if (!version) {
          throw new LibraryError(
            `«${project.title}» no tiene archivo para Minecraft ${instance ? instance.mcVersion : ''}` +
            `${instance && instance.loader ? ` con ${instance.loader}` : ''} en CurseForge.`,
            'SIN_VERSION');
        }
      }
      if (!version.file || !version.file.url) throw blockedError(project, version);

      for (const dep of version.dependencies.filter((d) => d.type === 'required')) {
        const reg = await readRegistry(instancePath);
        const ya = reg.entries.find((e) => e.source === 'curseforge' && String(e.projectId) === String(dep.projectId));
        if (ya) { skipped.push({ projectId: dep.projectId, reason: 'ya instalada' }); continue; }
        await installOne(dep.projectId, undefined, true);
      }

      const dir = TYPE_DIRS[tipo] || 'mods';
      const filename = safeFileName(version.file.filename);
      const dest = path.join(instancePath, dir, filename);
      ctx.emit('library:progress', { phase: 'download', label: `Descargando ${project.title}`, file: filename });
      await downloadVerified(ctx, version.file.url, dest, {
        sha1: version.file.sha1 || undefined,
        onProgress: (p) => ctx.emit('library:progress', { phase: 'download', label: project.title, file: filename, ...p }),
      });
      await upsertRegistry(instancePath, {
        source: 'curseforge',
        projectId: project.id,
        slug: project.slug,
        versionId: version.id,
        name: project.title,
        version: version.versionNumber,
        type: tipo,
        file: filename,
        relPath: `${dir}/${filename}`,
        downloadUrl: version.file.url,
        hashes: { sha1: version.file.sha1 || null },
        installedAt: new Date().toISOString(),
      });
      installed.push({ projectId: project.id, name: project.title, file: filename, version: version.versionNumber, dependency: !!esDependencia });
    } finally {
      visiting.delete(key);
    }
  }

  await installOne(projectId, versionId, false);
  return { installed, skipped };
}

module.exports = {
  search, getProject, getVersions, getFile, getFilesBulk, install,
  requireKey, blockedError, CLASS_IDS, LOADER_TYPES, API,
};
