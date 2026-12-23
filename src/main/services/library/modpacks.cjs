'use strict';
/**
 * Moon Library — modpacks: importar .mrpack (Modrinth) y .zip CurseForge,
 * exportar .mrpack desde una instancia. Cada modpack crea una instancia
 * aislada en <dataDir>/instances/<slug>/ con instance.json:
 *   {id,name,kind:"Modded",mcVersion,loader,loaderVersion,createdAt}
 * (formato asumido para el core; si el store usa otro, debe leer este).
 */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const {
  LibraryError, slugify, safeJoin, safeFileName, downloadVerified,
  upsertRegistry, readRegistry, hashFile, MAX_FILE_BYTES,
} = require('./util.cjs');
const { readZip, writeZip } = require('./zip.cjs');
const curseforge = require('./curseforge.cjs');

const MAX_PACK_BYTES = 2 * 1024 * 1024 * 1024;
const LOADER_KEYS = { 'fabric-loader': 'fabric', forge: 'forge', 'quilt-loader': 'quilt', neoforge: 'neoforge' };
const LOADER_DEP_KEYS = { fabric: 'fabric-loader', forge: 'forge', quilt: 'quilt-loader', neoforge: 'neoforge' };

async function uniqueInstanceDir(dataDir, name) {
  const base = path.join(dataDir, 'instances');
  await fsp.mkdir(base, { recursive: true });
  let slug = slugify(name, 'modpack');
  let dir = path.join(base, slug);
  for (let n = 2; fs.existsSync(dir); n++) {
    slug = `${slugify(name, 'modpack')}-${n}`;
    dir = path.join(base, slug);
  }
  await fsp.mkdir(dir, { recursive: true });
  return { id: slug, dir };
}

async function writeInstanceJson(dir, instance) {
  await fsp.writeFile(path.join(dir, 'instance.json'), JSON.stringify(instance, null, 2), 'utf8');
}

/** Extrae overrides/ (y client-overrides/) saneando cada ruta. Devuelve avisos. */
async function extractOverrides(entries, prefixes, instancePath) {
  const warnings = [];
  let total = 0;
  for (const entry of entries) {
    const prefix = prefixes.find((p) => entry.name.startsWith(p));
    if (!prefix || entry.name.endsWith('/')) continue;
    const rel = entry.name.slice(prefix.length);
    if (!rel) continue;
    let dest;
    try {
      dest = safeJoin(instancePath, rel);
    } catch {
      warnings.push(`Archivo de overrides rechazado por ruta insegura: ${entry.name}`);
      continue;
    }
    if (entry.size > MAX_FILE_BYTES) {
      warnings.push(`Archivo de overrides demasiado grande, saltado: ${entry.name}`);
      continue;
    }
    total += entry.size;
    if (total > MAX_PACK_BYTES) throw new LibraryError('El modpack supera el tamaño máximo permitido (2 GiB).', 'MODPACK');
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, entry.data());
  }
  return warnings;
}

function parseMrpackIndex(entries) {
  const indexEntry = entries.find((e) => e.name === 'modrinth.index.json');
  if (!indexEntry) return null;
  let index;
  try { index = JSON.parse(indexEntry.data().toString('utf8')); } catch {
    throw new LibraryError('El .mrpack tiene un modrinth.index.json ilegible.', 'MODPACK');
  }
  if (index.game !== 'minecraft' || !index.dependencies || !index.dependencies.minecraft) {
    throw new LibraryError('Este .mrpack no es de Minecraft o no declara su versión.', 'MODPACK');
  }
  let loader = 'vanilla';
  let loaderVersion = null;
  for (const [key, nombre] of Object.entries(LOADER_KEYS)) {
    if (index.dependencies[key]) { loader = nombre; loaderVersion = index.dependencies[key]; }
  }
  return { index, mcVersion: index.dependencies.minecraft, loader, loaderVersion };
}

function parseCurseForgeManifest(entries) {
  const manifestEntry = entries.find((e) => e.name === 'manifest.json');
  if (!manifestEntry) return null;
  let manifest;
  try { manifest = JSON.parse(manifestEntry.data().toString('utf8')); } catch {
    throw new LibraryError('El modpack de CurseForge tiene un manifest.json ilegible.', 'MODPACK');
  }
  if (!manifest.minecraft || !manifest.minecraft.version) {
    throw new LibraryError('El manifest.json no declara la versión de Minecraft.', 'MODPACK');
  }
  let loader = 'vanilla';
  let loaderVersion = null;
  const loaders = manifest.minecraft.modLoaders || [];
  const primary = loaders.find((l) => l.primary) || loaders[0];
  if (primary && primary.id) {
    const m = String(primary.id).match(/^(fabric|forge|quilt|neoforge)-(.+)$/i);
    if (m) { loader = m[1].toLowerCase(); loaderVersion = m[2]; }
  }
  return { manifest, mcVersion: manifest.minecraft.version, loader, loaderVersion };
}

async function importMrpack(ctx, entries, parsed) {
  const { index, mcVersion, loader, loaderVersion } = parsed;
  const name = index.name || 'Modpack Modrinth';
  const { id, dir } = await uniqueInstanceDir(ctx.dataDir, name);
  const instance = {
    id, name, kind: 'Modded', mcVersion, loader, loaderVersion,
    createdAt: new Date().toISOString(), source: 'mrpack', packVersion: index.versionId || null,
  };
  await writeInstanceJson(dir, instance);
  const files = (index.files || []).filter((f) => !(f.env && f.env.client === 'unsupported'));
  const warnings = [];
  let done = 0;
  for (const file of files) {
    const dest = safeJoin(dir, file.path); // lanza si ../ — pack malicioso, se para todo
    const url = (file.downloads || [])[0];
    if (!url) { warnings.push(`Sin URL de descarga: ${file.path}`); continue; }
    ctx.emit('library:progress', { phase: 'modpack', label: `Instalando ${name}`, done, total: files.length, file: path.basename(file.path) });
    await downloadVerified(ctx, url, dest, {
      sha1: file.hashes && file.hashes.sha1,
      sha512: file.hashes && file.hashes.sha512,
    });
    await upsertRegistry(dir, {
      source: 'mrpack', projectId: file.path, versionId: index.versionId || null,
      name: path.basename(file.path), version: index.versionId || null, type: 'mod',
      file: safeFileName(file.path), relPath: file.path, downloadUrl: url,
      hashes: file.hashes || {}, installedAt: new Date().toISOString(),
    });
    done++;
  }
  warnings.push(...await extractOverrides(entries, ['client-overrides/', 'overrides/'], dir));
  ctx.emit('library:progress', { phase: 'modpack', label: `${name} instalado`, done, total: files.length, percent: 100 });
  return { instance, installedFiles: done, warnings, blocked: [] };
}

async function importCurseForgePack(ctx, entries, parsed) {
  const { manifest, mcVersion, loader, loaderVersion } = parsed;
  const name = manifest.name || 'Modpack CurseForge';
  const wanted = (manifest.files || []).filter((f) => f.required !== false);
  // Resolver archivos ANTES de crear la instancia: sin clave API se falla
  // limpio y no queda una instancia a medias.
  const resolved = await curseforge.getFilesBulk(ctx, wanted.map((f) => f.fileID));
  const byId = new Map(resolved.map((f) => [String(f.id), f]));

  const { id, dir } = await uniqueInstanceDir(ctx.dataDir, name);
  const instance = {
    id, name, kind: 'Modded', mcVersion, loader, loaderVersion,
    createdAt: new Date().toISOString(), source: 'curseforge-modpack',
    packVersion: manifest.version || null,
  };
  await writeInstanceJson(dir, instance);
  const warnings = [];
  const blocked = [];
  let done = 0;
  for (const want of wanted) {
    const file = byId.get(String(want.fileID));
    if (!file) { warnings.push(`CurseForge no devolvió el archivo ${want.fileID} (proyecto ${want.projectID}).`); continue; }
    if (!file.file.url) {
      // Autor prohíbe terceros: se respeta, se avisa con la web oficial.
      let url = `https://www.curseforge.com/projects/${want.projectID}`;
      try { url = (await curseforge.getProject(ctx, want.projectID)).url; } catch { /* vale la genérica */ }
      blocked.push({ projectId: want.projectID, file: file.file.filename, url });
      continue;
    }
    const filename = safeFileName(file.file.filename);
    ctx.emit('library:progress', { phase: 'modpack', label: `Instalando ${name}`, done, total: wanted.length, file: filename });
    await downloadVerified(ctx, file.file.url, path.join(dir, 'mods', filename), {
      sha1: file.file.sha1 || undefined,
    });
    await upsertRegistry(dir, {
      source: 'curseforge', projectId: want.projectID, versionId: want.fileID,
      name: filename, version: file.versionNumber, type: 'mod',
      file: filename, relPath: `mods/${filename}`, downloadUrl: file.file.url,
      hashes: { sha1: file.file.sha1 || null }, installedAt: new Date().toISOString(),
    });
    done++;
  }
  const overridesDir = `${String(manifest.overrides || 'overrides').replace(/\/$/, '')}/`;
  warnings.push(...await extractOverrides(entries, [overridesDir], dir));
  ctx.emit('library:progress', { phase: 'modpack', label: `${name} instalado`, done, total: wanted.length, percent: 100 });
  return { instance, installedFiles: done, warnings, blocked };
}

/** Importa .mrpack o .zip CurseForge detectando el formato por su contenido. */
async function importModpack(ctx, filePath) {
  const st = await fsp.stat(filePath).catch(() => null);
  if (!st || !st.isFile()) throw new LibraryError(`No existe el archivo ${filePath}.`, 'NO_EXISTE');
  if (st.size > MAX_PACK_BYTES) throw new LibraryError('El modpack supera el tamaño máximo permitido (2 GiB).', 'MODPACK');
  const entries = readZip(await fsp.readFile(filePath));
  const mrpack = parseMrpackIndex(entries);
  if (mrpack) return importMrpack(ctx, entries, mrpack);
  const cf = parseCurseForgeManifest(entries);
  if (cf) return importCurseForgePack(ctx, entries, cf);
  throw new LibraryError(
    'Este archivo no es un modpack compatible: falta modrinth.index.json (.mrpack) o manifest.json (CurseForge).',
    'MODPACK');
}

/**
 * Exporta una instancia como .mrpack: archivos con origen Modrinth/mrpack
 * van por URL+hashes reales calculados del disco; config/ va en overrides/.
 * Los mods manuales/CurseForge no se redistribuyen: se avisan en warnings.
 */
async function exportMrpack(ctx, { instance, instancePath, filePath }) {
  if (!instance) throw new LibraryError('No se encontró la instancia a exportar.', 'NO_EXISTE');
  const reg = await readRegistry(instancePath);
  const files = [];
  const warnings = [];
  for (const entry of reg.entries) {
    if (!entry.downloadUrl || (entry.source !== 'modrinth' && entry.source !== 'mrpack')) {
      warnings.push(`No incluido (sin origen Modrinth, no se redistribuye): ${entry.name || entry.file}`);
      continue;
    }
    const full = safeJoin(instancePath, entry.relPath || `mods/${entry.file}`);
    if (!fs.existsSync(full)) { warnings.push(`No incluido (archivo ausente): ${entry.file}`); continue; }
    files.push({
      path: entry.relPath || `mods/${entry.file}`,
      hashes: { sha1: await hashFile(full, 'sha1'), sha512: await hashFile(full, 'sha512') },
      env: { client: 'required', server: 'unsupported' },
      downloads: [entry.downloadUrl],
      fileSize: (await fsp.stat(full)).size,
    });
  }
  const dependencies = { minecraft: instance.mcVersion };
  const depKey = LOADER_DEP_KEYS[String(instance.loader || '').toLowerCase()];
  if (depKey && instance.loaderVersion) dependencies[depKey] = instance.loaderVersion;
  const index = {
    formatVersion: 1, game: 'minecraft',
    versionId: new Date().toISOString().slice(0, 10),
    name: instance.name, summary: `Exportado desde MoonClient (${instance.name})`,
    files, dependencies,
  };
  const zipFiles = [{ name: 'modrinth.index.json', data: JSON.stringify(index, null, 2) }];
  // overrides: config/ de la instancia (sin el registro de MoonClient).
  const configDir = path.join(instancePath, 'config');
  async function walk(dir, rel) {
    for (const name of await fsp.readdir(dir).catch(() => [])) {
      const full = path.join(dir, name);
      const st = await fsp.stat(full);
      if (st.isDirectory()) await walk(full, `${rel}${name}/`);
      else if (st.size <= 16 * 1024 * 1024) {
        zipFiles.push({ name: `overrides/config/${rel}${name}`, data: await fsp.readFile(full) });
      } else warnings.push(`Config demasiado grande para overrides, saltada: config/${rel}${name}`);
    }
  }
  await walk(configDir, '');
  await fsp.mkdir(path.dirname(path.resolve(filePath)), { recursive: true });
  await fsp.writeFile(filePath, writeZip(zipFiles));
  return { filePath, files: files.length, warnings };
}

module.exports = {
  importModpack, exportMrpack,
  parseMrpackIndex, parseCurseForgeManifest, extractOverrides, uniqueInstanceDir,
};
