'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rulesAllow, replacePlaceholders, mavenPath, parseJavaVersion, splitArgs, compareSemver } = require('../src/main/services/util.cjs');
const { sanitizeSettingsPatch, DEFAULT_SETTINGS, Store, defaultModulesConfig } = require('../src/main/services/store.cjs');
const { buildArguments, libraryArtifacts } = require('../src/main/services/launch.cjs');
const { neoForgePrefix, parseMavenVersions } = require('../src/main/services/versions.cjs');
const { pickJava } = require('../src/main/services/java.cjs');

test('rules de Mojang: OS y features', () => {
  assert.equal(rulesAllow(undefined, { os: 'windows' }), true);
  assert.equal(rulesAllow([{ action: 'allow', os: { name: 'windows' } }], { os: 'windows' }), true);
  assert.equal(rulesAllow([{ action: 'allow', os: { name: 'windows' } }], { os: 'linux' }), false);
  assert.equal(rulesAllow([{ action: 'allow' }, { action: 'disallow', os: { name: 'osx' } }], { os: 'osx' }), false);
  assert.equal(rulesAllow([{ action: 'allow' }, { action: 'disallow', os: { name: 'osx' } }], { os: 'windows' }), true);
  assert.equal(rulesAllow([{ action: 'allow', features: { is_demo_user: true } }], { features: { is_demo_user: false } }), false);
});
test('placeholders y coordenadas Maven', () => {
  assert.equal(replacePlaceholders('--username ${auth_player_name} ${desconocido}', { auth_player_name: 'SoyHckrcitoo' }), '--username SoyHckrcitoo ${desconocido}');
  assert.equal(mavenPath('net.fabricmc:fabric-loader:0.16.9'), 'net/fabricmc/fabric-loader/0.16.9/fabric-loader-0.16.9.jar');
  assert.equal(mavenPath('org.lwjgl:lwjgl:3.3.3:natives-windows'), 'org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar');
});
test('parseo de java -version', () => {
  const a = parseJavaVersion('openjdk version "21.0.5" 2024-10-15\nOpenJDK Runtime Environment Temurin-21.0.5+11');
  assert.equal(a.major, 21); assert.equal(a.version, '21.0.5');
  const b = parseJavaVersion('java version "1.8.0_422"');
  assert.equal(b.major, 8);
  assert.equal(parseJavaVersion('basura'), null);
});
test('settings: saneado y clave CurseForge oculta', () => {
  const s = sanitizeSettingsPatch({ ramMb: 999999, perfMode: 'turbo', resolution: { w: 10, h: 99999, fullscreen: 1 }, hacker: 'x' }, { ...DEFAULT_SETTINGS });
  assert.equal(s.ramMb, 65536); assert.equal(s.perfMode, 'balanced');
  assert.equal(s.resolution.w, 640); assert.equal(s.resolution.fullscreen, true);
  assert.equal('hacker' in s, false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonclient-test-'));
  const store = new Store(dir);
  store.setSettings({ curseforgeApiKey: 'secreta123' });
  const pub = store.getSettings();
  assert.equal(pub.curseforgeApiKeySet, true);
  assert.equal('curseforgeApiKey' in pub, false);
  store.setSettings({ curseforgeApiKey: '' }); // vacío = no tocar
  assert.equal(store.getSettingsInternal().curseforgeApiKey, 'secreta123');
  store.setSettings({ aiProvider: 'local', aiApiKey: 'clave-ia' });
  assert.equal(store.getSettings().aiApiKeySet, true);
  assert.equal('aiApiKey' in store.getSettings(), false);
  assert.equal(store.getSettings().aiProvider, 'local');
  assert.equal(store.getInstance().id, store.getSettingsInternal().activeInstanceId);
  assert.throws(() => store.getInstance('no-existe'));
  fs.rmSync(dir, { recursive: true, force: true });
});
test('instancias: plantillas, CRUD y módulos por defecto', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonclient-test-'));
  const store = new Store(dir);
  assert.equal(store.listInstances().length, 8);
  const inst = store.createInstance({ name: 'Prueba', mcVersion: '1.21.4', loader: 'fabric' });
  const cfg = store.getModules(inst.id);
  assert.equal(cfg.modules.fps.enabled, true);
  assert.ok(Object.keys(cfg.modules).length >= 40);
  const copy = store.duplicateInstance(inst.id);
  assert.match(copy.name, /copia/);
  store.deleteInstance(copy.id);
  assert.throws(() => store.createInstance({ mcVersion: 'no-es-version' }));
  fs.rmSync(dir, { recursive: true, force: true });
});
test('argumentos de lanzamiento con placeholders oficiales', () => {
  const version = {
    arguments: {
      jvm: ['-Djava.library.path=${natives_directory}', '-cp', '${classpath}'],
      game: ['--username', '${auth_player_name}', '--accessToken', '${auth_access_token}', '--userType', '${user_type}'],
    },
  };
  const { jvm, game } = buildArguments(version, {
    placeholders: { natives_directory: 'C:/natives', classpath: 'a.jar;b.jar', auth_player_name: 'SoyHckrcitoo', auth_access_token: 'tok', user_type: 'msa' },
    classpath: 'a.jar;b.jar', nativesDir: 'C:/natives', ramMb: 4096, jvmArgs: '-Dfoo="a b"',
    resolution: { w: 1920, h: 1080, fullscreen: true }, perfMode: 'balanced',
  });
  assert.ok(jvm.includes('-Xmx4096M'));
  assert.ok(jvm.includes('-Dfoo=a b'));
  assert.deepEqual(game.slice(0, 6), ['--username', 'SoyHckrcitoo', '--accessToken', 'tok', '--userType', 'msa']);
  assert.ok(game.includes('--fullscreen'));
});
test('librerías: artifact, natives y Maven Fabric', () => {
  const ctx = { os: 'windows', arch: 'x64' };
  const lwjgl = libraryArtifacts({
    name: 'org.lwjgl:lwjgl:3.3.3',
    downloads: {
      artifact: { url: 'https://libraries.minecraft.net/x.jar', path: 'org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3.jar', sha1: 'a' },
      classifiers: { 'natives-windows': { url: 'https://libraries.minecraft.net/n.jar', path: 'org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar', sha1: 'b' } },
    },
    natives: { windows: 'natives-windows' },
  }, ctx);
  assert.equal(lwjgl.length, 2); assert.equal(lwjgl[1].kind, 'native');
  const fabric = libraryArtifacts({ name: 'net.fabricmc:fabric-loader:0.16.9', url: 'https://maven.fabricmc.net/' }, ctx);
  assert.equal(fabric[0].url, 'https://maven.fabricmc.net/net/fabricmc/fabric-loader/0.16.9/fabric-loader-0.16.9.jar');
});
test('NeoForge/Maven/Java pick/semver/args', () => {
  assert.equal(neoForgePrefix('1.21.4'), '21.4.');
  assert.equal(neoForgePrefix('1.21'), '21.0.');
  assert.deepEqual(parseMavenVersions('<version>1.0</version><version>2.0</version>'), ['1.0', '2.0']);
  const javas = [{ path: 'a', major: 21 }, { path: 'b', major: 17 }, { path: 'c', major: 8 }];
  assert.equal(pickJava(javas, 17).path, 'b');
  assert.equal(pickJava(javas, 21).path, 'a');
  assert.ok(compareSemver('0.2.0', '0.1.9') > 0);
  assert.deepEqual(splitArgs('-Xmx4G -Dname="a b"'), ['-Xmx4G', '-Dname=a b']);
  assert.ok(defaultModulesConfig().modules.freelook);
});
