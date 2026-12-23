'use strict';
/** Humo real contra APIs públicas oficiales. Sin red: se saltan, no fingen. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../src/main/services/store.cjs');
const { Versions } = require('../src/main/services/versions.cjs');
const { News } = require('../src/main/services/news.cjs');

async function withStore(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonclient-net-'));
  try { return await fn(new Store(dir)); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test('manifiesto oficial Mojang + JSON 1.21.4', { timeout: 60000 }, async (t) => {
  await withStore(async (store) => {
    const versions = new Versions(store);
    let list;
    try { list = await versions.list('release'); } catch (e) { t.skip(`sin red: ${e.message}`); return; }
    assert.ok(list.length > 50);
    assert.ok(list.some((v) => v.id === '1.21.4'));
    const json = await versions.resolveVersion('1.21.4');
    assert.equal(json.mainClass, 'net.minecraft.client.main.Main');
    assert.ok(json.downloads.client.url.includes('piston'));
    assert.ok(json.libraries.length > 20);
    assert.equal(json.javaVersion.majorVersion, 21);
  });
});
test('meta Fabric/Quilt para 1.21.4', { timeout: 60000 }, async (t) => {
  await withStore(async (store) => {
    const versions = new Versions(store);
    const loaders = await versions.loaders('1.21.4');
    if (!loaders.fabric.length && !loaders.quilt.length) { t.skip('sin red o meta caído'); return; }
    assert.ok(loaders.fabric.length > 0, 'Fabric debería tener loaders para 1.21.4');
  });
});
test('noticias oficiales con caché', { timeout: 60000 }, async (t) => {
  await withStore(async (store) => {
    const news = new News(store);
    let items;
    try { items = await news.list(); } catch (e) { t.skip(`sin red: ${e.message}`); return; }
    assert.ok(items.length > 0);
    assert.ok(items[0].title && items[0].url.startsWith('https://'));
  });
});
