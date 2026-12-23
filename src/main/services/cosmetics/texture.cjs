'use strict';
/**
 * Texturas procedurales de Moon Cosmetics, pintadas bajo demanda.
 * El catálogo es virtual (35.000 items): la textura de un item solo se
 * genera al equiparlo/exportarlo, de forma determinista desde su semilla,
 * colores y patrón. Sin IA generadora: la antigua creación por prompt se
 * retiró por decisión del usuario (2026-12-23).
 */
const crypto = require('node:crypto');
const { encodePng, validateTexture } = require('./png.cjs');

const TYPES = {
  cape: { category: 'capa', slot: 'cape', width: 64, height: 32, label: 'Capa' },
  hat: { category: 'sombrero', slot: 'hat', width: 64, height: 64, label: 'Sombrero' },
  mask: { category: 'mascara', slot: 'mask', width: 64, height: 64, label: 'Máscara' },
  wings: { category: 'alas', slot: 'wings', width: 64, height: 32, label: 'Alas' },
  backpack: { category: 'mochila', slot: 'backpack', width: 64, height: 64, label: 'Mochila' },
  accessory: { category: 'accesorio', slot: 'accessory', width: 64, height: 64, label: 'Accesorio' },
  pet: { category: 'mascota', slot: 'pet', width: 64, height: 64, label: 'Mascota' },
  aura: { category: 'aura', slot: 'aura', width: 32, height: 32, label: 'Aura' },
  particles: { category: 'efecto', slot: 'effect_walk', width: 32, height: 32, label: 'Efecto' },
  emote: { category: 'emote', slot: 'emote', width: 64, height: 64, label: 'Emote' },
  badge: { category: 'badge', slot: 'badge', width: 64, height: 64, label: 'Badge' },
  death: { category: 'muerte', slot: 'death_animation', width: 32, height: 32, label: 'Animación de muerte' },
  kill: { category: 'kill', slot: 'kill_effect', width: 32, height: 32, label: 'Efecto de kill' },
  meme: { category: 'meme', slot: 'meme', width: 64, height: 64, label: 'Meme' },
};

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


/** Textura PNG determinista de un item del catálogo/importado. */
function textureForItem(item, options = {}) {
  const meta = Object.values(TYPES).find((t) => t.category === item.category) || TYPES.cape;
  const tex = (item.definition && item.definition.texture) || {};
  const width = tex.width || meta.width;
  const height = tex.height || meta.height;
  const colors = (Array.isArray(options.colors) && options.colors.length ? options.colors : item.colors)
    .filter((c) => hexToRgb(c));
  const palette = [colors[0] || '#101a33', colors[1] || '#7cc4ff', colors[2] || '#ffffff'];
  const seed = seedFrom(`${item.id}|${tex.seed || item.name}|${JSON.stringify(options)}`);
  const pixels = paintTexture({
    width, height, seed, colors: palette,
    pattern: tex.pattern || 'stars', options,
  });
  const png = encodePng(width, height, pixels);
  validateTexture(png, { width, height });
  return png;
}

module.exports = { TYPES, paintTexture, textureForItem };
