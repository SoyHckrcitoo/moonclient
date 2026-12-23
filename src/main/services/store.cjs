'use strict';
const fs = require('fs');
const path = require('path');
const { ensureDir, readJson, writeJsonAtomic, newId, safeJoin } = require('./util.cjs');

const PROFILE_TEMPLATES = [
  { kind: 'Vanilla', loader: 'vanilla', ramMb: 4096 },
  { kind: 'PvP', loader: 'fabric', ramMb: 4096 },
  { kind: 'Survival', loader: 'fabric', ramMb: 6144 },
  { kind: 'Hypixel', loader: 'fabric', ramMb: 4096 },
  { kind: 'SkyBlock', loader: 'fabric', ramMb: 6144 },
  { kind: 'Modded', loader: 'fabric', ramMb: 8192 },
  { kind: 'Performance', loader: 'fabric', ramMb: 3072 },
  { kind: 'Personalizado', loader: 'vanilla', ramMb: 4096 },
];
const DEFAULT_MC = '1.21.4';

const MODULE_NAMES = [
  'fps', 'cps', 'ping', 'coordinates', 'directionHud', 'keystrokes', 'armorHud', 'potionEffects',
  'statusEffects', 'memory', 'clock', 'stopwatch', 'textHud', 'crosshair', 'scoreboard', 'bossBar',
  'toggleSprint', 'toggleSneak', 'freelook', 'zoom', 'waypoints', 'fullbright', 'timeChanger',
  'weatherChanger', 'motionBlur', 'itemPhysics', 'particleCustomizer', 'hitColor', 'damageTint',
  'autoText', 'autoGG', 'quickPlay', 'comboCounter', 'reachDisplay', 'saturation', 'cooldowns',
  'chat', 'menuBlur', 'scrollableTooltips', 'hitbox', 'fov', 'playtime', 'itemTracker', 'snaplook',
  'momentum', 'screenshotUploader',
];
function defaultModulesConfig() {
  const modules = {};
  const onByDefault = new Set(['fps', 'cps', 'coordinates', 'directionHud', 'keystrokes', 'armorHud', 'potionEffects', 'toggleSprint', 'zoom', 'fullbright', 'crosshair']);
  MODULE_NAMES.forEach((name, i) => {
    modules[name] = {
      enabled: onByDefault.has(name),
      x: 8, y: 8 + (i % 8) * 16, scale: 1,
      color: '#FFFFFF', background: true, backgroundOpacity: 0.45, textSize: 1,
    };
  });
  return { version: 1, general: { hudScale: 1, roundedCorners: true, chroma: false }, modules };
}

const DEFAULT_SETTINGS = {
  language: 'es', theme: 'dark', accent: 'lunar', lowEnd: false, animations: true,
  ramMb: 4096, jvmArgs: '', gameDir: '', javaPath: '',
  resolution: { w: 1280, h: 720, fullscreen: false },
  autoUpdate: true, msClientId: '', curseforgeApiKey: '', aiProvider: '', aiApiKey: '',
  perfMode: 'balanced', closeOnLaunch: false, activeInstanceId: '',
};
function sanitizeSettingsPatch(patch, current) {
  const out = { ...current };
  if (!patch || typeof patch !== 'object') return out;
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (!(key in patch)) continue;
    if (key === 'resolution') {
      const r = patch.resolution || {};
      out.resolution = {
        w: Math.max(640, Math.min(7680, parseInt(r.w, 10) || current.resolution.w)),
        h: Math.max(480, Math.min(4320, parseInt(r.h, 10) || current.resolution.h)),
        fullscreen: Boolean(r.fullscreen),
      };
    } else if (key === 'ramMb') out.ramMb = Math.max(1024, Math.min(65536, parseInt(patch.ramMb, 10) || current.ramMb));
    else if (key === 'perfMode') out.perfMode = ['low', 'balanced', 'performance'].includes(patch.perfMode) ? patch.perfMode : current.perfMode;
    else if (['lowEnd', 'animations', 'autoUpdate', 'closeOnLaunch'].includes(key)) out[key] = Boolean(patch[key]);
    else out[key] = String(patch[key] ?? '');
  }
  return out;
}

class Store {
  /** cipher: {encrypt(str)->str, decrypt(str)->str} opcional (safeStorage en main). */
  constructor(dataDir, cipher = null) {
    this.dataDir = ensureDir(dataDir);
    this.cipher = cipher;
    this.settingsFile = path.join(dataDir, 'settings.json');
    this.instancesFile = path.join(dataDir, 'instances.json');
    ensureDir(this.sharedDir); ensureDir(this.instancesDir); ensureDir(this.logsDir);
    this.settings = this._loadSettings();
    this.instances = this._loadInstances();
  }
  get sharedDir() { return path.join(this.dataDir, 'shared'); }
  get instancesDir() { return path.join(this.dataDir, 'instances'); }
  get logsDir() { return path.join(this.dataDir, 'logs'); }
  instanceDir(id) { return safeJoin(this.instancesDir, String(id)); }

  _loadSettings() {
    const raw = readJson(this.settingsFile, {});
    const settings = sanitizeSettingsPatch(raw, { ...DEFAULT_SETTINGS });
    for (const key of ['curseforgeApiKey', 'aiApiKey']) {
      if (settings[key].startsWith('enc:') && this.cipher) {
        try { settings[key] = this.cipher.decrypt(settings[key].slice(4)); }
        catch { settings[key] = ''; }
      }
    }
    return settings;
  }
  getSettings() {
    const { curseforgeApiKey, aiApiKey, ...rest } = this.settings;
    return { ...rest, curseforgeApiKeySet: Boolean(curseforgeApiKey), aiApiKeySet: Boolean(aiApiKey) };
  }
  /** Solo para uso interno (library). Nunca mandar al renderer. */
  getSettingsInternal() { return this.settings; }
  setSettings(patch) {
    // Claves set-only (CurseForge / IA): cadena vacía = no tocar; null = borrar. Nunca al renderer.
    const p = { ...(patch || {}) };
    for (const key of ['curseforgeApiKey', 'aiApiKey']) {
      if (p[key] === '') delete p[key];
      if (p[key] === null) p[key] = '';
    }
    this.settings = sanitizeSettingsPatch(p, this.settings);
    const toSave = { ...this.settings };
    if (this.cipher) {
      for (const key of ['curseforgeApiKey', 'aiApiKey']) {
        if (toSave[key]) { try { toSave[key] = `enc:${this.cipher.encrypt(toSave[key])}`; } catch { /* se guarda tal cual */ } }
      }
    }
    writeJsonAtomic(this.settingsFile, toSave);
    return this.getSettings();
  }

  _loadInstances() {
    const raw = readJson(this.instancesFile, null);
    if (Array.isArray(raw) && raw.length) return raw;
    const seeded = PROFILE_TEMPLATES.map((t) => ({
      id: newId('inst'), name: t.kind, kind: t.kind, mcVersion: DEFAULT_MC,
      loader: t.loader, loaderVersion: '', ramMb: t.ramMb, lastPlayed: null, icon: '',
      createdAt: new Date().toISOString(),
    }));
    writeJsonAtomic(this.instancesFile, seeded);
    if (!this.settings.activeInstanceId) this.setSettings({ activeInstanceId: seeded[0].id });
    return seeded;
  }
  _saveInstances() { writeJsonAtomic(this.instancesFile, this.instances); }
  listInstances() { return this.instances.map((i) => ({ ...i })); }
  /** Sin id: instancia activa (o la primera) o null. Con id: esa o error claro. */
  getInstance(id) {
    if (!id) {
      return this.instances.find((i) => i.id === this.settings.activeInstanceId) || this.instances[0] || null;
    }
    const inst = this.instances.find((i) => i.id === id);
    if (!inst) throw new Error('Instancia no encontrada');
    return inst;
  }
  createInstance({ name, kind = 'Personalizado', mcVersion = DEFAULT_MC, loader = 'vanilla', loaderVersion = '', ramMb } = {}) {
    if (!/^\d+\.\d+(\.\d+)?([-\w.]*)?$/.test(String(mcVersion))) throw new Error(`Versión de Minecraft no válida: ${mcVersion}`);
    if (!['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'].includes(loader)) throw new Error(`Loader no válido: ${loader}`);
    const tpl = PROFILE_TEMPLATES.find((t) => t.kind === kind);
    const inst = {
      id: newId('inst'), name: String(name || kind).slice(0, 60), kind, mcVersion: String(mcVersion),
      loader, loaderVersion: String(loaderVersion || ''), ramMb: ramMb || (tpl ? tpl.ramMb : 4096),
      lastPlayed: null, icon: '', createdAt: new Date().toISOString(),
    };
    this.instances.push(inst); this._saveInstances();
    ensureDir(this.instanceDir(inst.id));
    return { ...inst };
  }
  updateInstance(id, patch = {}) {
    const inst = this.instances.find((i) => i.id === id);
    if (!inst) throw new Error('Instancia no encontrada');
    for (const key of ['name', 'kind', 'mcVersion', 'loader', 'loaderVersion', 'icon']) {
      if (key in patch) inst[key] = String(patch[key] ?? '');
    }
    if ('ramMb' in patch) inst.ramMb = Math.max(1024, Math.min(65536, parseInt(patch.ramMb, 10) || inst.ramMb));
    if ('lastPlayed' in patch) inst.lastPlayed = patch.lastPlayed;
    this._saveInstances();
    return { ...inst };
  }
  duplicateInstance(id) {
    const src = this.getInstance(id);
    const copy = this.createInstance({ ...src, name: `${src.name} (copia)` });
    const from = this.instanceDir(src.id); const to = this.instanceDir(copy.id);
    if (fs.existsSync(from)) {
      fs.cpSync(from, to, { recursive: true, filter: (p) => !/[\\/](logs|backups)([\\/]|$)/.test(p) });
    }
    return copy;
  }
  deleteInstance(id) {
    const idx = this.instances.findIndex((i) => i.id === id);
    if (idx < 0) throw new Error('Instancia no encontrada');
    if (this.instances.length === 1) throw new Error('No puedes borrar la única instancia');
    const [removed] = this.instances.splice(idx, 1);
    this._saveInstances();
    fs.rmSync(this.instanceDir(removed.id), { recursive: true, force: true });
    if (this.settings.activeInstanceId === removed.id) this.setSettings({ activeInstanceId: this.instances[0].id });
    return { deleted: removed.id };
  }

  modulesFile(instanceId) { return path.join(this.instanceDir(instanceId), 'config', 'moonclient.json'); }
  getModules(instanceId) {
    const file = this.modulesFile(instanceId);
    const existing = readJson(file, null);
    if (existing && existing.modules) {
      const defaults = defaultModulesConfig();
      for (const [k, v] of Object.entries(defaults.modules)) if (!existing.modules[k]) existing.modules[k] = v;
      return existing;
    }
    const cfg = defaultModulesConfig();
    writeJsonAtomic(file, cfg);
    return cfg;
  }
  setModules(instanceId, config) {
    if (!config || typeof config !== 'object' || typeof config.modules !== 'object') throw new Error('Configuración de módulos no válida');
    writeJsonAtomic(this.modulesFile(instanceId), config);
    return config;
  }

  _admZip() {
    try { return require('adm-zip'); }
    catch { throw new Error('Falta la dependencia adm-zip: ejecuta npm install'); }
  }
  backupDir(instanceId) { return ensureDir(path.join(this.instanceDir(instanceId), 'backups')); }
  createBackup(instanceId) {
    const inst = this.getInstance(instanceId);
    const AdmZip = this._admZip();
    const zip = new AdmZip();
    const dir = this.instanceDir(inst.id);
    ensureDir(dir);
    for (const entry of fs.readdirSync(dir)) {
      if (entry === 'backups' || entry === 'logs') continue;
      const full = path.join(dir, entry);
      if (fs.statSync(full).isDirectory()) zip.addLocalFolder(full, entry);
      else zip.addLocalFile(full);
    }
    const name = `${inst.name.replace(/[^\w-]+/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.zip`;
    const dest = path.join(this.backupDir(inst.id), name);
    zip.writeZip(dest);
    return { file: name, size: fs.statSync(dest).size };
  }
  listBackups(instanceId) {
    const dir = this.backupDir(instanceId);
    return fs.readdirSync(dir).filter((f) => f.endsWith('.zip')).map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { file: f, size: st.size, date: st.mtime.toISOString() };
    }).sort((a, b) => b.date.localeCompare(a.date));
  }
  restoreBackup(instanceId, file) {
    const inst = this.getInstance(instanceId);
    const src = safeJoin(this.backupDir(inst.id), path.basename(String(file)));
    if (!fs.existsSync(src)) throw new Error('Copia de seguridad no encontrada');
    const AdmZip = this._admZip();
    const zip = new AdmZip(src);
    const dir = this.instanceDir(inst.id);
    for (const entry of zip.getEntries()) safeJoin(dir, entry.entryName); // anti zip-slip
    zip.extractAllTo(dir, true);
    return { restored: path.basename(src) };
  }
}
module.exports = { Store, PROFILE_TEMPLATES, DEFAULT_SETTINGS, sanitizeSettingsPatch, defaultModulesConfig, MODULE_NAMES };
