'use strict';
/** Preparación (descargas verificadas) y lanzamiento real de Minecraft. */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { ensureDir, osName, rulesAllow, replacePlaceholders, mavenPath, splitArgs, safeJoin } = require('./util.cjs');
const { fetchJson, downloadFile, downloadMany } = require('./download.cjs');
const { listJava, pickJava, ensureRuntime, probeJava } = require('./java.cjs');

function libraryArtifacts(lib, ctx) {
  const out = [];
  const downloads = lib.downloads || {};
  if (downloads.artifact?.url) {
    out.push({ ...downloads.artifact, dest: downloads.artifact.path || mavenPath(lib.name), kind: 'jar' });
  } else if (lib.url || !downloads.classifiers) {
    // Librerías Fabric/Quilt/Forge: solo nombre Maven + repo.
    const rel = mavenPath(lib.name);
    const base = (lib.url || 'https://libraries.minecraft.net/').replace(/\/?$/, '/');
    out.push({ url: base + rel, path: rel, dest: rel, kind: 'jar', sha1: lib.sha1, size: lib.size });
  }
  const nativeClassifier = lib.natives?.[ctx.os]?.replace('${arch}', process.arch === 'ia32' ? '32' : '64');
  if (nativeClassifier && downloads.classifiers?.[nativeClassifier]) {
    const c = downloads.classifiers[nativeClassifier];
    out.push({ ...c, dest: c.path || mavenPath(`${lib.name}:${nativeClassifier}`), kind: 'native' });
  }
  return out;
}
function extractNatives(jarFile, destDir) {
  const AdmZip = require('adm-zip');
  const zip = new AdmZip(jarFile);
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory || entry.entryName.startsWith('META-INF/')) continue;
    const dest = safeJoin(destDir, entry.entryName);
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, entry.getData());
  }
}
function buildArguments(version, ctx) {
  const features = { is_demo_user: false, has_custom_resolution: true, has_quick_plays_support: false, is_quick_play_singleplayer: false, is_quick_play_multiplayer: false, is_quick_play_realms: false };
  const collect = (list) => {
    const out = [];
    for (const arg of list || []) {
      if (typeof arg === 'string') out.push(replacePlaceholders(arg, ctx.placeholders));
      else if (arg && rulesAllow(arg.rules, { features })) {
        const values = Array.isArray(arg.value) ? arg.value : [arg.value];
        values.forEach((v) => out.push(replacePlaceholders(v, ctx.placeholders)));
      }
    }
    return out;
  };
  let jvm = collect(version.arguments?.jvm);
  let game = collect(version.arguments?.game);
  if (!version.arguments && version.minecraftArguments) {
    game = splitArgs(replacePlaceholders(version.minecraftArguments, ctx.placeholders));
  }
  if (!jvm.some((a) => a.includes(ctx.classpath))) jvm.push('-cp', ctx.classpath);
  if (!jvm.some((a) => a.startsWith('-Djava.library.path'))) jvm.unshift(`-Djava.library.path=${ctx.nativesDir}`);
  const ram = ctx.ramMb;
  const memory = [`-Xmx${ram}M`, `-Xms${Math.min(512, ram)}M`];
  const extra = splitArgs(ctx.jvmArgs || '');
  const perf = ctx.perfMode === 'low'
    ? ['-XX:+UseG1GC', '-XX:MaxGCPauseMillis=50']
    : ctx.perfMode === 'performance'
      ? ['-XX:+UseG1GC', '-XX:+ParallelRefProcEnabled', '-XX:MaxGCPauseMillis=200', '-XX:+UnlockExperimentalVMOptions', '-XX:+DisableExplicitGC']
      : ['-XX:+UseG1GC'];
  jvm = [...memory, ...perf, ...extra, ...jvm];
  if (!game.includes('--width')) game.push('--width', String(ctx.resolution.w), '--height', String(ctx.resolution.h));
  if (ctx.resolution.fullscreen && !game.includes('--fullscreen')) game.push('--fullscreen');
  return { jvm, game };
}

class Launcher {
  constructor(store, versions, emit) {
    this.store = store; this.versions = versions; this.emit = emit || (() => {});
    this.child = null; this.state = { running: false, instanceId: '', pid: null, phase: 'idle' };
  }
  status() { return { ...this.state }; }
  progress(phase, label, done, total, percent) {
    this.state.phase = phase;
    this.emit('game:progress', { phase, label, done, total, percent: percent ?? (total ? Math.round((done / total) * 100) : 0) });
  }
  log(line) { this.emit('game:log', { line }); }

  async chooseJava(version, settings) {
    const wantedMajor = version.javaVersion?.majorVersion || null;
    const component = version.javaVersion?.component || 'java-runtime-delta';
    if (settings.javaPath) {
      const info = await probeJava(settings.javaPath);
      if (!info) throw new Error(`El Java configurado en Ajustes no se pudo ejecutar: ${settings.javaPath}`);
      if (wantedMajor && info.major < wantedMajor) {
        throw new Error(`Minecraft ${version.id} necesita Java ${wantedMajor} y el configurado es Java ${info.major}. Cámbialo en Ajustes o déjalo vacío para usar el runtime oficial.`);
      }
      return info.path;
    }
    const installed = await listJava(this.store);
    const picked = pickJava(installed, wantedMajor);
    if (picked && (!wantedMajor || picked.major === wantedMajor)) return picked.path;
    // Sin Java exacto: runtime oficial de Mojang (es lo que hace el launcher oficial).
    this.progress('java', `Descargando Java oficial (${component})`, 0, 1, 0);
    const runtime = await ensureRuntime(this.store, component, (p) => this.progress('java', p.label, p.done, p.total, p.percent));
    return runtime.path;
  }

  /** Descarga/verifica todo lo necesario. Con repair=true re-verifica hashes igualmente (downloadFile ya lo hace). */
  async prepare(instance, settings) {
    const shared = this.store.sharedDir;
    const instanceDir = ensureDir(this.store.instanceDir(instance.id));
    for (const sub of ['mods', 'config', 'saves', 'resourcepacks', 'shaderpacks', 'screenshots', 'logs']) ensureDir(path.join(instanceDir, sub));
    this.store.getModules(instance.id); // crea config/moonclient.json si falta

    this.progress('version', `Resolviendo Minecraft ${instance.mcVersion}`, 0, 1, 5);
    const baseVersion = await this.versions.resolveVersion(instance.mcVersion);
    // Java antes que el loader: Forge/NeoForge lo necesitan para su installer.
    const javaPath = await this.chooseJava(baseVersion, settings);
    let versionId = instance.mcVersion;
    if (instance.loader && instance.loader !== 'vanilla') {
      this.progress('loader', `Instalando ${instance.loader} ${instance.loaderVersion || ''}`.trim(), 0, 1, 10);
      versionId = await this.versions.installLoader(instance, { javaPath, emitLog: (l) => this.log(l) });
    }
    const version = await this.versions.resolveVersion(versionId);
    const ctx = { os: osName(), arch: process.arch };

    // Cliente + librerías + natives
    const downloads = [];
    const clientJar = path.join(shared, 'versions', instance.mcVersion, `${instance.mcVersion}.jar`);
    if (version.downloads?.client?.url) {
      downloads.push({ url: version.downloads.client.url, dest: clientJar, sha1: version.downloads.client.sha1, size: version.downloads.client.size, label: `Minecraft ${instance.mcVersion}` });
    } else if (!fs.existsSync(clientJar)) {
      throw new Error(`La versión ${versionId} no declara descarga de cliente`);
    }
    const classpath = [];
    const nativeJars = [];
    for (const lib of version.libraries || []) {
      if (!rulesAllow(lib.rules, ctx)) continue;
      for (const art of libraryArtifacts(lib, ctx)) {
        const dest = path.join(shared, 'libraries', art.dest);
        downloads.push({ url: art.url, dest, sha1: art.sha1, size: art.size, label: path.basename(art.dest) });
        if (art.kind === 'jar') classpath.push(dest);
        else nativeJars.push(dest);
      }
    }
    this.progress('libraries', 'Descargando librerías', 0, downloads.length, 15);
    await downloadMany(downloads, {
      concurrency: 8,
      onProgress: (p) => this.progress('libraries', p.label, p.done, p.total, 15 + Math.round(p.percent * 0.35)),
    });
    const nativesDir = ensureDir(path.join(shared, 'versions', versionId, 'natives'));
    for (const jar of nativeJars) extractNatives(jar, nativesDir);

    // Assets
    let assetsDir = path.join(shared, 'assets');
    let assetIndexId = version.assets || version.assetIndex?.id || 'legacy';
    if (version.assetIndex?.url) {
      const indexFile = path.join(assetsDir, 'indexes', `${version.assetIndex.id}.json`);
      await downloadFile(version.assetIndex.url, indexFile, { sha1: version.assetIndex.sha1, size: version.assetIndex.size });
      const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
      const objects = Object.entries(index.objects || {}).map(([name, obj]) => ({
        url: `https://resources.download.minecraft.net/${obj.hash.slice(0, 2)}/${obj.hash}`,
        dest: path.join(assetsDir, 'objects', obj.hash.slice(0, 2), obj.hash),
        sha1: obj.hash, size: obj.size, label: name,
      }));
      this.progress('assets', 'Descargando recursos del juego', 0, objects.length, 50);
      await downloadMany(objects, {
        concurrency: 12,
        onProgress: (p) => this.progress('assets', p.label, p.done, p.total, 50 + Math.round(p.percent * 0.45)),
      });
      if (index.map_to_resources) assetsDir = path.join(instanceDir, 'resources');
      assetIndexId = version.assetIndex.id;
    }
    // Logging config oficial si la versión lo declara
    let logConfig = '';
    if (version.logging?.client?.file?.url) {
      logConfig = path.join(shared, 'assets', 'log_configs', version.logging.client.file.id);
      await downloadFile(version.logging.client.file.url, logConfig, {
        sha1: version.logging.client.file.sha1, size: version.logging.client.file.size,
      });
    }
    this.progress('ready', 'Listo para jugar', 1, 1, 100);
    return { version, versionId, javaPath, instanceDir, clientJar, classpath, nativesDir, assetsDir, assetIndexId, logConfig };
  }

  async play(instance, settings, account) {
    if (this.child) throw new Error('Minecraft ya está en marcha. Ciérralo antes de lanzar otra instancia.');
    const prep = await this.prepare(instance, settings);
    const sep = process.platform === 'win32' ? ';' : ':';
    const classpath = [...prep.classpath, prep.clientJar].join(sep);
    const placeholders = {
      auth_player_name: account.name,
      version_name: prep.versionId,
      game_directory: prep.instanceDir,
      assets_root: prep.assetsDir,
      assets_index_name: prep.assetIndexId,
      auth_uuid: account.uuid,
      auth_access_token: account.accessToken,
      auth_session: account.accessToken,
      clientid: account.clientId || '',
      auth_xuid: account.xuid || '',
      user_type: 'msa',
      version_type: prep.version.type || 'release',
      natives_directory: prep.nativesDir,
      launcher_name: 'MoonClient',
      launcher_version: '0.1.0',
      classpath,
      library_directory: path.join(this.store.sharedDir, 'libraries'),
      classpath_separator: sep,
      user_properties: '{}',
      resolution_width: settings.resolution.w,
      resolution_height: settings.resolution.h,
      quickPlayPath: '', quickPlaySingleplayer: '', quickPlayMultiplayer: '', quickPlayRealms: '',
      path: prep.logConfig,
    };
    const { jvm, game } = buildArguments(prep.version, {
      placeholders, classpath, nativesDir: prep.nativesDir,
      ramMb: instance.ramMb || settings.ramMb, jvmArgs: settings.jvmArgs,
      resolution: settings.resolution, perfMode: settings.perfMode,
    });
    const args = [...jvm, prep.version.mainClass, ...game];
    const logFile = path.join(this.store.logsDir, `${instance.id}-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
    const logStream = fs.createWriteStream(logFile, { flags: 'a' });
    logStream.write(`MoonClient · ${instance.name} · Minecraft ${instance.mcVersion} · ${instance.loader} ${instance.loaderVersion || ''}\nJava: ${prep.javaPath}\n`);
    this.log(`Lanzando ${instance.name} (Minecraft ${instance.mcVersion})…`);
    const child = spawn(prep.javaPath, args, { cwd: prep.instanceDir, windowsHide: false });
    this.child = child;
    this.state = { running: true, instanceId: instance.id, pid: child.pid, phase: 'running' };
    this.store.updateInstance(instance.id, { lastPlayed: new Date().toISOString() });
    const onData = (d) => {
      const text = d.toString();
      logStream.write(text);
      text.split(/\r?\n/).filter(Boolean).slice(-20).forEach((line) => this.log(line));
    };
    child.stdout.on('data', onData); child.stderr.on('data', onData);
    child.on('error', (e) => {
      this.log(`Error al lanzar Java: ${e.message}`);
      this.child = null; this.state = { running: false, instanceId: '', pid: null, phase: 'idle' };
      this.emit('game:exit', { code: -1, error: e.message, logFile });
      logStream.end();
    });
    child.on('close', (code) => {
      this.child = null; this.state = { running: false, instanceId: '', pid: null, phase: 'idle' };
      this.log(code === 0 ? 'Minecraft se cerró correctamente.' : `Minecraft se cerró con código ${code}. Log: ${logFile}`);
      this.emit('game:exit', { code, logFile });
      logStream.end();
    });
    this.emit('game:started', { instanceId: instance.id, pid: child.pid });
    return { started: true, pid: child.pid, logFile };
  }
  stop() {
    if (!this.child) return { stopped: false };
    this.child.kill();
    return { stopped: true };
  }
  async repair(instance, settings) {
    const prep = await this.prepare(instance, settings);
    return { repaired: true, versionId: prep.versionId, javaPath: prep.javaPath };
  }
}
module.exports = { Launcher, buildArguments, libraryArtifacts, extractNatives };
