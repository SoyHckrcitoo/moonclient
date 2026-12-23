'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  Updater, pickSetupAsset, isNewer, expectedSha256, defaultLaunchInstaller, CHECK_INTERVAL_MS,
} = require('../src/main/services/updater.cjs');

const CONTENT = 'instalador-falso-12345';
const SHA = crypto.createHash('sha256').update(CONTENT).digest('hex');
function release(tag = 'v0.2.0', extra = {}) {
  return {
    tag_name: tag,
    html_url: 'https://github.com/SoyHckrcitoo/moonclient/releases/tag/' + tag,
    body: 'Novedades.',
    assets: [
      { name: 'MoonClient-0.2.0-portable.exe', browser_download_url: 'https://x/portable', size: 3 },
      {
        name: 'MoonClient-Setup-0.2.0.exe', browser_download_url: 'https://x/setup',
        size: Buffer.byteLength(CONTENT), digest: 'sha256:' + SHA, ...extra,
      },
      { name: 'MoonClient-Bedrock-0.5.0.apk', browser_download_url: 'https://x/apk', size: 3 },
    ],
  };
}
function makeUpdater(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonupd-auto-'));
  const events = [];
  const launched = [];
  const updater = new Updater(opts.current || '0.1.0', (ev, p) => events.push([ev, p]), {
    downloadDir: dir,
    fetchImpl: opts.fetchImpl || (async () => release(opts.tag, opts.assetExtra)),
    downloadFn: opts.downloadFn || (async (url, dest, o) => {
      o.onProgress(5, Buffer.byteLength(CONTENT));
      fs.writeFileSync(dest, opts.content || CONTENT);
      o.onProgress(Buffer.byteLength(CONTENT), Buffer.byteLength(CONTENT));
      return { path: dest };
    }),
    launchInstaller: async (file, o) => { launched.push([file, o]); },
    isAutoEnabled: () => opts.auto !== false,
    intervalMs: opts.intervalMs,
    setIntervalFn: opts.setIntervalFn,
    clearIntervalFn: opts.clearIntervalFn,
  });
  return { updater, dir, events, launched };
}
const tick = () => new Promise((r) => setImmediate(r));
async function waitState(updater, state) {
  for (let i = 0; i < 100 && updater.getStatus().state !== state; i++) {
    await new Promise((r) => setTimeout(r, 5));
  }
  return updater.getStatus();
}

test('auto: check descarga en segundo plano y queda «lista» verificada', async () => {
  const { updater, events } = makeUpdater();
  const status = await updater.check({ manual: false });
  assert.equal(status.state, 'actualizacion-disponible');
  assert.ok(status.lastCheckAt);
  await waitState(updater, 'lista');
  assert.equal(updater.getStatus().state, 'lista');
  assert.equal(updater.getStatus().downloadedVersion, '0.2.0');
  assert.equal(updater.hasPendingUpdate(), true);
  assert.ok(events.some(([ev, p]) => ev === 'update:progress' && p.percent === 100));
});

test('auto desactivado: check avisa pero no descarga', async () => {
  const { updater, dir } = makeUpdater({ auto: false });
  const status = await updater.check();
  assert.equal(status.state, 'actualizacion-disponible');
  await tick();
  assert.equal(updater.getStatus().state, 'actualizacion-disponible');
  assert.equal(fs.readdirSync(dir).length, 0);
});

test('nunca actualiza a versión igual o menor', async () => {
  for (const tag of ['v0.1.0', 'v0.0.9']) {
    const { updater, dir } = makeUpdater({ tag });
    const status = await updater.check();
    assert.equal(status.state, 'actualizado', tag);
    await tick();
    assert.equal(fs.readdirSync(dir).length, 0, tag);
  }
  assert.equal(isNewer('0.2.0', '0.2.0'), false);
});

test('hash que no cuadra: descarga descartada y estado de error', async () => {
  const { updater, dir } = makeUpdater({ content: 'contenido-manipulado!' });
  await updater.check();
  await waitState(updater, 'error');
  assert.equal(updater.getStatus().state, 'error');
  assert.match(updater.getStatus().detail, /tamaño|SHA-256/);
  assert.equal(fs.existsSync(path.join(dir, 'MoonClient-Setup-0.2.0.exe')), false);
  assert.equal(updater.hasPendingUpdate(), false);
});

test('sha256 desde notas de la release si la API no trae digest', () => {
  const rel = release();
  delete rel.assets[1].digest;
  rel.body = `MoonClient-Setup-0.2.0.exe sha256 ${SHA}`;
  assert.equal(expectedSha256(rel, pickSetupAsset(rel.assets)), SHA);
});

test('reiniciar y actualizar: instala con relaunch; al cerrar, sin relaunch', async () => {
  const { updater, launched } = makeUpdater();
  await updater.check();
  await waitState(updater, 'lista');
  const r = await updater.installAndRestart();
  assert.equal(r.version, '0.2.0');
  assert.equal(launched.length, 1);
  assert.deepEqual(launched[0][1], { relaunch: true });
  assert.equal(updater.applyOnQuit(), false, 'no instala dos veces');

  const second = makeUpdater();
  await second.updater.check();
  await waitState(second.updater, 'lista');
  assert.equal(second.updater.applyOnQuit(), true);
  assert.deepEqual(second.launched[0][1], { relaunch: false });
});

test('pending persiste entre sesiones y se limpia al quedar instalada', async () => {
  const { updater, dir } = makeUpdater();
  await updater.check();
  await waitState(updater, 'lista');
  assert.equal(updater.getStatus().state, 'lista');

  const again = new Updater('0.1.0', () => {}, { downloadDir: dir });
  await again.loadPending();
  assert.equal(again.getStatus().state, 'lista');
  assert.equal(again.getStatus().downloadedVersion, '0.2.0');

  const updated = new Updater('0.2.0', () => {}, { downloadDir: dir });
  await updated.loadPending();
  assert.equal(updated.hasPendingUpdate(), false);
  assert.equal(fs.existsSync(path.join(dir, 'pending-update.json')), false);
  assert.equal(fs.existsSync(path.join(dir, 'MoonClient-Setup-0.2.0.exe')), false);
});

test('ciclo automático: comprueba al arrancar y programa cada 4 h', async () => {
  let intervalMs = null; let tickFn = null; let cleared = false;
  const { updater } = makeUpdater({
    setIntervalFn: (fn, ms) => { tickFn = fn; intervalMs = ms; return { unref() {} }; },
    clearIntervalFn: () => { cleared = true; },
  });
  updater.startAuto();
  assert.equal(intervalMs, CHECK_INTERVAL_MS);
  assert.equal(intervalMs, 4 * 60 * 60 * 1000);
  await waitState(updater, 'lista');
  assert.equal(updater.getStatus().state, 'lista');
  assert.equal(typeof tickFn, 'function');
  updater.stopAuto();
  assert.equal(cleared, true);
});

test('error de red automático no lanza y queda en el estado', async () => {
  const { updater } = makeUpdater({
    fetchImpl: async () => { throw new Error('sin red'); },
  });
  const status = await updater.check({ manual: false });
  assert.equal(status.state, 'error');
  assert.equal(status.manual, false);
  assert.match(status.detail, /sin red/);
});

test('instalador silencioso NSIS /S y relanzamiento en Windows', async () => {
  const { EventEmitter } = require('node:events');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonupd-launch-'));
  const setup = path.join(dir, 'MoonClient-Setup-0.2.0.exe');
  fs.writeFileSync(setup, CONTENT);
  const calls = [];
  const spawnFn = (cmd, args) => {
    calls.push([cmd, args]);
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    child.pid = 4242; child.unref = () => {};
    setImmediate(() => child.stdout.emit('data', 'MOON_INSTALLER_STARTED\n'));
    return child;
  };
  const r = await defaultLaunchInstaller(setup, {
    exePath: 'C:\\Users\\x\\AppData\\Local\\Programs\\MoonClient\\MoonClient.exe',
    relaunch: true, platform: 'win32', spawnFn,
  });
  assert.equal(r.via, 'powershell');
  assert.equal(calls[0][0], 'powershell.exe');
  const script = calls[0][1].join(' ');
  assert.match(script, /Unblock-File/);
  assert.match(script, /Start-Process/);
  assert.match(script, /\/S/);
  assert.match(script, /WaitForExit/);
  assert.match(script, /MoonClient\.exe/);

  // Sin relaunch (al cerrar) tampoco se spawnea el .exe directo.
  calls.length = 0;
  const r2 = await defaultLaunchInstaller(setup, { relaunch: false, platform: 'win32', spawnFn });
  assert.equal(r2.via, 'powershell');
  assert.equal(calls[0][0], 'powershell.exe');
  assert.doesNotMatch(calls[0][1].join(' '), /Programs/);
});
