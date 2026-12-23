'use strict';
/**
 * Moon AI Studio — generación de cosméticos utilizables.
 *
 * Dos motores, etiquetados honestamente en el resultado (`engine`):
 * 1. `local-procedural`: generador local determinista (semilla = hash del
 *    prompt) que interpreta tipo/tema/colores y pinta una textura PNG real
 *    pixel a pixel + definición JSON (modelo/partículas/animación). Es
 *    generación procedural, NO un modelo de IA, y así se dice en la UI/docs.
 * 2. `external-ai`: solo si el usuario pone su clave en Ajustes
 *    (settings.aiApiKey, proveedor compatible con OpenAI Images). Se llama
 *    de verdad, se decodifica el PNG, se redimensiona a la textura del tipo
 *    y se valida. Sin clave no hay IA externa ni se promete ilimitada:
 *    generar imágenes con IA cuesta cómputo y MoonClient es gratis.
 */
const crypto = require('node:crypto');
const { encodePng, decodePng, resizeRgba, validateTexture } = require('./png.cjs');
const { moderatePrompt, normalize } = require('./moderation.cjs');
const { RARITIES, iconDataUri } = require('./catalog.cjs');

const TYPES = {
  cape: { category: 'capa', slot: 'cape', width: 64, height: 32, label: 'Capa' },
  hat: { category: 'sombrero', slot: 'hat', width: 64, height: 64, label: 'Sombrero' },
  mask: { category: 'mascara', slot: 'mask', width: 64, height: 64, label: 'Máscara' },
  wings: { category: 'alas', slot: 'wings', width: 64, height: 32, label: 'Alas' },
  backpack: { category: 'mochila', slot: 'backpack', width: 64, height: 64, label: 'Mochila' },
  accessory: { category: 'accesorio', slot: 'accessory', width: 64, height: 64, label: 'Accesorio' },
  pet: { category: 'mascota', slot: 'pet', width: 64, height: 64, label: 'Mascota' },
  aura: { category: 'aura', slot: 'aura', width: 32, height: 32, label: 'Aura' },
  particles: { category: 'efecto', slot: 'effect_walk', width: 32, height: 32, label: 'Partículas' },
  movement: { category: 'efecto', slot: 'effect_walk', width: 32, height: 32, label: 'Efecto de movimiento' },
  emote: { category: 'emote', slot: 'emote', width: 64, height: 64, label: 'Emote' },
  texture: { category: 'textura', slot: 'cape', width: 64, height: 64, label: 'Textura' },
  badge: { category: 'badge', slot: 'badge', width: 64, height: 64, label: 'Badge' },
};

const TYPE_ALIASES = {
  capa: 'cape', cape: 'cape', sombrero: 'hat', hat: 'hat', gorra: 'hat', corona: 'hat',
  mascara: 'mask', mask: 'mask', alas: 'wings', wings: 'wings', mochila: 'backpack',
  backpack: 'backpack', accesorio: 'accessory', accessory: 'accessory', mascota: 'pet',
  pet: 'pet', aura: 'aura', particulas: 'particles', particles: 'particles',
  movimiento: 'movement', movement: 'movement', estela: 'movement', emote: 'emote',
  animacion: 'emote', baile: 'emote', textura: 'texture', texture: 'texture',
  badge: 'badge', insignia: 'badge',
};

const COLOR_WORDS = {
  azul: '#2e7bff', blue: '#2e7bff', celeste: '#7cc4ff', morado: '#9d7bff', purple: '#9d7bff',
  violeta: '#8a5cff', rosa: '#ff5d8f', pink: '#ff5d8f', rojo: '#e63b2e', red: '#e63b2e',
  verde: '#3ecf6e', green: '#3ecf6e', dorado: '#ffd23e', oro: '#ffd23e', gold: '#ffd23e',
  plateado: '#c8d2de', silver: '#c8d2de', negro: '#14141c', black: '#14141c',
  blanco: '#f4f7ff', white: '#f4f7ff', naranja: '#ff7a2e', orange: '#ff7a2e',
  cian: '#2ee6ff', cyan: '#2ee6ff', turquesa: '#2ee6c8', amarillo: '#ffe45e', yellow: '#ffe45e',
  gris: '#8a93a3', gray: '#8a93a3', marron: '#8a6a42', brown: '#8a6a42',
};

const THEMES = [
  { key: 'galaxy', words: ['galaxia', 'galactica', 'galactico', 'galaxy', 'nebulosa', 'cosmica', 'cosmico', 'cosmos', 'universo'], pattern: 'galaxy', colors: ['#1b1040', '#9d7bff', '#ffffff'], particle: 'minecraft:portal' },
  { key: 'stars', words: ['estrellas', 'estrella', 'stars', 'star', 'luna', 'lunar', 'moon', 'noche'], pattern: 'stars', colors: ['#101a33', '#7cc4ff', '#ffffff'], particle: 'minecraft:end_rod' },
  { key: 'fire', words: ['fuego', 'fire', 'llamas', 'flames', 'lava', 'infierno'], pattern: 'flames', colors: ['#2a0e08', '#ff7a2e', '#ffd23e'], particle: 'minecraft:flame' },
  { key: 'ice', words: ['hielo', 'ice', 'nieve', 'snow', 'invierno', 'cristal'], pattern: 'ice', colors: ['#0e2a3a', '#7cc4ff', '#ffffff'], particle: 'minecraft:snowflake' },
  { key: 'electric', words: ['electricidad', 'electrica', 'electrico', 'electric', 'rayos', 'rayo', 'lightning', 'energia', 'energy'], pattern: 'lightning', colors: ['#0a1430', '#2e7bff', '#ffe45e'], particle: 'minecraft:electric_spark' },
  { key: 'neon', words: ['neon', 'cyberpunk', 'futurista', 'futuristic', 'cyber', 'robot', 'robotica', 'robotico', 'mecanica', 'mecanico'], pattern: 'circuit', colors: ['#0a0a12', '#ff4dd8', '#2ee6ff'], particle: 'minecraft:glow' },
  { key: 'smoke', words: ['humo', 'smoke', 'sombra', 'shadow', 'oscura', 'oscuro'], pattern: 'smoke', colors: ['#14141c', '#4a505c', '#8a93a3'], particle: 'minecraft:smoke' },
  { key: 'dragon', words: ['dragon', 'escamas', 'scales'], pattern: 'scales', colors: ['#241533', '#9d7bff', '#ff5d8f'], particle: 'minecraft:dragon_breath' },
  { key: 'nature', words: ['bosque', 'forest', 'hojas', 'leaves', 'naturaleza', 'nature', 'flores'], pattern: 'leaves', colors: ['#14301c', '#3ecf6e', '#d8ffb0'], particle: 'minecraft:happy_villager' },
  { key: 'gold', words: ['real', 'royal', 'lujo', 'luxury', 'corona'], pattern: 'rings', colors: ['#2a1e08', '#ffd23e', '#ffffff'], particle: 'minecraft:totem_of_undying' },
];

function seedFrom(text) {
  return crypto.createHash('sha256').update(text).digest();
}
function rngFrom(seedBuf) {
  let state = seedBuf.readUInt32LE(0) || 1;
  return () => {
    state |= 0; state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}
function mix(a, b, t) { return a.map((v, i) => v + (b[i] - v) * t); }

function parsePrompt(prompt, requestedType, options = {}) {
  const text = normalize(prompt);
  const words = text.split(' ');
  let type = TYPE_ALIASES[normalize(requestedType || '')] || (TYPES[requestedType] ? requestedType : null);
  if (!type) {
    for (const word of words) if (TYPE_ALIASES[word]) { type = TYPE_ALIASES[word]; break; }
  }
  type = type || 'cape';
  const theme = THEMES.find((t) => t.words.some((w) => words.includes(w))) || THEMES[1];
  const foundColors = [];
  for (const word of words) {
    if (COLOR_WORDS[word] && !foundColors.includes(COLOR_WORDS[word])) foundColors.push(COLOR_WORDS[word]);
  }
  let colors = [...theme.colors];
  if (foundColors.length === 1) colors = [colors[0], foundColors[0], '#ffffff'];
  else if (foundColors.length >= 2) colors = [foundColors[0], foundColors[1], foundColors[2] || '#ffffff'];
  if (options.color && hexToRgb(options.color)) colors[1] = rgbToHex(hexToRgb(options.color));
  if (Array.isArray(options.colors)) {
    const valid = options.colors.filter((c) => hexToRgb(c)).map((c) => rgbToHex(hexToRgb(c)));
    if (valid.length) colors = [valid[0], valid[1] || colors[1], valid[2] || '#ffffff'];
  }
  const animated = /animad|animated|movimiento|brillante|glow/.test(text) || type === 'aura';
  return { type, theme, colors, animated, words };
}

function paintTexture({ width, height, seed, colors, pattern, options = {} }) {
  const rng = rngFrom(seed);
  const pixels = new Uint8Array(width * height * 4);
  const [c0, c1, c2] = colors.map(hexToRgb);
  const intensity = Math.max(0.1, Math.min(2, Number(options.intensity ?? 1)));
  const alphaScale = Math.max(0.05, Math.min(1, 1 - Number(options.transparency ?? 0)));
  const scale = Math.max(0.4, Math.min(2.5, Number(options.scale ?? 1)));
  const rotation = (Number(options.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rotation); const sin = Math.sin(rotation);

  // Puntos/elementos del patrón, deterministas por semilla.
  const starCount = Math.round(width * height * 0.035 * intensity * scale);
  const stars = Array.from({ length: starCount }, () => ({ x: rng(), y: rng(), r: rng() < 0.12 ? 1.6 : 0.8, tw: rng() }));
  const blobs = Array.from({ length: Math.round(14 * intensity) }, () => ({ x: rng(), y: rng(), r: 0.1 + rng() * 0.22 }));
  const bolts = Array.from({ length: 4 }, () => {
    let x = rng(); const points = [];
    for (let i = 0; i <= 8; i++) { points.push([x, i / 8]); x += (rng() - 0.5) * 0.16; }
    return points;
  });

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let u = x / width; let v = y / height;
      if (rotation) {
        const du = u - 0.5; const dv = v - 0.5;
        u = 0.5 + du * cos - dv * sin;
        v = 0.5 + du * sin + dv * cos;
      }
      // Fondo: degradado vertical sobrio entre color base y acento oscuro.
      let rgb = mix(c0, mix(c0, c1, 0.35), v);
      const noise = (rng() - 0.5) * 10;
      rgb = rgb.map((n) => n + noise);

      if (pattern === 'galaxy' || pattern === 'stars') {
        // Banda de nebulosa diagonal + estrellas.
        const band = Math.exp(-Math.pow((v - (0.25 + u * 0.5)) * 3.2, 2));
        rgb = mix(rgb, c1, band * 0.45 * intensity);
        for (const s of stars) {
          const d = Math.hypot((u - s.x) * width, (v - s.y) * height);
          if (d < s.r) rgb = mix(rgb, c2, 0.65 + s.tw * 0.35);
        }
        if (pattern === 'stars' && Math.hypot(u - 0.72, (v - 0.3) * (height / width)) < 0.13
          && Math.hypot(u - 0.78, (v - 0.26) * (height / width)) >= 0.11) rgb = mix(rgb, c2, 0.9);
      } else if (pattern === 'flames') {
        const flame = Math.sin(u * 28 * scale + Math.sin(v * 9) * 2) * 0.5 + 0.5;
        const heightAt = 0.35 + flame * 0.45;
        if (v > 1 - heightAt) rgb = mix(rgb, v > 0.82 ? c2 : c1, Math.min(1, (v - (1 - heightAt)) * 3) * intensity);
      } else if (pattern === 'lightning') {
        for (const bolt of bolts) {
          for (let i = 0; i < bolt.length - 1; i++) {
            const [x1, y1] = bolt[i]; const [x2, y2] = bolt[i + 1];
            const t = Math.max(0, Math.min(1, ((u - x1) * (x2 - x1) + (v - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2 || 1)));
            const d = Math.hypot(u - (x1 + t * (x2 - x1)), v - (y1 + t * (y2 - y1)));
            if (d < 0.012 * scale) rgb = mix(rgb, c2, 0.95);
            else if (d < 0.035 * scale) rgb = mix(rgb, c1, 0.55 * intensity);
          }
        }
      } else if (pattern === 'circuit') {
        const gx = Math.abs(((u * 8 * scale) % 1) - 0.5);
        const gy = Math.abs(((v * 8 * scale) % 1) - 0.5);
        if (gx > 0.46 || gy > 0.46) rgb = mix(rgb, c1, 0.5 * intensity);
        if (gx > 0.42 && gy > 0.42) rgb = mix(rgb, c2, 0.9);
      } else if (pattern === 'smoke') {
        for (const b of blobs) {
          const d = Math.hypot(u - b.x, v - b.y);
          if (d < b.r) rgb = mix(rgb, c1, (1 - d / b.r) * 0.5 * intensity);
        }
      } else if (pattern === 'ice') {
        const shard = Math.abs(Math.sin((u + v) * 14 * scale)) ;
        if (shard > 0.92) rgb = mix(rgb, c2, 0.8);
        else if (shard > 0.8) rgb = mix(rgb, c1, 0.4 * intensity);
        for (const s of stars.slice(0, Math.round(starCount / 3))) {
          if (Math.hypot((u - s.x) * width, (v - s.y) * height) < 1) rgb = mix(rgb, c2, 0.8);
        }
      } else if (pattern === 'scales') {
        const row = Math.floor(v * 10 * scale);
        const col = Math.floor((u + (row % 2) * 0.05) * 10 * scale);
        const edge = ((u * 10 * scale + (row % 2) * 0.5) % 1);
        rgb = mix(rgb, c1, ((row + col) % 2 ? 0.28 : 0.1) * intensity);
        if (edge < 0.08 || (v * 10 * scale) % 1 < 0.1) rgb = mix(rgb, c2, 0.45);
      } else if (pattern === 'leaves') {
        for (const b of blobs) {
          const d = Math.hypot((u - b.x) * 1.4, v - b.y);
          if (d < b.r * 0.55) rgb = mix(rgb, c1, 0.55 * intensity);
        }
        for (const s of stars.slice(0, Math.round(starCount / 4))) {
          if (Math.hypot((u - s.x) * width, (v - s.y) * height) < 1.2) rgb = mix(rgb, c2, 0.7);
        }
      } else if (pattern === 'rings') {
        const d = Math.hypot(u - 0.5, (v - 0.5) * (height / width));
        if (Math.abs(d - 0.3) < 0.025 || Math.abs(d - 0.18) < 0.018) rgb = mix(rgb, c1, 0.9);
        if (d < 0.07) rgb = mix(rgb, c2, 0.9);
      } else {
        for (const s of stars) {
          if (Math.hypot((u - s.x) * width, (v - s.y) * height) < s.r) rgb = mix(rgb, c2, 0.8);
        }
      }

      // Borde sutil para que la textura se lea como pieza, no como ruido.
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) rgb = mix(rgb, c1, 0.35);
      const i = (y * width + x) * 4;
      pixels[i] = Math.max(0, Math.min(255, rgb[0]));
      pixels[i + 1] = Math.max(0, Math.min(255, rgb[1]));
      pixels[i + 2] = Math.max(0, Math.min(255, rgb[2]));
      pixels[i + 3] = Math.round(255 * alphaScale);
    }
  }
  return pixels;
}

function definitionFor(type, parsed, options = {}) {
  const speed = Math.max(0.1, Math.min(3, Number(options.speed ?? 1)));
  const intensity = Math.max(0.1, Math.min(2, Number(options.intensity ?? 1)));
  const scale = Math.max(0.4, Math.min(2.5, Number(options.scale ?? 1)));
  const common = {
    scale,
    rotation: Number(options.rotation ?? 0),
    position: options.position && typeof options.position === 'object'
      ? { x: Number(options.position.x ?? 0), y: Number(options.position.y ?? 0), z: Number(options.position.z ?? 0) }
      : { x: 0, y: 0, z: 0 },
    transparency: Math.max(0, Math.min(0.95, Number(options.transparency ?? 0))),
    material: typeof options.material === 'string' ? options.material.slice(0, 40) : 'mate',
    lighting: Math.max(0, Math.min(2, Number(options.lighting ?? 1))),
    animated: parsed.animated,
    animationSpeed: speed,
  };
  const meta = TYPES[type];
  const texture = { width: meta.width, height: meta.height, pattern: parsed.theme.pattern };
  switch (type) {
    case 'cape': case 'texture':
      return { kind: 'cape', texture, frames: parsed.animated ? 8 : 1, frameMs: parsed.animated ? Math.round(120 / speed) : 0, ...common };
    case 'aura': case 'particles': case 'movement':
      return {
        kind: 'particles', texture, particle: parsed.theme.particle,
        shape: type === 'aura' ? 'orbit' : 'trail',
        count: Math.round((type === 'aura' ? 36 : 10) * intensity),
        radius: 1.0 * scale, speed: 0.03 * speed,
        trigger: type === 'aura' ? 'always' : 'walk', ...common,
      };
    case 'emote': {
      const words = parsed.words.join(' ');
      const wave = /salud|wave|hola/.test(words);
      const spin = /gir|spin|vuelta/.test(words);
      const amp = 60 + intensity * 40;
      const keyframes = spin
        ? [{ t: 0, pose: { body: [0, 0, 0], leftArm: [0, 0, -80], rightArm: [0, 0, 80] } },
           { t: 0.5, pose: { body: [0, 180, 0], leftArm: [0, 0, -80], rightArm: [0, 0, 80] } },
           { t: 1, pose: { body: [0, 360, 0], leftArm: [0, 0, -80], rightArm: [0, 0, 80] } }]
        : wave
          ? [{ t: 0, pose: { rightArm: [0, 0, 0] } },
             { t: 0.3, pose: { rightArm: [-150, 0, -25] } },
             { t: 0.55, pose: { rightArm: [-150, 0, 25] } },
             { t: 0.8, pose: { rightArm: [-150, 0, -25] } },
             { t: 1, pose: { rightArm: [0, 0, 0] } }]
          : [{ t: 0, pose: { body: [0, -amp / 4, 6], leftArm: [-amp - 60, 0, -30], rightArm: [-40, 0, 30], rootY: 0 } },
             { t: 0.25, pose: { body: [0, 0, 0], leftArm: [-90, 0, -60], rightArm: [-90, 0, 60], rootY: 4 * intensity } },
             { t: 0.5, pose: { body: [0, amp / 4, -6], leftArm: [-40, 0, -30], rightArm: [-amp - 60, 0, 30], rootY: 0 } },
             { t: 0.75, pose: { body: [0, 0, 0], leftArm: [-90, 0, -60], rightArm: [-90, 0, 60], rootY: 4 * intensity } },
             { t: 1, pose: { body: [0, -amp / 4, 6], leftArm: [-amp - 60, 0, -30], rightArm: [-40, 0, 30], rootY: 0 } }];
      return { kind: 'emote', texture, durationMs: Math.round(1800 / speed), loop: !wave && !spin, keyframes, ...common };
    }
    case 'badge':
      return { kind: 'badge', texture, shape: parsed.theme.key === 'stars' ? 'moon' : 'circle', glyph: '☾', ...common };
    case 'pet':
      return {
        kind: 'pet', texture,
        model: { attach: 'follow', cuboids: [{ from: [-4, 0, -4], to: [4, 7, 4], uv: [0, 0] }] },
        follow: { distance: 22 * scale, bobAmplitude: 2, bobSpeed: 1.4 * speed }, ...common,
      };
    default: {
      const attach = { hat: 'head', mask: 'head', wings: 'back', backpack: 'back', accessory: 'shoulder-orbit' }[type] || 'back';
      const cuboids = type === 'wings'
        ? [{ from: [-14, 0, 2], to: [-2, 12, 3], uv: [0, 0] }, { from: [2, 0, 2], to: [14, 12, 3], uv: [32, 0] }]
        : type === 'mask'
          ? [{ from: [-5, 3, -6], to: [5, 8, -5], uv: [0, 0] }]
          : type === 'hat'
            ? [{ from: [-5, 8, -5], to: [5, 14, 5], uv: [0, 0] }]
            : type === 'backpack'
              ? [{ from: [-5, 0, 3], to: [5, 10, 7], uv: [0, 0] }]
              : [{ from: [-2, -2, -2], to: [2, 2, 2], uv: [0, 0] }];
      return { kind: 'model', texture, attach, cuboids, ...(attach === 'shoulder-orbit' ? { orbit: { radius: 14 * scale, speed: 0.6 * speed } } : {}), ...common };
    }
  }
}

function nameFromPrompt(prompt, type) {
  const cleaned = String(prompt || '')
    .replace(/^(una?|un|el|la|the|a|an)\s+/i, '')
    .replace(/\s+/g, ' ').trim();
  const name = cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : `${TYPES[type].label} generado`;
  return name.slice(0, 60);
}

function rarityFor(parsed, options = {}) {
  if (options.rarity && RARITIES[options.rarity] && options.rarity !== 'Exclusive') return options.rarity;
  if (parsed.theme.key === 'galaxy') return 'Mythic';
  if (parsed.animated) return 'Epic';
  return 'Rare';
}

/** Generación local procedural determinista. Devuelve {item, texturePng}. */
function generateLocal({ prompt, type: requestedType, options = {} }) {
  moderatePrompt(prompt);
  const parsed = parsePrompt(prompt, requestedType, options);
  const meta = TYPES[parsed.type];
  const seedText = `${normalize(prompt)}|${parsed.type}|${JSON.stringify(options)}`;
  const seed = seedFrom(seedText);
  const pixels = paintTexture({
    width: meta.width, height: meta.height, seed,
    colors: parsed.colors, pattern: parsed.theme.pattern, options,
  });
  const texturePng = encodePng(meta.width, meta.height, pixels);
  validateTexture(texturePng, { width: meta.width, height: meta.height });
  const rarity = rarityFor(parsed, options);
  const item = {
    id: `custom-${seed.toString('hex').slice(0, 12)}`,
    name: nameFromPrompt(prompt, parsed.type),
    category: meta.category, slot: meta.slot, type: parsed.type,
    rarity, rarityColor: RARITIES[rarity],
    description: `Generado en Moon AI Studio (generación local procedural) a partir de: «${String(prompt).slice(0, 140)}»`,
    colors: parsed.colors, free: true,
    unlock: { type: 'free', label: 'Gratis: creación propia' },
    definition: definitionFor(parsed.type, parsed, options),
    source: 'generated', engine: 'local-procedural',
    prompt: String(prompt).slice(0, 300), options: { ...options },
    version: 1, createdAt: new Date().toISOString(),
  };
  item.icon = iconDataUri(item);
  return { item, texturePng };
}

/**
 * IA externa opcional (compatible OpenAI Images). Solo con clave del
 * usuario; si falla, error claro sin fingir resultado.
 */
async function generateExternal({ prompt, type: requestedType, options = {}, settings = {}, fetchImpl }) {
  moderatePrompt(prompt);
  const apiKey = settings.aiApiKey;
  if (!apiKey) {
    throw new Error('No hay clave de IA externa en Ajustes. Sin clave, Moon AI Studio usa la generación local procedural gratuita; la IA externa no puede ser ilimitada y gratis sin infraestructura propia.');
  }
  const parsed = parsePrompt(prompt, requestedType, options);
  const meta = TYPES[parsed.type];
  const baseUrl = String(settings.aiBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  if (!/^https:\/\//.test(baseUrl)) throw new Error('La URL del proveedor de IA debe ser https.');
  const doFetch = fetchImpl || globalThis.fetch;
  if (typeof doFetch !== 'function') throw new Error('Este entorno no tiene fetch para llamar al proveedor de IA.');
  const safePrompt = `Minecraft cosmetic ${parsed.type} texture, pixel art, flat game texture, colors ${parsed.colors.join(' ')}, theme: ${String(prompt).slice(0, 200)}. No text, no characters, no logos, suitable for all ages.`;
  let response;
  try {
    response = await doFetch(`${baseUrl}/images/generations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: settings.aiModel || 'gpt-image-1', prompt: safePrompt, n: 1, size: '1024x1024' }),
    });
  } catch (err) {
    throw new Error(`No se pudo contactar con el proveedor de IA (${err.message}). No se ha generado nada; puedes usar la generación local.`);
  }
  if (!response.ok) {
    throw new Error(`El proveedor de IA rechazó la generación (HTTP ${response.status}). Revisa tu clave/cuota o usa la generación local gratuita.`);
  }
  const data = await response.json().catch(() => null);
  const first = data && Array.isArray(data.data) ? data.data[0] : null;
  let pngBuf = null;
  if (first && first.b64_json) pngBuf = Buffer.from(first.b64_json, 'base64');
  else if (first && first.url) {
    const img = await doFetch(first.url);
    if (!img.ok) throw new Error(`El proveedor de IA dio una URL de imagen que no se pudo descargar (HTTP ${img.status}).`);
    pngBuf = Buffer.from(await img.arrayBuffer());
  }
  if (!pngBuf || pngBuf.length === 0) throw new Error('El proveedor de IA no devolvió ninguna imagen utilizable.');
  let decoded;
  try {
    decoded = decodePng(pngBuf);
  } catch (err) {
    throw new Error(`La imagen del proveedor de IA no se pudo convertir a textura PNG (${err.message}). No se ha guardado nada.`);
  }
  const resized = resizeRgba(decoded.pixels, decoded.width, decoded.height, meta.width, meta.height);
  const texturePng = encodePng(meta.width, meta.height, resized);
  validateTexture(texturePng, { width: meta.width, height: meta.height });
  const seed = seedFrom(`${normalize(prompt)}|${parsed.type}|external|${Date.now()}`);
  const rarity = rarityFor(parsed, options);
  const item = {
    id: `custom-${seed.toString('hex').slice(0, 12)}`,
    name: nameFromPrompt(prompt, parsed.type),
    category: meta.category, slot: meta.slot, type: parsed.type,
    rarity, rarityColor: RARITIES[rarity],
    description: `Generado en Moon AI Studio con tu proveedor de IA a partir de: «${String(prompt).slice(0, 140)}»`,
    colors: parsed.colors, free: true,
    unlock: { type: 'free', label: 'Gratis: creación propia' },
    definition: definitionFor(parsed.type, parsed, options),
    source: 'generated', engine: 'external-ai',
    prompt: String(prompt).slice(0, 300), options: { ...options },
    version: 1, createdAt: new Date().toISOString(),
  };
  item.icon = iconDataUri(item);
  return { item, texturePng };
}

module.exports = { TYPES, parsePrompt, paintTexture, definitionFor, generateLocal, generateExternal };
