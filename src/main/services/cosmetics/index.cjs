'use strict';
/**
 * Moon Cosmetics + Moon AI Studio — registro IPC (cosmetics:*).
 * Contrato: docs/IPC-CONTRACT.md, sección Moon Cosmetics. Todo gratis:
 * no hay pagos, suscripciones, monedas, lootboxes ni publicidad.
 *
 * Asunciones sobre el core (defensivas, documentadas):
 * - handle(channel, fn) envuelve {ok,data} / {ok:false,error}.
 * - getSettings() devuelve settings internos (aiApiKey solo vive en main).
 * - getInstance() sin id devuelve la instancia activa o null; también se
 *   acepta getInstance(id). Si lanza o devuelve null, equipar sigue
 *   guardando en el inventario y simplemente no escribe en ninguna
 *   instancia.
 * - instanceDir(id) devuelve la ruta absoluta de la instancia.
 * - dataDir es la raíz de datos; inventario en
 *   <dataDir>/cosmetics-inventory.json y texturas generadas en
 *   <dataDir>/cosmetics-assets/<id>.png.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { CATALOG, RARITIES, catalogItem, iconDataUri } = require('./catalog.cjs');
const { TYPES, generateLocal, generateExternal } = require('./generator.cjs');
const { validateTexture } = require('./png.cjs');
const { moderateItemText, normalize } = require('./moderation.cjs');

class CosmeticsError extends Error {
  constructor(message, code) { super(message); this.code = code || 'COSMETICS'; }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function registerCosmetics(ctx = {}) {
  const { handle, getSettings, getInstance, instanceDir, dataDir, emit } = ctx;
  if (typeof handle !== 'function') throw new Error('registerCosmetics necesita handle(channel, fn).');
  if (!dataDir) throw new Error('registerCosmetics necesita dataDir.');
  const notify = typeof emit === 'function' ? emit : () => {};
  const inventoryFile = path.join(dataDir, 'cosmetics-inventory.json');
  const assetsDir = path.join(dataDir, 'cosmetics-assets');

  function defaultInventory() {
    return {
      unlocked: CATALOG.filter((i) => i.unlock.type === 'free').map((i) => i.id),
      equipped: {}, equippedOptions: {}, favorites: [], presets: [],
      history: [], badges: [], customItems: [],
    };
  }
  function loadInventory() {
    const saved = readJson(inventoryFile, null);
    const inv = { ...defaultInventory(), ...(saved && typeof saved === 'object' ? saved : {}) };
    // Los cosméticos gratuitos nuevos del catálogo se desbloquean solos.
    for (const item of CATALOG) {
      if (item.unlock.type === 'free' && !inv.unlocked.includes(item.id)) inv.unlocked.push(item.id);
    }
    return inv;
  }
  function saveInventory(inv) { writeJsonAtomic(inventoryFile, inv); }
  function pushHistory(inv, action, itemId) {
    inv.history.unshift({ action, itemId, at: new Date().toISOString() });
    inv.history = inv.history.slice(0, 100);
  }
  function findItem(inv, itemId) {
    return catalogItem(itemId) || inv.customItems.find((i) => i.id === itemId) || null;
  }
  function texturePath(itemId) {
    const safe = String(itemId).replace(/[^a-z0-9-]/gi, '');
    return path.join(assetsDir, `${safe}.png`);
  }
  function withPreview(item) {
    const out = { ...item };
    const file = texturePath(item.id);
    if (fs.existsSync(file)) {
      const buf = fs.readFileSync(file);
      out.texture = {
        width: item.definition && item.definition.texture ? item.definition.texture.width : null,
        height: item.definition && item.definition.texture ? item.definition.texture.height : null,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        dataUri: `data:image/png;base64,${buf.toString('base64')}`,
      };
    }
    return out;
  }

  function resolveInstanceDir(payload = {}) {
    try {
      let instance = null;
      if (payload.instanceId && typeof getInstance === 'function') instance = getInstance(payload.instanceId);
      if (!instance && typeof getInstance === 'function') {
        try { instance = getInstance(); } catch { instance = null; }
      }
      const id = payload.instanceId || (instance && instance.id);
      if (id && typeof instanceDir === 'function') return instanceDir(id);
      if (instance && instance.dir) return instance.dir;
      if (instance && instance.path) return instance.path;
    } catch { /* equipar no debe fallar por no resolver la instancia */ }
    return null;
  }

  function writeInstanceConfig(inv, payload = {}) {
    const dir = resolveInstanceDir(payload);
    if (!dir) return null;
    const equipped = {};
    for (const [slot, itemId] of Object.entries(inv.equipped)) {
      const item = findItem(inv, itemId);
      if (item) {
        equipped[slot] = {
          itemId, name: item.name, category: item.category,
          definition: item.definition, colors: item.colors,
          options: inv.equippedOptions[slot] || {},
          textureFile: fs.existsSync(texturePath(itemId)) ? `cosmetics/${itemId}.png` : null,
        };
        if (equipped[slot].textureFile) {
          const dest = path.join(dir, 'config', 'cosmetics', `${itemId}.png`);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(texturePath(itemId), dest);
        }
      }
    }
    const file = path.join(dir, 'config', 'moonclient-cosmetics.json');
    writeJsonAtomic(file, {
      version: 1, updatedAt: new Date().toISOString(), equipped,
      badges: inv.badges,
      visibility: 'Solo lo ven otros jugadores con MoonClient sincronizado; no es visible para todo el servidor.',
    });
    return file;
  }

  // ---------------------------------------------------------- catálogo
  handle('cosmetics:catalog', async (p = {}) => {
    const query = normalize(p.query || '');
    const items = CATALOG.filter((item) => {
      if (p.category && item.category !== p.category) return false;
      if (p.rarity && item.rarity !== p.rarity) return false;
      if (query && !normalize(`${item.name} ${item.description} ${item.category}`).includes(query)) return false;
      return true;
    });
    return { items, total: items.length, rarities: RARITIES };
  });

  handle('cosmetics:inventory', async () => {
    const inv = loadInventory();
    const { customItems, ...rest } = inv;
    return { ...rest, customCount: customItems.length };
  });

  handle('cosmetics:badges', async () => {
    const inv = loadInventory();
    return {
      catalog: CATALOG.filter((i) => i.category === 'badge'),
      assigned: inv.badges,
      note: 'Los badges especiales los asigna el equipo/servidor; no se pueden falsificar desde el cliente ni comprar.',
    };
  });

  // ---------------------------------------------------------- equipar
  handle('cosmetics:equip', async (p = {}) => {
    if (!p.itemId) throw new CosmeticsError('Elige un cosmético para equipar.', 'SIN_ITEM');
    const inv = loadInventory();
    const item = findItem(inv, p.itemId);
    if (!item) throw new CosmeticsError(`No existe el cosmético «${p.itemId}».`, 'NO_EXISTE');
    if (!inv.unlocked.includes(item.id)) {
      throw new CosmeticsError(
        `«${item.name}» aún no está desbloqueado: ${item.unlock.label}. Nunca se desbloquea pagando.`,
        'BLOQUEADO',
      );
    }
    inv.equipped[item.slot] = item.id;
    if (p.options && typeof p.options === 'object') inv.equippedOptions[item.slot] = { ...p.options };
    pushHistory(inv, 'equip', item.id);
    saveInventory(inv);
    const configFile = writeInstanceConfig(inv, p);
    notify('cosmetics:changed', { equipped: inv.equipped });
    return { equipped: inv.equipped, item: withPreview(item), instanceConfig: configFile };
  });

  handle('cosmetics:unequip', async (p = {}) => {
    if (!p.slot) throw new CosmeticsError('Falta el hueco (slot) a desequipar.', 'SIN_SLOT');
    const inv = loadInventory();
    const removed = inv.equipped[p.slot] || null;
    delete inv.equipped[p.slot];
    delete inv.equippedOptions[p.slot];
    if (removed) pushHistory(inv, 'unequip', removed);
    saveInventory(inv);
    const configFile = writeInstanceConfig(inv, p);
    notify('cosmetics:changed', { equipped: inv.equipped });
    return { equipped: inv.equipped, removed, instanceConfig: configFile };
  });

  handle('cosmetics:favorite', async (p = {}) => {
    const inv = loadInventory();
    if (!findItem(inv, p.itemId)) throw new CosmeticsError(`No existe el cosmético «${p.itemId}».`, 'NO_EXISTE');
    const isFavorite = inv.favorites.includes(p.itemId);
    inv.favorites = isFavorite
      ? inv.favorites.filter((id) => id !== p.itemId)
      : [...inv.favorites, p.itemId];
    saveInventory(inv);
    return { favorites: inv.favorites, favorite: !isFavorite };
  });

  handle('cosmetics:presetSave', async (p = {}) => {
    const name = String(p.name || '').trim().slice(0, 60);
    if (!name) throw new CosmeticsError('Ponle un nombre al conjunto.', 'SIN_NOMBRE');
    const inv = loadInventory();
    const preset = {
      id: `preset-${crypto.randomUUID().slice(0, 8)}`, name,
      equipped: { ...inv.equipped }, equippedOptions: { ...inv.equippedOptions },
      createdAt: new Date().toISOString(),
    };
    inv.presets.push(preset);
    saveInventory(inv);
    return { preset, presets: inv.presets };
  });

  handle('cosmetics:presetApply', async (p = {}) => {
    const inv = loadInventory();
    const preset = inv.presets.find((x) => x.id === p.id);
    if (!preset) throw new CosmeticsError('Ese conjunto no existe.', 'NO_EXISTE');
    // Solo se aplica lo que sigue desbloqueado; lo demás se avisa, no se finge.
    const skipped = [];
    inv.equipped = {};
    for (const [slot, itemId] of Object.entries(preset.equipped || {})) {
      if (inv.unlocked.includes(itemId) && findItem(inv, itemId)) inv.equipped[slot] = itemId;
      else skipped.push(itemId);
    }
    inv.equippedOptions = { ...(preset.equippedOptions || {}) };
    pushHistory(inv, 'preset-apply', preset.id);
    saveInventory(inv);
    const configFile = writeInstanceConfig(inv, p);
    notify('cosmetics:changed', { equipped: inv.equipped });
    return { equipped: inv.equipped, skipped, instanceConfig: configFile };
  });

  handle('cosmetics:presetDelete', async (p = {}) => {
    const inv = loadInventory();
    const before = inv.presets.length;
    inv.presets = inv.presets.filter((x) => x.id !== p.id);
    if (inv.presets.length === before) throw new CosmeticsError('Ese conjunto no existe.', 'NO_EXISTE');
    saveInventory(inv);
    return { presets: inv.presets };
  });

  // ---------------------------------------------------------- Moon AI Studio
  handle('cosmetics:aiGenerate', async (p = {}) => {
    const prompt = String(p.prompt || '').trim();
    if (!prompt) throw new CosmeticsError('Describe el cosmético que quieres crear.', 'SIN_PROMPT');
    const options = p.options && typeof p.options === 'object' ? p.options : {};
    const settings = typeof getSettings === 'function' ? (getSettings() || {}) : {};
    const wantsExternal = options.engine === 'external-ai' || options.engine === 'external';
    const wantsLocal = options.engine === 'local-procedural' || options.engine === 'local';
    let generated;
    if (wantsExternal || (!wantsLocal && settings.aiApiKey)) {
      generated = await generateExternal({ prompt, type: p.type, options, settings, fetchImpl: ctx.fetchImpl });
    } else {
      generated = generateLocal({ prompt, type: p.type, options });
    }
    const { item, texturePng } = generated;
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(texturePath(item.id), texturePng);
    const inv = loadInventory();
    inv.customItems = [item, ...inv.customItems.filter((i) => i.id !== item.id)];
    if (!inv.unlocked.includes(item.id)) inv.unlocked.push(item.id);
    pushHistory(inv, 'ai-generate', item.id);
    saveInventory(inv);
    notify('cosmetics:changed', { generated: item.id });
    return {
      item: withPreview(item),
      engine: item.engine,
      note: item.engine === 'local-procedural'
        ? 'Generación local procedural gratuita (sin IA externa). Si pones tu clave de IA en Ajustes, Moon AI Studio puede usar tu proveedor.'
        : 'Generado con tu proveedor de IA externo y convertido a textura utilizable.',
    };
  });

  handle('cosmetics:aiEdit', async (p = {}) => {
    const inv = loadInventory();
    const existing = inv.customItems.find((i) => i.id === p.itemId);
    if (!existing) {
      throw new CosmeticsError('Solo se pueden editar cosméticos generados o importados en Moon AI Studio.', 'NO_EDITABLE');
    }
    const options = { ...(existing.options || {}), ...(p.options || {}) };
    const settings = typeof getSettings === 'function' ? (getSettings() || {}) : {};
    const { item, texturePng } = existing.engine === 'external-ai' && settings.aiApiKey && options.engine !== 'local'
      ? await generateExternal({ prompt: existing.prompt, type: existing.type, options, settings, fetchImpl: ctx.fetchImpl })
      : generateLocal({ prompt: existing.prompt, type: existing.type, options });
    item.id = existing.id;
    item.createdAt = existing.createdAt;
    item.version = (existing.version || 1) + 1;
    item.updatedAt = new Date().toISOString();
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(texturePath(item.id), texturePng);
    inv.customItems = inv.customItems.map((i) => (i.id === item.id ? item : i));
    pushHistory(inv, 'ai-edit', item.id);
    saveInventory(inv);
    if (Object.values(inv.equipped).includes(item.id)) writeInstanceConfig(inv, p);
    notify('cosmetics:changed', { edited: item.id });
    return { item: withPreview(item), engine: item.engine };
  });

  // ---------------------------------------------------------- compartir
  handle('cosmetics:export', async (p = {}) => {
    if (!p.filePath) throw new CosmeticsError('Elige dónde guardar el archivo .mooncosmetic.', 'SIN_RUTA');
    const inv = loadInventory();
    const item = findItem(inv, p.itemId);
    if (!item) throw new CosmeticsError(`No existe el cosmético «${p.itemId}».`, 'NO_EXISTE');
    let textureBase64 = null;
    const file = texturePath(item.id);
    if (fs.existsSync(file)) textureBase64 = fs.readFileSync(file).toString('base64');
    else if (item.definition && item.definition.texture && item.definition.texture.seed) {
      // Cosmético del catálogo: se genera su textura procedural al exportar.
      const { generateLocal: gen } = require('./generator.cjs');
      const type = Object.keys(TYPES).find((t) => TYPES[t].category === item.category) || 'cape';
      textureBase64 = gen({ prompt: item.name, type, options: { colors: item.colors } }).texturePng.toString('base64');
    }
    const payload = {
      format: 'mooncosmetic', version: 1, exportedAt: new Date().toISOString(),
      item: { ...item, icon: undefined }, textureBase64,
    };
    writeJsonAtomic(path.resolve(p.filePath), payload);
    return { filePath: path.resolve(p.filePath), itemId: item.id };
  });

  handle('cosmetics:import', async (p = {}) => {
    if (!p.filePath) throw new CosmeticsError('Elige un archivo .mooncosmetic para importar.', 'SIN_RUTA');
    const resolved = path.resolve(p.filePath);
    let payload;
    try {
      payload = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    } catch {
      throw new CosmeticsError('Ese archivo no es un .mooncosmetic válido (JSON ilegible).', 'IMPORT_INVALIDO');
    }
    if (!payload || payload.format !== 'mooncosmetic' || !payload.item || typeof payload.item !== 'object') {
      throw new CosmeticsError('Ese archivo no es un .mooncosmetic válido.', 'IMPORT_INVALIDO');
    }
    const raw = payload.item;
    // Nada de rutas ni ids oficiales: un importado nunca puede hacerse pasar
    // por badge del equipo ni escribir fuera de la carpeta de assets.
    const name = String(raw.name || '').trim().slice(0, 60);
    if (!name) throw new CosmeticsError('El cosmético importado no tiene nombre.', 'IMPORT_INVALIDO');
    moderateItemText({ name, description: raw.description, prompt: raw.prompt });
    const type = TYPES[raw.type] ? raw.type
      : Object.keys(TYPES).find((t) => TYPES[t].category === raw.category);
    if (!type) throw new CosmeticsError('El cosmético importado tiene un tipo desconocido.', 'IMPORT_INVALIDO');
    const meta = TYPES[type];
    if (!payload.textureBase64 || typeof payload.textureBase64 !== 'string') {
      throw new CosmeticsError('El cosmético importado no trae textura.', 'IMPORT_INVALIDO');
    }
    const texturePng = Buffer.from(payload.textureBase64, 'base64');
    validateTexture(texturePng, { width: meta.width, height: meta.height });
    const colors = Array.isArray(raw.colors)
      ? raw.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 4)
      : [];
    const rarity = RARITIES[raw.rarity] && raw.rarity !== 'Exclusive' ? raw.rarity : 'Rare';
    const id = `custom-import-${crypto.createHash('sha256').update(texturePng).update(name).digest('hex').slice(0, 12)}`;
    const item = {
      id, name, category: meta.category, slot: meta.slot, type,
      rarity, rarityColor: RARITIES[rarity],
      description: String(raw.description || 'Cosmético compartido por la comunidad.').slice(0, 240),
      colors: colors.length ? colors : ['#7cc4ff', '#ffffff'],
      free: true, unlock: { type: 'free', label: 'Gratis: compartido por la comunidad' },
      definition: raw.definition && typeof raw.definition === 'object'
        ? raw.definition
        : { kind: 'cape', texture: { width: meta.width, height: meta.height } },
      source: 'imported', engine: raw.engine === 'external-ai' ? 'external-ai' : 'local-procedural',
      prompt: String(raw.prompt || '').slice(0, 300),
      options: raw.options && typeof raw.options === 'object' ? raw.options : {},
      version: 1, createdAt: new Date().toISOString(),
    };
    item.icon = iconDataUri(item);
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(texturePath(item.id), texturePng);
    const inv = loadInventory();
    inv.customItems = [item, ...inv.customItems.filter((i) => i.id !== item.id)];
    if (!inv.unlocked.includes(item.id)) inv.unlocked.push(item.id);
    pushHistory(inv, 'import', item.id);
    saveInventory(inv);
    notify('cosmetics:changed', { imported: item.id });
    return { item: withPreview(item) };
  });

  handle('cosmetics:gallery', async (p = {}) => {
    const inv = loadInventory();
    const query = normalize(p.query || '');
    let items = inv.customItems.map(withPreview);
    if (p.category) items = items.filter((i) => i.category === p.category);
    if (p.favoritesOnly) items = items.filter((i) => inv.favorites.includes(i.id));
    if (query) items = items.filter((i) => normalize(`${i.name} ${i.description} ${i.prompt || ''}`).includes(query));
    if (p.sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name));
    return {
      items, total: items.length,
      note: 'Galería local (tus creaciones e importados). La galería pública con valoraciones y reportes requiere el backend de cuentas, aún pendiente de desplegar; mientras tanto se comparte con archivos .mooncosmetic.',
    };
  });

  return { inventoryFile, assetsDir };
}

module.exports = { registerCosmetics, CosmeticsError };
