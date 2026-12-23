'use strict';
/** Moon Library — Modrinth API v2 pública (sin clave). https://docs.modrinth.com */
const path = require('node:path');
const {
  LibraryError, fetchJson, downloadVerified, upsertRegistry,
  readRegistry, safeFileName, TYPE_DIRS, normalizeType,
} = require('./util.cjs');

const API = 'https://api.modrinth.com/v2';

function normalizeHit(h) {
  return {
    source: 'modrinth',
    id: h.project_id || h.id,
    slug: h.slug,
    title: h.title,
    author: h.author || (h.team ? '' : ''),
    description: h.description || '',
    iconUrl: h.icon_url || null,
    downloads: h.downloads || 0,
    follows: h.follows ?? h.followers ?? 0,
    versions: h.versions || h.game_versions || [],
    categories: h.categories || [],
    type: normalizeType(h.project_type),
    url: `https://modrinth.com/${h.project_type || 'mod'}/${h.slug}`,
  };
}

async function search({ query = '', type = 'mod', mcVersion, loader, offset = 0, limit = 20 } = {}) {
  const facets = [[`project_type:${normalizeType(type)}`]];
  if (mcVersion) facets.push([`versions:${mcVersion}`]);
  // En Modrinth el loader es una categoría (fabric/forge/quilt/neoforge).
  if (loader && normalizeType(type) === 'mod') facets.push([`categories:${String(loader).toLowerCase()}`]);
  const params = new URLSearchParams({
    query: String(query || ''),
    facets: JSON.stringify(facets),
    offset: String(Math.max(0, offset | 0)),
    limit: String(Math.min(50, Math.max(1, limit | 0 || 20))),
    index: query ? 'relevance' : 'downloads',
  });
  const data = await fetchJson(`${API}/search?${params}`);
  return { hits: (data.hits || []).map(normalizeHit), total: data.total_hits || 0 };
}

async function getProject(id) {
  const p = await fetchJson(`${API}/project/${encodeURIComponent(id)}`);
  return {
    ...normalizeHit({ ...p, project_id: p.id }),
    body: p.body || '',
    license: p.license ? p.license.name : null,
    loaders: p.loaders || [],
    gameVersions: p.game_versions || [],
    gallery: (p.gallery || []).map((g) => g.url),
    sourceUrl: p.source_url || null,
  };
}

/** Versiones de un proyecto, filtradas por versión de Minecraft y loader. */
async function getVersions(id, { mcVersion, loader } = {}) {
  const params = new URLSearchParams();
  if (mcVersion) params.set('game_versions', JSON.stringify([mcVersion]));
  if (loader) params.set('loaders', JSON.stringify([String(loader).toLowerCase()]));
  const qs = params.toString();
  const versions = await fetchJson(`${API}/project/${encodeURIComponent(id)}/version${qs ? `?${qs}` : ''}`);
  return versions.map(normalizeVersion);
}

function normalizeVersion(v) {
  const primary = (v.files || []).find((f) => f.primary) || (v.files || [])[0] || null;
  return {
    source: 'modrinth',
    id: v.id,
    projectId: v.project_id,
    name: v.name,
    versionNumber: v.version_number,
    gameVersions: v.game_versions || [],
    loaders: v.loaders || [],
    datePublished: v.date_published,
    downloads: v.downloads || 0,
    changelog: v.changelog || '',
    dependencies: (v.dependencies || []).map((d) => ({
      versionId: d.version_id || null,
      projectId: d.project_id || null,
      type: d.dependency_type,
    })),
    file: primary ? {
      filename: primary.filename,
      url: primary.url,
      size: primary.size,
      sha1: primary.hashes && primary.hashes.sha1,
      sha512: primary.hashes && primary.hashes.sha512,
    } : null,
  };
}

async function getVersion(versionId) {
  return normalizeVersion(await fetchJson(`${API}/version/${encodeURIComponent(versionId)}`));
}

/**
 * Instala un proyecto Modrinth en una instancia, con dependencias
 * obligatorias recursivas (detección de ciclos por projectId).
 * Devuelve {installed:[{projectId,name,file,dependency}], skipped:[...]}
 */
async function install(ctx, { projectId, versionId, instance, instancePath, type }) {
  const installed = [];
  const skipped = [];
  const visiting = new Set();

  async function installOne(pid, vid, esDependencia) {
    if (visiting.has(pid)) { skipped.push({ projectId: pid, reason: 'ciclo de dependencias' }); return; }
    visiting.add(pid);
    try {
      const project = await getProject(pid);
      const tipo = normalizeType(type || project.type);
      let version;
      if (vid) {
        version = await getVersion(vid);
      } else {
        const versions = await getVersions(pid, {
          mcVersion: instance && instance.mcVersion,
          loader: tipo === 'mod' && instance ? instance.loader : undefined,
        });
        version = versions[0];
        if (!version) {
          throw new LibraryError(
            `«${project.title}» no tiene versión para Minecraft ${instance ? instance.mcVersion : ''}` +
            `${instance && instance.loader ? ` con ${instance.loader}` : ''}. Prueba con otra versión o loader.`,
            'SIN_VERSION');
        }
      }
      if (!version.file) throw new LibraryError(`«${project.title}» no ofrece archivo descargable en esa versión.`, 'SIN_ARCHIVO');

      // Dependencias obligatorias primero (para que el mod arranque a la primera).
      for (const dep of version.dependencies.filter((d) => d.type === 'required')) {
        const depProject = dep.projectId || (dep.versionId ? (await getVersion(dep.versionId)).projectId : null);
        if (!depProject) continue;
        const reg = await readRegistry(instancePath);
        const ya = reg.entries.find((e) => e.source === 'modrinth' && String(e.projectId) === String(depProject));
        if (ya) { skipped.push({ projectId: depProject, reason: 'ya instalada' }); continue; }
        await installOne(depProject, dep.versionId || undefined, true);
      }

      const dir = TYPE_DIRS[tipo] || 'mods';
      const filename = safeFileName(version.file.filename);
      const dest = path.join(instancePath, dir, filename);
      ctx.emit('library:progress', { phase: 'download', label: `Descargando ${project.title}`, file: filename });
      await downloadVerified(ctx, version.file.url, dest, {
        sha1: version.file.sha1,
        sha512: version.file.sha512,
        onProgress: (p) => ctx.emit('library:progress', { phase: 'download', label: project.title, file: filename, ...p }),
      });
      await upsertRegistry(instancePath, {
        source: 'modrinth',
        projectId: project.id,
        slug: project.slug,
        versionId: version.id,
        name: project.title,
        version: version.versionNumber,
        type: tipo,
        file: filename,
        relPath: `${dir}/${filename}`,
        downloadUrl: version.file.url,
        hashes: { sha1: version.file.sha1 || null, sha512: version.file.sha512 || null },
        installedAt: new Date().toISOString(),
      });
      installed.push({ projectId: project.id, name: project.title, file: filename, version: version.versionNumber, dependency: !!esDependencia });
    } finally {
      visiting.delete(pid);
    }
  }

  await installOne(projectId, versionId, false);
  return { installed, skipped };
}

module.exports = { search, getProject, getVersions, getVersion, install, normalizeHit, API };
