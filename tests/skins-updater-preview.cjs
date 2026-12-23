'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { searchByUsername, searchByTerm } = require('../src/main/services/skins.cjs');
const { Updater, pickSetupAsset, isNewer } = require('../src/main/services/updater.cjs');
const { encodePng } = require('../src/main/services/cosmetics/png.cjs');

const skinPng = encodePng(64, 64, new Uint8Array(64 * 64 * 4).fill(180));
function texturesValue(url, model) {
  return Buffer.from(JSON.stringify({
    textures: { SKIN: { url, metadata: model ? { model } : undefined } },
  })).toString('base64');
}
function officialFetch({ namemcStatus = 403 } = {}) {
  return async (url) => {
    const u = String(url);
    if (u.includes('api.minecraftservices.com/minecraft/profile/lookup/name/')) {
      const name = decodeURIComponent(u.split('/').pop());
      return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'abc123', name }) };
    }
    if (u.includes('sessionserver.mojang.com')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({
        properties: [{ name: 'textures', value: texturesValue('http://textures.minecraft.net/texture/deadbeefcafe') }],
      }) };
    }
    if (u.includes('textures.minecraft.net') || u.includes('namemc.com/texture/')) {
      return { ok: true, status: 200, arrayBuffer: async () => skinPng.buffer.slice(skinPng.byteOffset, skinPng.byteOffset + skinPng.length) };
    }
    if (u.includes('namemc.com')) {
      return { ok: false, status: namemcStatus, text: async () => 'cloudflare' };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
}

test('skins: vía oficial Mojang manda y el 403 de NameMC no rompe nada', async () => {
  const r = await searchByUsername('SoyHckrcitoo', officialFetch());
  assert.equal(r.source, 'mojang');
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].textureUrl, 'https://textures.minecraft.net/texture/deadbeefcafe');
  assert.match(r.results[0].textureDataUrl, /^data:image\/png;base64,/);
  assert.match(r.note, /API oficial de Mojang/);
  assert.match(r.attributionUrl, /namemc\.com\/profile\/SoyHckrcitoo/);
});

test('skins: término sin NameMC ofrece populares por la vía oficial', async () => {
  const r = await searchByTerm('dragon', officialFetch());
  assert.equal(r.source, 'mojang');
  assert.ok(r.results.length >= 5);
  assert.ok(r.results.every((x) => x.textureDataUrl));
  assert.match(r.note, /nombre de jugador/);
});

test('updater: comparación de versiones y selección del Setup', () => {
  assert.equal(isNewer('0.2.0', '0.1.0'), true);
  assert.equal(isNewer('v0.1.1', '0.1.0'), true);
  assert.equal(isNewer('0.1.0', '0.1.0'), false);
  assert.equal(isNewer('0.1.0', '0.2.0'), false);
  const asset = pickSetupAsset([
    { name: 'MoonClient-0.2.0-portable.exe', browser_download_url: 'https://x/portable' },
    { name: 'MoonClient-Bedrock-0.3.0.apk', browser_download_url: 'https://x/apk' },
    { name: 'MoonClient-codigo.zip', browser_download_url: 'https://x/zip' },
    { name: 'MoonClient-Setup-0.2.0.exe', browser_download_url: 'https://x/setup', size: 5 },
  ]);
  assert.equal(asset.name, 'MoonClient-Setup-0.2.0.exe');
  assert.equal(pickSetupAsset([{ name: 'MoonClient-0.2.0-portable.exe', browser_download_url: 'https://x/p' }]), null);
});

test('updater: check con notas y descarga+lanzamiento con progreso', async () => {
  const events = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonupd-'));
  let launched = null;
  const updater = new Updater('0.1.0', (ev, payload) => events.push([ev, payload]), {
    downloadDir: dir,
    fetchImpl: async () => ({
      tag_name: 'v0.2.0', html_url: 'https://github.com/SoyHckrcitoo/moonclient/releases/tag/v0.2.0',
      body: 'Novedades: preview y skins.',
      assets: [{ name: 'MoonClient-Setup-0.2.0.exe', browser_download_url: 'https://x/setup', size: 5 }],
    }),
    downloadFn: async (url, dest, opts) => {
      opts.onProgress(3, 5); opts.onProgress(5, 5);
      fs.writeFileSync(dest, '12345');
      return { path: dest };
    },
    launchInstaller: async (file) => { launched = file; },
  });
  const status = await updater.check({ manual: true });
  assert.equal(status.state, 'actualizacion-disponible');
  assert.equal(status.latestVersion, '0.2.0');
  assert.match(status.notes, /preview/);
  const r = await updater.downloadAndLaunch();
  assert.equal(r.launched, true);
  assert.equal(path.basename(launched), 'MoonClient-Setup-0.2.0.exe');
  assert.ok(events.some(([ev, p]) => ev === 'update:progress' && p.percent === 100));
  assert.equal(updater.getStatus().state, 'instalando');
});

test('updater: error de red en check no lanza (silencioso al arrancar)', async () => {
  const updater = new Updater('0.1.0', () => {}, {
    fetchImpl: async () => { throw new Error('sin red'); },
  });
  const status = await updater.check();
  assert.equal(status.state, 'error');
  assert.match(status.detail, /sin red/);
});

test('preview de cosméticos: los 14 tipos tienen dibujo propio en el visor', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'cosmetics.js'), 'utf8');
  for (const type of ['aura', 'capa', 'alas', 'sombrero', 'mascara', 'mochila', 'accesorio',
    'mascota', 'efecto', 'emote', 'badge', 'muerte', 'kill', 'meme']) {
    assert.match(src, new RegExp(`type === '${type}'`), `falta preview de ${type}`);
  }
  assert.match(src, /drawCosThumb/);
  assert.match(src, /mouseenter/);
  assert.match(src, /prefers-reduced-motion/);
});
