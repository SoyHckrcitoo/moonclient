'use strict';
/** Moon Library — gestión de mods instalados en una instancia (archivos reales + registro). */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { LibraryError, readRegistry, writeRegistry, safeFileName } = require('./util.cjs');
const modrinth = require('./modrinth.cjs');
const curseforge = require('./curseforge.cjs');

function modsDir(instancePath) { return path.join(instancePath, 'mods'); }

/** Lista los .jar de mods/ (activos y .disabled) cruzados con el registro. */
async function listMods(instancePath) {
  const dir = modsDir(instancePath);
  await fsp.mkdir(dir, { recursive: true });
  const reg = await readRegistry(instancePath);
  const byFile = new Map(reg.entries.map((e) => [e.file, e]));
  const out = [];
  for (const name of await fsp.readdir(dir)) {
    const enabled = name.endsWith('.jar');
    const disabled = name.endsWith('.jar.disabled');
    if (!enabled && !disabled) continue;
    const st = await fsp.stat(path.join(dir, name)).catch(() => null);
    if (!st || !st.isFile()) continue;
    const entry = byFile.get(name) || byFile.get(name.replace(/\.disabled$/, '')) || null;
    out.push({
      file: name,
      name: entry ? entry.name : name.replace(/\.jar(\.disabled)?$/, ''),
      version: entry ? entry.version : null,
      source: entry ? entry.source : 'manual',
      projectId: entry ? entry.projectId : null,
      versionId: entry ? entry.versionId : null,
      enabled,
      size: st.size,
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return out;
}

function resolveModFile(instancePath, file) {
  const name = safeFileName(file);
  return { name, full: path.join(modsDir(instancePath), name) };
}

/** Activa/desactiva renombrando .jar ↔ .jar.disabled y actualizando el registro. */
async function toggleMod(instancePath, file) {
  const { name, full } = resolveModFile(instancePath, file);
  if (!fs.existsSync(full)) throw new LibraryError(`No existe el mod ${name} en esta instancia.`, 'NO_EXISTE');
  let nuevo;
  if (name.endsWith('.jar.disabled')) nuevo = name.slice(0, -'.disabled'.length);
  else if (name.endsWith('.jar')) nuevo = `${name}.disabled`;
  else throw new LibraryError(`«${name}» no es un mod .jar y no se puede activar/desactivar así.`, 'NO_ES_MOD');
  await fsp.rename(full, path.join(modsDir(instancePath), nuevo));
  const reg = await readRegistry(instancePath);
  const entry = reg.entries.find((e) => e.file === name);
  if (entry) {
    entry.file = nuevo;
    entry.relPath = `mods/${nuevo}`;
    await writeRegistry(instancePath, reg);
  }
  return { file: nuevo, enabled: nuevo.endsWith('.jar') };
}

async function removeMod(instancePath, file) {
  const { name, full } = resolveModFile(instancePath, file);
  if (!fs.existsSync(full)) throw new LibraryError(`No existe el mod ${name} en esta instancia.`, 'NO_EXISTE');
  await fsp.rm(full);
  const reg = await readRegistry(instancePath);
  const antes = reg.entries.length;
  reg.entries = reg.entries.filter((e) => e.file !== name && e.file !== name.replace(/\.disabled$/, ''));
  if (reg.entries.length !== antes) await writeRegistry(instancePath, reg);
  return { removed: name };
}

/** Última versión compatible de una entrada del registro, o null si no hay. */
async function latestFor(ctx, entry, instance) {
  const compat = {
    mcVersion: instance && instance.mcVersion,
    loader: instance && instance.loader,
  };
  if (entry.source === 'modrinth') {
    const versions = await modrinth.getVersions(entry.projectId, compat);
    return versions[0] || null;
  }
  if (entry.source === 'curseforge') {
    const versions = await curseforge.getVersions(ctx, entry.projectId, compat);
    return versions[0] || null;
  }
  return null;
}

/** Comprueba actualizaciones de los mods con origen conocido (Modrinth/CurseForge). */
async function checkUpdates(ctx, instancePath, instance) {
  const reg = await readRegistry(instancePath);
  const updates = [];
  const warnings = [];
  for (const entry of reg.entries.filter((e) => (e.type || 'mod') === 'mod')) {
    try {
      const latest = await latestFor(ctx, entry, instance);
      if (latest && String(latest.id) !== String(entry.versionId)) {
        updates.push({
          file: entry.file, name: entry.name, source: entry.source,
          currentVersion: entry.version, latestVersion: latest.versionNumber, latestVersionId: latest.id,
        });
      }
    } catch (e) {
      warnings.push(`${entry.name}: ${e.message}`);
    }
  }
  return { updates, warnings };
}

/** Actualiza un mod: instala la última compatible y borra el archivo viejo si cambia. */
async function updateMod(ctx, instancePath, instance, file) {
  const { name } = resolveModFile(instancePath, file);
  const reg = await readRegistry(instancePath);
  const entry = reg.entries.find((e) => e.file === name || e.file === name.replace(/\.disabled$/, ''));
  if (!entry) {
    throw new LibraryError(
      `«${name}» se instaló a mano y MoonClient no sabe de dónde salió, así que no puede actualizarlo solo.`,
      'SIN_ORIGEN');
  }
  const latest = await latestFor(ctx, entry, instance);
  if (!latest) throw new LibraryError(`No hay versión compatible más nueva de «${entry.name}».`, 'SIN_VERSION');
  if (String(latest.id) === String(entry.versionId)) {
    return { updated: false, name: entry.name, version: entry.version, message: 'Ya está en la última versión compatible.' };
  }
  const estabaDesactivado = entry.file.endsWith('.disabled');
  const instalador = entry.source === 'modrinth' ? modrinth.install : curseforge.install;
  const resultado = await instalador(ctx, {
    projectId: entry.projectId, versionId: latest.id, instance, instancePath, type: entry.type || 'mod',
  });
  const nuevo = resultado.installed.find((i) => String(i.projectId) === String(entry.projectId));
  // Borrar el archivo viejo si el nuevo tiene otro nombre.
  if (nuevo && nuevo.file !== entry.file.replace(/\.disabled$/, '')) {
    await fsp.rm(path.join(modsDir(instancePath), entry.file), { force: true });
  }
  if (estabaDesactivado && nuevo) await toggleMod(instancePath, nuevo.file);
  return { updated: true, name: entry.name, version: latest.versionNumber, file: nuevo ? nuevo.file : entry.file };
}

module.exports = { listMods, toggleMod, removeMod, checkUpdates, updateMod };
