'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { registerCosmetics } = require('../src/main/services/cosmetics/index.cjs');
const { CATALOG, RARITIES } = require('../src/main/services/cosmetics/catalog.cjs');
const { parsePngHeader } = require('../src/main/services/cosmetics/png.cjs');

function setup(settings = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mooncosmetics-'));
  const instanceDirPath = path.join(dataDir, 'instances', 'principal');
  fs.mkdirSync(instanceDirPath, { recursive: true });
  const handlers = new Map();
  registerCosmetics({
    handle: (channel, fn) => handlers.set(channel, fn),
    getSettings: () => settings,
    getInstance: () => ({ id: 'principal', name: 'Principal' }),
    instanceDir: () => instanceDirPath,
    dataDir,
    emit: () => {},
  });
  const call = (channel, payload) => handlers.get(channel)(payload);
  return { call, dataDir, instanceDirPath };
}

test('catálogo amplio, todo gratis, rarezas con color y definiciones utilizables', async () => {
  assert.ok(CATALOG.length >= 40, `catálogo con ${CATALOG.length} items`);
  const categories = new Set(CATALOG.map((i) => i.category));
  for (const c of ['aura', 'capa', 'alas', 'sombrero', 'mascara', 'mochila', 'accesorio', 'mascota', 'efecto', 'emote', 'badge']) {
    assert.ok(categories.has(c), `falta categoría ${c}`);
  }
  for (const item of CATALOG) {
    assert.equal(item.free, true, `${item.id} debe ser gratis`);
    assert.ok(RARITIES[item.rarity], `${item.id} rareza válida`);
    assert.equal(item.rarityColor, RARITIES[item.rarity]);
    assert.ok(item.definition && item.definition.kind, `${item.id} con definición`);
    assert.ok(item.icon.startsWith('data:image/svg+xml;base64,'), `${item.id} con icono`);
    assert.ok(!/pago|compr|suscrip|moneda/i.test(item.unlock.label) || /nunca/i.test(item.unlock.label));
  }
  const badges = CATALOG.filter((i) => i.category === 'badge').map((i) => i.name);
  for (const name of ['Founder', 'Developer', 'Beta Tester', 'Early Supporter', 'Legend', 'Champion', 'Moon Explorer', 'Community Member', 'Event Winner', 'Special Contributor']) {
    assert.ok(badges.includes(name), `falta badge ${name}`);
  }
  const { call } = setup();
  const { items, total } = await call('cosmetics:catalog', { category: 'aura' });
  assert.ok(total >= 9 && items.every((i) => i.category === 'aura'));
});

test('equipar, favorito y preset persisten y escriben config en la instancia', async () => {
  const { call, dataDir, instanceDirPath } = setup();
  const equipped = await call('cosmetics:equip', { itemId: 'capa-galaxia' });
  assert.equal(equipped.equipped.cape, 'capa-galaxia');
  await call('cosmetics:equip', { itemId: 'aura-energia-azul' });
  const fav = await call('cosmetics:favorite', { itemId: 'capa-galaxia' });
  assert.equal(fav.favorite, true);
  const { preset } = await call('cosmetics:presetSave', { name: 'Mi conjunto' });
  await call('cosmetics:unequip', { slot: 'cape' });
  const applied = await call('cosmetics:presetApply', { id: preset.id });
  assert.equal(applied.equipped.cape, 'capa-galaxia');
  assert.deepEqual(applied.skipped, []);

  const inv = JSON.parse(fs.readFileSync(path.join(dataDir, 'cosmetics-inventory.json'), 'utf8'));
  assert.equal(inv.equipped.aura, 'aura-energia-azul');
  assert.ok(inv.favorites.includes('capa-galaxia'));
  assert.equal(inv.presets.length, 1);

  const config = JSON.parse(fs.readFileSync(path.join(instanceDirPath, 'config', 'moonclient-cosmetics.json'), 'utf8'));
  assert.equal(config.equipped.cape.itemId, 'capa-galaxia');
  assert.match(config.visibility, /Solo lo ven/);

  // Badge especial bloqueado: error claro, nunca pago.
  await assert.rejects(() => call('cosmetics:equip', { itemId: 'badge-founder' }), /aún no está desbloqueado/);
});

test('Moon AI Studio genera capa galáctica y aura azul: PNG válido y determinista', async () => {
  const { call } = setup();
  const a = await call('cosmetics:aiGenerate', { prompt: 'Una capa galáctica con estrellas animadas', type: 'cape' });
  assert.equal(a.engine, 'local-procedural');
  assert.equal(a.item.category, 'capa');
  assert.equal(a.item.definition.animated, true);
  const pngA = Buffer.from(a.item.texture.dataUri.split(',')[1], 'base64');
  const header = parsePngHeader(pngA);
  assert.deepEqual([header.width, header.height], [64, 32]);

  const b = await call('cosmetics:aiGenerate', { prompt: 'Una capa galáctica con estrellas animadas', type: 'cape' });
  assert.equal(b.item.id, a.item.id);
  assert.equal(b.item.texture.sha256, a.item.texture.sha256);

  const aura = await call('cosmetics:aiGenerate', { prompt: 'Un aura de energía azul', type: 'aura' });
  assert.equal(aura.item.category, 'aura');
  assert.equal(aura.item.definition.kind, 'particles');
  assert.ok(aura.item.colors.includes('#2e7bff'));
  const auraPng = Buffer.from(aura.item.texture.dataUri.split(',')[1], 'base64');
  assert.deepEqual([parsePngHeader(auraPng).width, parsePngHeader(auraPng).height], [32, 32]);

  // Editar regenera con versión nueva y mismo id.
  const edited = await call('cosmetics:aiEdit', { itemId: a.item.id, options: { color: '#ff5d8f', intensity: 1.5 } });
  assert.equal(edited.item.id, a.item.id);
  assert.equal(edited.item.version, 2);
  assert.notEqual(edited.item.texture.sha256, a.item.texture.sha256);

  const gallery = await call('cosmetics:gallery', { query: 'galáctica' });
  assert.ok(gallery.items.some((i) => i.id === a.item.id));
  assert.match(gallery.note, /backend/);
});

test('IA externa opcional con clave convierte la imagen a textura; sin clave no se finge', async () => {
  const { encodePng } = require('../src/main/services/cosmetics/png.cjs');
  const pixels = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < 128 * 128; i++) pixels.set([i % 256, 80, 200, 255], i * 4);
  const fakePng = encodePng(128, 128, pixels);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mooncosmetics-ai-'));
  const handlers = new Map();
  registerCosmetics({
    handle: (channel, fn) => handlers.set(channel, fn),
    getSettings: () => ({ aiApiKey: 'clave-de-prueba' }),
    getInstance: () => null, instanceDir: () => null, dataDir, emit: () => {},
    fetchImpl: async () => ({
      ok: true, status: 200,
      json: async () => ({ data: [{ b64_json: fakePng.toString('base64') }] }),
    }),
  });
  const result = await handlers.get('cosmetics:aiGenerate')({ prompt: 'una capa galáctica', type: 'cape' });
  assert.equal(result.engine, 'external-ai');
  const png = Buffer.from(result.item.texture.dataUri.split(',')[1], 'base64');
  assert.deepEqual([parsePngHeader(png).width, parsePngHeader(png).height], [64, 32]);

  const sinClave = setup();
  await assert.rejects(
    () => sinClave.call('cosmetics:aiGenerate', { prompt: 'una capa galáctica', type: 'cape', options: { engine: 'external-ai' } }),
    /No hay clave de IA externa/,
  );
});

test('moderación bloquea prompts prohibidos y no se puede desactivar', async () => {
  const { call } = setup({ moderation: false, aiModeration: 'off' });
  await assert.rejects(
    () => call('cosmetics:aiGenerate', { prompt: 'una capa con una mujer desnuda', type: 'cape' }),
    /contenido sexual|desnudez/,
  );
  await assert.rejects(
    () => call('cosmetics:aiGenerate', { prompt: 'alas de Pikachu de Pokemon', type: 'wings' }),
    /derechos de terceros/,
  );
  await assert.rejects(
    () => call('cosmetics:aiGenerate', { prompt: 'un aura con una esvastica nazi', type: 'aura' }),
    /odio|extremismo/,
  );
});

test('export/import .mooncosmetic roundtrip e import corrupto rechazado', async () => {
  const { call, dataDir } = setup();
  const gen = await call('cosmetics:aiGenerate', { prompt: 'Unas alas de dragón moradas', type: 'wings' });
  const file = path.join(dataDir, 'alas.mooncosmetic');
  await call('cosmetics:export', { itemId: gen.item.id, filePath: file });

  const other = setup();
  const imported = await other.call('cosmetics:import', { filePath: file });
  assert.equal(imported.item.name, gen.item.name);
  assert.equal(imported.item.free, true);
  assert.equal(imported.item.texture.sha256, gen.item.texture.sha256);
  const eq = await other.call('cosmetics:equip', { itemId: imported.item.id });
  assert.equal(eq.equipped.wings, imported.item.id);

  const corrupt = path.join(dataDir, 'corrupto.mooncosmetic');
  fs.writeFileSync(corrupt, JSON.stringify({
    format: 'mooncosmetic', version: 1,
    item: { name: '../../etc/passwd', type: 'cape' },
    textureBase64: Buffer.from('no es png').toString('base64'),
  }));
  await assert.rejects(() => other.call('cosmetics:import', { filePath: corrupt }), /PNG|válid/);

  const fakeBadge = path.join(dataDir, 'badge.mooncosmetic');
  const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
  payload.item = { ...payload.item, id: 'badge-founder', name: 'Founder', category: 'badge', type: 'badge', rarity: 'Exclusive' };
  fs.writeFileSync(fakeBadge, JSON.stringify(payload));
  const badgeImport = await other.call('cosmetics:import', { filePath: fakeBadge }).catch((e) => e);
  // O se rechaza por dimensiones, o entra como custom sin id oficial ni Exclusive.
  if (!(badgeImport instanceof Error)) {
    assert.notEqual(badgeImport.item.id, 'badge-founder');
    assert.notEqual(badgeImport.item.rarity, 'Exclusive');
  }
});
