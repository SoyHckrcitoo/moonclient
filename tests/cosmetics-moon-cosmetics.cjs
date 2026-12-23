'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { registerCosmetics } = require('../src/main/services/cosmetics/index.cjs');
const {
  CURATED, RARITIES, CATEGORY_KEYS, PER_TYPE, itemAt, catalogPage, catalogCounts, catalogItem,
} = require('../src/main/services/cosmetics/catalog.cjs');
const { parsePngHeader, encodePng } = require('../src/main/services/cosmetics/png.cjs');
const { registerSkins, parseSkinHashes } = require('../src/main/services/skins.cjs');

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
  return { call, dataDir, instanceDirPath, handlers };
}

test('catálogo virtual: 2.500 exactos por tipo, 14 tipos, IDs únicos, determinista', () => {
  const counts = catalogCounts();
  assert.equal(counts.perType, 2500);
  assert.equal(counts.types, 14);
  assert.equal(counts.totalCatalog, 35000);
  for (const cat of CATEGORY_KEYS) assert.equal(counts.counts[cat], 2500, cat);
  for (const cat of ['muerte', 'kill', 'meme']) assert.ok(CATEGORY_KEYS.includes(cat), cat);

  const ids = new Set();
  for (const cat of CATEGORY_KEYS) {
    for (let i = 0; i < PER_TYPE; i++) {
      const item = itemAt(cat, i, { light: true });
      assert.equal(item.category, cat);
      assert.equal(item.free, true);
      assert.ok(RARITIES[item.rarity], item.rarity);
      assert.ok(item.definition && item.definition.kind, item.id);
      ids.add(item.id);
    }
  }
  assert.equal(ids.size, 35000, 'IDs únicos en todo el catálogo');
  assert.deepEqual(itemAt('meme', 1234, { light: true }), itemAt('meme', 1234, { light: true }));
  assert.equal(catalogItem('muerte-2500').category, 'muerte');
  assert.equal(catalogItem('kill-0001').definition.kind, 'kill_effect');
  assert.equal(catalogItem('meme-9999'), null);
  assert.equal(catalogItem('capa-luna').name, 'Capa Luna Creciente');

  const badges = CURATED.filter((i) => i.category === 'badge').map((i) => i.name);
  for (const name of ['Founder', 'Developer', 'Beta Tester', 'Early Supporter', 'Legend', 'Champion', 'Moon Explorer', 'Community Member', 'Event Winner', 'Special Contributor']) {
    assert.ok(badges.includes(name), `falta badge ${name}`);
  }
});

test('paginación y búsqueda sin materializar todo el catálogo', async () => {
  const page = catalogPage({ category: 'meme', offset: 0, limit: 48 });
  assert.equal(page.total, 2500);
  assert.equal(page.items.length, 48);
  assert.ok(page.items.every((i) => i.category === 'meme' && i.icon.startsWith('data:image/svg+xml')));
  const last = catalogPage({ category: 'kill', offset: 2490, limit: 48 });
  assert.equal(last.items.length, 10);
  const all = catalogPage({ offset: 2499, limit: 3 });
  assert.equal(all.total, 35000);
  assert.deepEqual(all.items.map((i) => i.id), ['aura-2500', 'capa-luna', 'capa-galaxia']);
  const search = catalogPage({ query: 'lag mental', limit: 5 });
  assert.ok(search.total > 0 && search.items.length > 0);
  const rare = catalogPage({ category: 'muerte', rarity: 'Mythic', limit: 5 });
  assert.ok(rare.items.every((i) => i.rarity === 'Mythic'));

  const { call } = setup();
  const viaIpc = await call('cosmetics:catalog', { category: 'muerte', limit: 10 });
  assert.equal(viaIpc.total, 2500);
  assert.equal(viaIpc.items.length, 10);
});

test('equipar uno de cada tipo nuevo genera textura bajo demanda y config', async () => {
  const { call, instanceDirPath } = setup();
  for (const [cat, slot, kind] of [
    ['muerte', 'death_animation', 'death_animation'],
    ['kill', 'kill_effect', 'kill_effect'],
    ['meme', 'meme', 'meme'],
  ]) {
    let item = null;
    for (let i = 0; i < PER_TYPE && !item; i++) {
      const candidate = itemAt(cat, i, { light: true });
      if (candidate.unlock.type === 'free' && i > 100) item = candidate;
    }
    const equipped = await call('cosmetics:equip', { itemId: item.id });
    assert.equal(equipped.equipped[slot], item.id);
    assert.equal(equipped.item.definition.kind, kind);
    const png = Buffer.from(equipped.item.texture.dataUri.split(',')[1], 'base64');
    const header = parsePngHeader(png);
    assert.ok(header.width === 32 || header.width === 64);
    const config = JSON.parse(fs.readFileSync(
      path.join(instanceDirPath, 'config', 'moonclient-cosmetics.json'), 'utf8'));
    assert.equal(config.equipped[slot].itemId, item.id);
    assert.ok(fs.existsSync(path.join(instanceDirPath, 'config', 'cosmetics', `${item.id}.png`)));
  }
});

test('equipar, favorito y preset persisten; badge especial bloqueado sin pago', async () => {
  const { call, dataDir, instanceDirPath } = setup();
  const equipped = await call('cosmetics:equip', { itemId: 'capa-galaxia' });
  assert.equal(equipped.equipped.cape, 'capa-galaxia');
  await call('cosmetics:equip', { itemId: 'aura-energia-azul' });
  const fav = await call('cosmetics:favorite', { itemId: 'capa-galaxia' });
  assert.equal(fav.favorite, true);
  const favs = await call('cosmetics:catalog', { favoritesOnly: true });
  assert.deepEqual(favs.items.map((i) => i.id), ['capa-galaxia']);
  const { preset } = await call('cosmetics:presetSave', { name: 'Mi conjunto' });
  await call('cosmetics:unequip', { slot: 'cape' });
  const applied = await call('cosmetics:presetApply', { id: preset.id });
  assert.equal(applied.equipped.cape, 'capa-galaxia');
  assert.deepEqual(applied.skipped, []);

  const inv = JSON.parse(fs.readFileSync(path.join(dataDir, 'cosmetics-inventory.json'), 'utf8'));
  assert.equal(inv.equipped.aura, 'aura-energia-azul');
  assert.ok(inv.favorites.includes('capa-galaxia'));
  const config = JSON.parse(fs.readFileSync(
    path.join(instanceDirPath, 'config', 'moonclient-cosmetics.json'), 'utf8'));
  assert.match(config.visibility, /Solo lo ven/);
  await assert.rejects(() => call('cosmetics:equip', { itemId: 'badge-founder' }), /aún no está desbloqueado/);
});

test('sin creación por IA: no existen canales de generación', () => {
  const { handlers } = setup();
  for (const ch of handlers.keys()) assert.ok(!/ai/i.test(ch), `canal inesperado ${ch}`);
});

test('export/import .mooncosmetic roundtrip, moderación y anti-falsificación', async () => {
  const { call, dataDir } = setup();
  const item = itemAt('alas', 500, { light: true });
  const file = path.join(dataDir, 'alas.mooncosmetic');
  await call('cosmetics:export', { itemId: item.id, filePath: file });

  const other = setup();
  const imported = await other.call('cosmetics:import', { filePath: file });
  assert.equal(imported.item.name, item.name);
  assert.equal(imported.item.free, true);
  const eq = await other.call('cosmetics:equip', { itemId: imported.item.id });
  assert.equal(eq.equipped.wings, imported.item.id);

  const edited = await other.call('cosmetics:editOptions', {
    itemId: imported.item.id, options: { colors: ['#ff5d8f', '#ffffff'] },
  });
  assert.equal(edited.item.version, 2);
  assert.notEqual(edited.item.texture.sha256, imported.item.texture.sha256);

  const corrupt = path.join(dataDir, 'corrupto.mooncosmetic');
  fs.writeFileSync(corrupt, JSON.stringify({
    format: 'mooncosmetic', version: 1,
    item: { name: '../../etc/passwd', type: 'cape' },
    textureBase64: Buffer.from('no es png').toString('base64'),
  }));
  await assert.rejects(() => other.call('cosmetics:import', { filePath: corrupt }), /PNG|válid/);

  const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
  const badName = path.join(dataDir, 'malo.mooncosmetic');
  fs.writeFileSync(badName, JSON.stringify({
    ...payload, item: { ...payload.item, name: 'Alas de Pikachu de Pokemon' },
  }));
  await assert.rejects(() => other.call('cosmetics:import', { filePath: badName }), /derechos de terceros/);

  const fakeBadge = path.join(dataDir, 'badge.mooncosmetic');
  payload.item = { ...payload.item, id: 'badge-founder', name: 'Founder', category: 'badge', type: 'badge', rarity: 'Exclusive' };
  fs.writeFileSync(fakeBadge, JSON.stringify(payload));
  const badgeImport = await other.call('cosmetics:import', { filePath: fakeBadge }).catch((e) => e);
  if (!(badgeImport instanceof Error)) {
    assert.notEqual(badgeImport.item.id, 'badge-founder');
    assert.notEqual(badgeImport.item.rarity, 'Exclusive');
  }
});

test('skins NameMC: parseo, búsqueda por término/usuario y aplicación directa', async () => {
  assert.deepEqual(
    parseSkinHashes('<a href="/skin/abc123def456">x</a><a href="/skin/abc123def456">y</a>'),
    ['abc123def456']);

  const skinPng = encodePng(64, 64, new Uint8Array(64 * 64 * 4).fill(200));
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    if (String(url).includes('/minecraft-skins/tag/dragon')) {
      return { ok: true, status: 200, text: async () => '<a href="/skin/aaaabbbbccccdddd">Dragon</a>' };
    }
    if (String(url).includes('/profile/SoyHckrcitoo')) {
      return { ok: true, status: 200, text: async () => '<a href="/skin/1111222233334444">actual</a>' };
    }
    if (String(url).includes('namemc.com/texture/')) {
      return { ok: true, status: 200, arrayBuffer: async () => skinPng.buffer.slice(skinPng.byteOffset, skinPng.byteOffset + skinPng.length) };
    }
    if (String(url).includes('api.minecraftservices.com/minecraft/profile/skins')) {
      return { ok: true, status: 200, text: async () => '{}' };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonskins-'));
  const handlers = new Map();
  registerSkins({
    handle: (ch, fn) => handlers.set(ch, fn),
    auth: { accountForLaunch: async () => ({ name: 'SoyHckrcitoo', accessToken: 'token-de-prueba' }) },
    dataDir, fetchImpl,
  });
  const term = await handlers.get('skins:search')({ query: 'dragon', mode: 'term' });
  assert.equal(term.source, 'namemc');
  assert.equal(term.results[0].textureUrl, 'https://namemc.com/texture/aaaabbbbccccdddd.png');
  assert.match(term.results[0].textureDataUrl, /^data:image\/png;base64,/);

  const byUser = await handlers.get('skins:search')({ query: 'SoyHckrcitoo', mode: 'username' });
  assert.equal(byUser.results[0].username, 'SoyHckrcitoo');

  const saved = await handlers.get('skins:save')({ textureUrl: term.results[0].textureUrl, name: 'Dragon' });
  assert.ok(fs.existsSync(saved.filePath));

  const applied = await handlers.get('skins:apply')({ textureUrl: term.results[0].textureUrl });
  assert.equal(applied.applied, true);
  assert.equal(applied.account, 'SoyHckrcitoo');
  const post = calls.find((c) => c.url.includes('/minecraft/profile/skins'));
  assert.equal(post.opts.method, 'POST');
  assert.match(post.opts.headers.authorization, /^Bearer /);

  const handlers2 = new Map();
  registerSkins({
    handle: (ch, fn) => handlers2.set(ch, fn),
    auth: { accountForLaunch: async () => { const e = new Error('No hay ninguna cuenta Microsoft activa.'); e.code = 'NO_ACCOUNT'; throw e; } },
    dataDir, fetchImpl,
  });
  await assert.rejects(
    () => handlers2.get('skins:apply')({ textureUrl: term.results[0].textureUrl }),
    /Sin cuenta activa/);
  await assert.rejects(
    () => handlers.get('skins:save')({ textureUrl: 'https://ejemplo.com/skin.png' }),
    /Solo se descargan/);
});
