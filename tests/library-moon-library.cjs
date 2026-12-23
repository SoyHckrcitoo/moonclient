'use strict';
/** Tests Moon Library: humo REAL contra Modrinth + fixtures locales. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { registerLibrary, _internals } = require('../src/main/services/library/index.cjs');
const { zip, util, modrinth, curseforge, modpacks } = _internals;

function sha1(buf) { return crypto.createHash('sha1').update(buf).digest('hex'); }
function sha512(buf) { return crypto.createHash('sha512').update(buf).digest('hex'); }

/** Contexto falso: downloadFile escribe contenido conocido por URL. */
function fakeCtx(dataDir, contenidoPorUrl = {}, settings = {}) {
  return {
    dataDir,
    getSettings: () => settings,
    getInstance: () => null,
    instanceDir: (id) => path.join(dataDir, 'instances', id),
    emit: () => {},
    downloadFile: async (url, dest) => {
      const contenido = contenidoPorUrl[url];
      if (!contenido) throw new Error(`URL no preparada en el test: ${url}`);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.writeFile(dest, contenido);
    },
  };
}

test('zip: ida y vuelta con deflate y store', () => {
  const buf = zip.writeZip([
    { name: 'a/b.txt', data: 'hola luna '.repeat(50) },
    { name: 'c.json', data: '{"x":1}' },
  ]);
  const entries = zip.readZip(buf);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].data().toString(), 'hola luna '.repeat(50));
  assert.equal(JSON.parse(entries[1].data().toString()).x, 1);
});

test('rutas: safeJoin rechaza ../, absolutas y unidades', () => {
  const base = path.resolve('/tmp/moon-instancia');
  assert.equal(util.safeJoin(base, 'mods/sodium.jar'), path.join(base, 'mods', 'sodium.jar'));
  for (const mala of ['../fuera.jar', 'mods/../../fuera.jar', '/etc/passwd', 'C:\\Windows\\x', '..\\fuera']) {
    assert.throws(() => util.safeJoin(base, mala), /no permitida|sale de/, mala);
  }
  assert.throws(() => util.assertHttps('http://ejemplo.com/x.jar'), /https/);
});

test('Modrinth REAL: buscar sodium y listar versiones 1.21.4 fabric', async () => {
  const { hits, total } = await modrinth.search({ query: 'sodium', type: 'mod', mcVersion: '1.21.4', loader: 'fabric' });
  assert.ok(total > 0 && hits.length > 0, 'sin resultados de Modrinth');
  const sodium = hits.find((h) => h.slug === 'sodium');
  assert.ok(sodium, `sodium no aparece: ${hits.map((h) => h.slug).join(',')}`);
  assert.equal(sodium.source, 'modrinth');
  const versions = await modrinth.getVersions(sodium.id, { mcVersion: '1.21.4', loader: 'fabric' });
  assert.ok(versions.length > 0, 'sodium sin versiones 1.21.4 fabric');
  assert.ok(versions[0].file && versions[0].file.url.startsWith('https://'));
  assert.ok(versions[0].file.sha512, 'falta sha512 para verificar');
});

test('CurseForge sin clave: error claro, no simula', async () => {
  const ctx = fakeCtx(os.tmpdir(), {}, {});
  await assert.rejects(
    () => curseforge.search(ctx, { query: 'sodium' }),
    /clave API gratuita.*Ajustes/s);
});

test('mrpack: importar fixture crea instancia, descarga con hash y overrides seguros', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'moon-lib-'));
  const jar = Buffer.from('jar-de-prueba-no-es-un-mod-real');
  const index = {
    formatVersion: 1, game: 'minecraft', versionId: '1.0.0', name: 'Pack Luna',
    files: [{
      path: 'mods/prueba.jar',
      hashes: { sha1: sha1(jar), sha512: sha512(jar) },
      env: { client: 'required', server: 'unsupported' },
      downloads: ['https://cdn.modrinth.com/prueba.jar'],
      fileSize: jar.length,
    }, {
      path: 'mods/solo-servidor.jar',
      hashes: { sha1: sha1(jar) },
      env: { client: 'unsupported', server: 'required' },
      downloads: ['https://cdn.modrinth.com/servidor.jar'],
    }],
    dependencies: { minecraft: '1.21.4', 'fabric-loader': '0.16.9' },
  };
  const packPath = path.join(dataDir, 'pack.mrpack');
  await fsp.writeFile(packPath, zip.writeZip([
    { name: 'modrinth.index.json', data: JSON.stringify(index) },
    { name: 'overrides/config/prueba.txt', data: 'config ok' },
    { name: 'overrides/../fuera.txt', data: 'no debe salir' },
  ]));
  const ctx = fakeCtx(dataDir, { 'https://cdn.modrinth.com/prueba.jar': jar });
  const resultado = await modpacks.importModpack(ctx, packPath);
  assert.equal(resultado.instance.mcVersion, '1.21.4');
  assert.equal(resultado.instance.loader, 'fabric');
  assert.equal(resultado.instance.loaderVersion, '0.16.9');
  assert.equal(resultado.installedFiles, 1); // el de solo-servidor se salta
  const dir = path.join(dataDir, 'instances', resultado.instance.id);
  assert.ok(fs.existsSync(path.join(dir, 'mods', 'prueba.jar')));
  assert.ok(!fs.existsSync(path.join(dir, 'mods', 'solo-servidor.jar')));
  assert.equal(await fsp.readFile(path.join(dir, 'config', 'prueba.txt'), 'utf8'), 'config ok');
  assert.ok(!fs.existsSync(path.join(dataDir, 'instances', 'fuera.txt')), 'el override ../ se escapó');
  assert.ok(resultado.warnings.some((w) => w.includes('fuera.txt')));
  const instanceJson = JSON.parse(await fsp.readFile(path.join(dir, 'instance.json'), 'utf8'));
  assert.equal(instanceJson.kind, 'Modded');
  await fsp.rm(dataDir, { recursive: true, force: true });
});

test('mrpack con hash incorrecto: se rechaza y se borra', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'moon-lib-'));
  const index = {
    formatVersion: 1, game: 'minecraft', versionId: '1', name: 'Pack Malo',
    files: [{
      path: 'mods/malo.jar', hashes: { sha1: '0'.repeat(40) },
      env: { client: 'required' }, downloads: ['https://cdn.modrinth.com/malo.jar'],
    }],
    dependencies: { minecraft: '1.21.4' },
  };
  const packPath = path.join(dataDir, 'malo.mrpack');
  await fsp.writeFile(packPath, zip.writeZip([{ name: 'modrinth.index.json', data: JSON.stringify(index) }]));
  const ctx = fakeCtx(dataDir, { 'https://cdn.modrinth.com/malo.jar': Buffer.from('contenido') });
  await assert.rejects(() => modpacks.importModpack(ctx, packPath), /huella SHA1/);
  await fsp.rm(dataDir, { recursive: true, force: true });
});

test('CurseForge zip: parsea manifest y sin clave falla limpio sin crear instancia', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'moon-lib-'));
  const manifest = {
    minecraft: { version: '1.20.1', modLoaders: [{ id: 'forge-47.2.0', primary: true }] },
    manifestType: 'minecraftModpack', manifestVersion: 1,
    name: 'Pack CF', version: '2.0',
    files: [{ projectID: 238222, fileID: 4500000, required: true }],
    overrides: 'overrides',
  };
  const entries = zip.readZip(zip.writeZip([{ name: 'manifest.json', data: JSON.stringify(manifest) }]));
  const parsed = modpacks.parseCurseForgeManifest(entries);
  assert.equal(parsed.mcVersion, '1.20.1');
  assert.equal(parsed.loader, 'forge');
  assert.equal(parsed.loaderVersion, '47.2.0');

  const packPath = path.join(dataDir, 'pack-cf.zip');
  await fsp.writeFile(packPath, zip.writeZip([
    { name: 'manifest.json', data: JSON.stringify(manifest) },
    { name: 'overrides/config/x.txt', data: 'x' },
  ]));
  const ctx = fakeCtx(dataDir, {}, {}); // sin clave
  await assert.rejects(() => modpacks.importModpack(ctx, packPath), /clave API/);
  assert.ok(!fs.existsSync(path.join(dataDir, 'instances')), 'no debe quedar instancia a medias');
  await fsp.rm(dataDir, { recursive: true, force: true });
});

test('exportar .mrpack: hashes reales y aviso de lo no redistribuible', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'moon-lib-'));
  const instancePath = path.join(dataDir, 'instances', 'mi-pack');
  await fsp.mkdir(path.join(instancePath, 'mods'), { recursive: true });
  await fsp.mkdir(path.join(instancePath, 'config'), { recursive: true });
  const jar = Buffer.from('contenido-del-jar');
  await fsp.writeFile(path.join(instancePath, 'mods', 'sodium.jar'), jar);
  await fsp.writeFile(path.join(instancePath, 'config', 'sodium.json'), '{}');
  await util.writeRegistry(instancePath, {
    version: 1,
    entries: [
      {
        source: 'modrinth', projectId: 'AANobbMI', versionId: 'v1', name: 'Sodium',
        version: '0.6', type: 'mod', file: 'sodium.jar', relPath: 'mods/sodium.jar',
        downloadUrl: 'https://cdn.modrinth.com/sodium.jar', hashes: {},
      },
      {
        source: 'manual', projectId: 'x', name: 'Manual', type: 'mod',
        file: 'manual.jar', relPath: 'mods/manual.jar',
      },
    ],
  });
  const dest = path.join(dataDir, 'exportado.mrpack');
  const ctx = fakeCtx(dataDir);
  const resultado = await modpacks.exportMrpack(ctx, {
    instance: { id: 'mi-pack', name: 'Mi Pack', mcVersion: '1.21.4', loader: 'fabric', loaderVersion: '0.16.9' },
    instancePath, filePath: dest,
  });
  assert.equal(resultado.files, 1);
  assert.ok(resultado.warnings.some((w) => w.includes('Manual')));
  const entries = zip.readZip(await fsp.readFile(dest));
  const index = JSON.parse(entries.find((e) => e.name === 'modrinth.index.json').data().toString());
  assert.equal(index.dependencies.minecraft, '1.21.4');
  assert.equal(index.dependencies['fabric-loader'], '0.16.9');
  assert.equal(index.files[0].hashes.sha1, sha1(jar));
  assert.ok(entries.some((e) => e.name === 'overrides/config/sodium.json'));
  await fsp.rm(dataDir, { recursive: true, force: true });
});

test('IPC: registerLibrary registra los canales del contrato y mods:list/toggle/remove funcionan', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'moon-lib-'));
  const instancePath = path.join(dataDir, 'instances', 'pvp');
  await fsp.mkdir(path.join(instancePath, 'mods'), { recursive: true });
  await fsp.writeFile(path.join(instancePath, 'mods', 'sodium.jar'), 'jar');
  const handlers = new Map();
  registerLibrary({
    handle: (ch, fn) => handlers.set(ch, fn),
    getSettings: () => ({}),
    getInstance: (id) => (id === 'pvp' ? { id, name: 'PvP', mcVersion: '1.21.4', loader: 'fabric' } : null),
    instanceDir: () => instancePath,
    downloadFile: async () => { throw new Error('no debería descargar en este test'); },
    emit: () => {},
    dataDir,
  });
  for (const ch of ['library:search', 'library:project', 'library:install',
    'mods:list', 'mods:toggle', 'mods:remove', 'mods:checkUpdates', 'mods:update',
    'modpacks:import', 'modpacks:export']) {
    assert.ok(handlers.has(ch), `falta canal ${ch}`);
  }
  let lista = await handlers.get('mods:list')({ instanceId: 'pvp' });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].enabled, true);
  assert.equal(lista[0].source, 'manual');
  const toggled = await handlers.get('mods:toggle')({ instanceId: 'pvp', file: 'sodium.jar' });
  assert.equal(toggled.enabled, false);
  assert.ok(fs.existsSync(path.join(instancePath, 'mods', 'sodium.jar.disabled')));
  await handlers.get('mods:remove')({ instanceId: 'pvp', file: 'sodium.jar.disabled' });
  lista = await handlers.get('mods:list')({ instanceId: 'pvp' });
  assert.equal(lista.length, 0);
  // Búsqueda en ambas fuentes sin clave CF: Modrinth responde + aviso CF.
  const busqueda = await handlers.get('library:search')({ query: 'sodium', source: 'both', type: 'mod' });
  assert.ok(busqueda.hits.some((h) => h.source === 'modrinth'));
  assert.ok(busqueda.warnings.some((w) => w.includes('CurseForge')));
  await fsp.rm(dataDir, { recursive: true, force: true });
});
