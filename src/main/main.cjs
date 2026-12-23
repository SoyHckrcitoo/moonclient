'use strict';
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage } = require('electron');
const { Store } = require('./services/store.cjs');
const { Auth } = require('./services/auth.cjs');
const { Versions } = require('./services/versions.cjs');
const { Launcher } = require('./services/launch.cjs');
const { News } = require('./services/news.cjs');
const { Updater } = require('./services/updater.cjs');
const { listJava, ensureRuntime } = require('./services/java.cjs');
const { downloadFile } = require('./services/download.cjs');

let win = null;
const registered = new Set();
function emit(event, payload) { if (win && !win.isDestroyed()) win.webContents.send(event, payload); }
function handle(channel, fn) {
  if (registered.has(channel)) return;
  registered.add(channel);
  ipcMain.handle(channel, async (_event, payload) => {
    try { return { ok: true, data: await fn(payload || {}) }; }
    catch (e) { return { ok: false, error: e.message || String(e), code: e.code || '' }; }
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 960, minHeight: 600,
    backgroundColor: '#05070d', show: false,
    title: 'MoonClient',
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  const dataDir = app.getPath('userData');
  const cipher = {
    isAvailable: () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } },
    encrypt: (str) => safeStorage.encryptString(str).toString('base64'),
    decrypt: (b64) => safeStorage.decryptString(Buffer.from(b64, 'base64')),
  };
  const store = new Store(dataDir, cipher);
  const auth = new Auth(store, emit, cipher);
  const versions = new Versions(store);
  const launcher = new Launcher(store, versions, emit);
  const news = new News(store);
  const updater = new Updater(app.getVersion(), emit, {
    downloadDir: path.join(dataDir, 'updates'),
    exePath: app.getPath('exe'),
    // Fallback ShellExecute si PowerShell no puede arrancar el Setup.
    openPathFn: (p) => shell.openPath(p),
    isAutoEnabled: () => store.getSettingsInternal().autoUpdate !== false,
  });
  /* Al cerrar con una actualización descargada, se instala en silencio
     encima (como Discord); los datos de userData no se tocan. */
  app.on('before-quit', () => { updater.applyOnQuit(); });
  const resolveInstance = (id) => {
    const inst = store.getInstance(id || undefined);
    if (!inst) throw new Error('No hay ninguna instancia creada');
    return inst;
  };

  handle('app:info', () => ({
    version: app.getVersion(), platform: process.platform, dataDir,
    updateStatus: updater.getStatus(),
    encryptionAvailable: cipher.isAvailable(),
  }));
  handle('settings:get', () => store.getSettings());
  handle('settings:set', ({ patch }) => store.setSettings(patch || {}));
  handle('accounts:list', () => auth.list());
  handle('accounts:loginStart', () => auth.loginStart());
  handle('accounts:loginCancel', () => auth.cancelLogin());
  handle('accounts:setActive', ({ id }) => auth.setActive(id));
  handle('accounts:remove', ({ id }) => auth.remove(id));
  handle('accounts:refresh', ({ id }) => auth.refresh(id));
  handle('versions:list', ({ type }) => versions.list(type));
  handle('versions:loaders', ({ mcVersion }) => versions.loaders(mcVersion));
  handle('instances:list', () => store.listInstances());
  handle('instances:create', (payload) => store.createInstance(payload));
  handle('instances:update', ({ id, patch }) => store.updateInstance(id, patch));
  handle('instances:duplicate', ({ id }) => store.duplicateInstance(id));
  handle('instances:delete', ({ id }) => store.deleteInstance(id));
  handle('instances:openFolder', async ({ id }) => {
    const dir = store.instanceDir(resolveInstance(id).id);
    fs.mkdirSync(dir, { recursive: true });
    const err = await shell.openPath(dir);
    if (err) throw new Error(err);
    return { opened: dir };
  });
  handle('game:play', async ({ instanceId }) => {
    const instance = resolveInstance(instanceId);
    const account = await auth.accountForLaunch(); // sin cuenta no se lanza: error claro
    // Descarga+lanzamiento en segundo plano con eventos de progreso.
    launcher.play(instance, store.getSettingsInternal(), account).catch((e) => {
      emit('game:log', { line: `Error: ${e.message}` });
      emit('game:exit', { code: -1, error: e.message });
    });
    return { started: true, instanceId: instance.id };
  });
  handle('game:stop', () => launcher.stop());
  handle('game:status', () => launcher.status());
  handle('game:repair', ({ instanceId }) => {
    const instance = resolveInstance(instanceId);
    return launcher.repair(instance, store.getSettingsInternal());
  });
  handle('java:list', () => listJava(store));
  handle('java:ensure', async ({ mcVersion }) => {
    const version = await versions.resolveVersion(mcVersion || '1.21.4');
    return ensureRuntime(store, version.javaVersion?.component, (p) => emit('game:progress', p));
  });
  handle('modules:get', ({ instanceId }) => store.getModules(resolveInstance(instanceId).id));
  handle('modules:set', ({ instanceId, config }) => store.setModules(resolveInstance(instanceId).id, config));
  handle('news:list', () => news.list());
  handle('update:check', () => updater.check({ manual: true }));
  handle('update:install', async () => {
    /* Solo se cierra si el instalador arrancó de verdad; si el
       arranque falla, installAndRestart lanza, el error se ve en la
       UI y la app sigue abierta para reintentar (bug EACCES 0.1.0). */
    const r = await updater.installAndRestart();
    if (r.launched) setTimeout(() => app.quit(), 600);
    return r;
  });
  handle('update:download', () => updater.download());
  handle('update:openFolder', async () => {
    const dir = path.join(dataDir, 'updates');
    fs.mkdirSync(dir, { recursive: true });
    const file = updater.getStatus().filePath;
    if (file && fs.existsSync(file)) { shell.showItemInFolder(file); return { opened: dir }; }
    const err = await shell.openPath(dir);
    if (err) throw new Error(err);
    return { opened: dir };
  });
  handle('backup:create', ({ instanceId }) => store.createBackup(resolveInstance(instanceId).id));
  handle('backup:list', ({ instanceId }) => store.listBackups(resolveInstance(instanceId).id));
  handle('backup:restore', ({ instanceId, file }) => store.restoreBackup(resolveInstance(instanceId).id, file));
  handle('dialog:pickFile', async ({ filters }) => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: filters || [{ name: 'Todos', extensions: ['*'] }] });
    return { canceled: r.canceled, filePath: r.filePaths[0] || '' };
  });
  handle('dialog:pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    return { canceled: r.canceled, filePath: r.filePaths[0] || '' };
  });
  handle('dialog:saveFile', async ({ defaultName }) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: defaultName || 'moonclient.mrpack' });
    return { canceled: r.canceled, filePath: r.filePath || '' };
  });
  handle('shell:openExternal', async ({ url }) => {
    if (!String(url).startsWith('https://')) throw new Error('Solo se abren enlaces https');
    await shell.openExternal(url);
    return { opened: url };
  });

  // Moon Library (otro módulo): carga dinámica si existe.
  try {
    const library = require('./services/library/index.cjs');
    library.registerLibrary({
      ipcMain, handle,
      getSettings: () => store.getSettingsInternal(),
      getInstance: (id) => store.getInstance(id || undefined),
      instanceDir: (id) => store.instanceDir(resolveInstance(id).id),
      downloadFile, emit, dataDir, store,
    });
  } catch (e) {
    const channels = ['library:search', 'library:project', 'library:install', 'mods:list', 'mods:toggle', 'mods:remove', 'mods:checkUpdates', 'mods:update', 'modpacks:import', 'modpacks:export'];
    for (const ch of channels) {
      handle(ch, () => { throw new Error(`Moon Library no está disponible en esta build (${e.code === 'MODULE_NOT_FOUND' ? 'módulo aún no incluido' : e.message})`); });
    }
  }

  // Moon Cosmetics (todo gratis, cero pagos): carga dinámica si existe.
  try {
    const cosmetics = require('./services/cosmetics/index.cjs');
    cosmetics.registerCosmetics({
      handle,
      getSettings: () => store.getSettingsInternal(),
      getInstance: (id) => store.getInstance(id || undefined),
      instanceDir: (id) => store.instanceDir(resolveInstance(id).id),
      dataDir, emit,
    });
  } catch (e) {
    const channels = ['cosmetics:catalog', 'cosmetics:inventory', 'cosmetics:equip', 'cosmetics:unequip', 'cosmetics:favorite', 'cosmetics:presetSave', 'cosmetics:presetApply', 'cosmetics:presetDelete', 'cosmetics:badges', 'cosmetics:editOptions', 'cosmetics:export', 'cosmetics:import', 'cosmetics:gallery'];
    for (const ch of channels) {
      handle(ch, () => { throw new Error(`Moon Cosmetics no está disponible en esta build (${e.code === 'MODULE_NOT_FOUND' ? 'módulo aún no incluido' : e.message})`); });
    }
  }

  // Buscador de skins NameMC + aplicación directa con la cuenta activa.
  try {
    require('./services/skins.cjs').registerSkins({ handle, auth, dataDir });
  } catch (e) {
    for (const ch of ['skins:search', 'skins:save', 'skins:apply']) {
      handle(ch, () => { throw new Error(`Buscador de skins no disponible en esta build (${e.message})`); });
    }
  }

  createWindow();
  updater.loadPending().catch(() => {}).finally(() => updater.startAuto());
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
