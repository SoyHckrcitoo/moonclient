'use strict';
/* Regresión bug real 2026-12-23: la 0.1.0 spawneó el Setup directo,
   Windows devolvió EACCES sin listener de 'error' y Electron murió con
   «Uncaught Exception». El lanzamiento nuevo nunca debe crashear. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { Updater, defaultLaunchInstaller } = require('../src/main/services/updater.cjs');

function tmpSetup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonupd-eacces-'));
  const setup = path.join(dir, 'MoonClient-Setup-0.2.1.exe');
  fs.writeFileSync(setup, 'instalador-falso');
  return { dir, setup };
}
function fakeChild(behavior) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.pid = 1234;
  child.unref = () => {};
  setImmediate(() => behavior(child));
  return child;
}
const eacces = () => Object.assign(
  new Error('spawn C:\\Users\\tejad\\AppData\\Roaming\\moonclient\\updates\\MoonClient-Setup-0.2.1.exe EACCES'),
  { code: 'EACCES' });

test('EACCES al spawnear: fallback shell.openPath, sin crash', async () => {
  const { setup } = tmpSetup();
  const opened = [];
  const r = await defaultLaunchInstaller(setup, {
    platform: 'win32',
    spawnFn: () => fakeChild((c) => c.emit('error', eacces())),
    openPathFn: async (p) => { opened.push(p); return ''; },
  });
  assert.equal(r.via, 'openPath');
  assert.equal(r.interactive, true);
  assert.deepEqual(opened, [setup]);
});

test('EACCES y openPath también falla: rechaza con error claro, sin crash', async () => {
  const { setup } = tmpSetup();
  await assert.rejects(
    defaultLaunchInstaller(setup, {
      platform: 'win32',
      spawnFn: () => fakeChild((c) => c.emit('error', eacces())),
      openPathFn: async () => 'Acceso denegado',
    }),
    /EACCES.*Tampoco se pudo abrir.*Acceso denegado/s);
});

test('PowerShell sale antes de arrancar el instalador: error con su mensaje', async () => {
  const { setup } = tmpSetup();
  await assert.rejects(
    defaultLaunchInstaller(setup, {
      platform: 'win32',
      spawnFn: () => fakeChild((c) => {
        c.stderr.emit('data', 'Start-Process: Acceso denegado\r\n');
        c.emit('exit', 1);
      }),
    }),
    /Acceso denegado/);
});

test('timeout sin confirmación: rechaza y NO lanza un segundo instalador', async () => {
  const { setup } = tmpSetup();
  let opened = 0;
  await assert.rejects(
    defaultLaunchInstaller(setup, {
      platform: 'win32', timeoutMs: 20,
      spawnFn: () => fakeChild(() => {}),
      openPathFn: async () => { opened++; return ''; },
    }),
    /SmartScreen/);
  assert.equal(opened, 0);
});

test('instalador ausente o vacío: error claro sin spawnear nada', async () => {
  const { dir } = tmpSetup();
  let spawned = 0;
  await assert.rejects(
    defaultLaunchInstaller(path.join(dir, 'no-existe.exe'), {
      platform: 'win32', spawnFn: () => { spawned++; return fakeChild(() => {}); },
    }),
    /no existe o está vacío/);
  assert.equal(spawned, 0);
});

test('éxito PowerShell: resuelve al confirmar arranque, con Unblock-File', async () => {
  const { setup } = tmpSetup();
  let script = '';
  const r = await defaultLaunchInstaller(setup, {
    platform: 'win32', relaunch: true, exePath: 'C:\\MoonClient\\MoonClient.exe',
    spawnFn: (cmd, args) => { script = args.join(' '); return fakeChild((c) => c.stdout.emit('data', 'MOON_INSTALLER_STARTED\n')); },
  });
  assert.equal(r.via, 'powershell');
  assert.match(script, /Unblock-File/);
  assert.match(script, /MoonClient-Setup-0\.2\.1\.exe/);
});

/* --- Updater completo: fallo visible, app abierta, reintento --- */
const CONTENT = 'instalador-falso-12345';
const SHA = crypto.createHash('sha256').update(CONTENT).digest('hex');
function makeUpdater(launchInstaller) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonupd-retry-'));
  const updater = new Updater('0.2.0', () => {}, {
    downloadDir: dir,
    fetchImpl: async () => ({
      tag_name: 'v0.2.1', html_url: 'https://github.com/SoyHckrcitoo/moonclient/releases/tag/v0.2.1',
      body: 'Arreglo actualizador.',
      assets: [{
        name: 'MoonClient-Setup-0.2.1.exe', browser_download_url: 'https://x/setup',
        size: Buffer.byteLength(CONTENT), digest: 'sha256:' + SHA,
      }],
    }),
    downloadFn: async (url, dest) => { fs.writeFileSync(dest, CONTENT); return { path: dest }; },
    launchInstaller,
    isAutoEnabled: () => true,
  });
  return { updater, dir };
}
async function waitLista(updater) {
  await updater.check();
  for (let i = 0; i < 100 && updater.getStatus().state !== 'lista'; i++) {
    await new Promise((r) => setTimeout(r, 5));
  }
  assert.equal(updater.getStatus().state, 'lista');
}

test('installAndRestart con EACCES: error-instalacion, pending intacto, reintento OK', async () => {
  let attempts = 0;
  const { updater } = makeUpdater(async () => {
    attempts++;
    if (attempts === 1) throw eacces();
    return { via: 'powershell' };
  });
  await waitLista(updater);
  await assert.rejects(updater.installAndRestart(), /No se pudo iniciar el instalador.*EACCES/s);
  const st = updater.getStatus();
  assert.equal(st.state, 'error-instalacion');
  assert.match(st.detail, /sigue abierto/);
  assert.match(st.detail, /carpeta/);
  assert.equal(st.downloadedVersion, '0.2.1');
  assert.ok(st.filePath.endsWith('MoonClient-Setup-0.2.1.exe'));
  assert.equal(updater.hasPendingUpdate(), true, 'pending conservado para reintentar');
  assert.equal(updater.installing, false);

  const r = await updater.installAndRestart();
  assert.equal(r.launched, true);
  assert.equal(r.version, '0.2.1');
  assert.equal(attempts, 2);
});

test('applyOnQuit con EACCES: sin crash y pending guardado para el próximo arranque', async () => {
  const { updater, dir } = makeUpdater(async () => { throw eacces(); });
  await waitLista(updater);
  assert.equal(updater.applyOnQuit(), true);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(updater.getStatus().state, 'error-instalacion');
  assert.equal(fs.existsSync(path.join(dir, 'pending-update.json')), true);

  const again = new Updater('0.2.0', () => {}, { downloadDir: dir });
  await again.loadPending();
  assert.equal(again.getStatus().state, 'lista', 'se vuelve a ofrecer al arrancar');
});
