'use strict';
/**
 * Buscador de skins de NameMC + aplicación directa a la cuenta.
 *
 * - Búsqueda por término: páginas públicas de etiquetas de NameMC
 *   (https://namemc.com/minecraft-skins/tag/<termino>).
 * - Búsqueda por usuario: perfil público (https://namemc.com/profile/<nombre>)
 *   y sus skins; si NameMC no responde, fallback a la API pública de
 *   perfiles de Mojang/Minecraft Services y se dice en el resultado.
 * - Textura: https://namemc.com/texture/<hash>.png, validada como PNG
 *   64x64 o 64x32 antes de usarla.
 * - «Ponérmela directo»: POST oficial a Minecraft Services
 *   (/minecraft/profile/skins, multipart variant+file) con el token de la
 *   cuenta Microsoft activa. Sin cuenta/Client ID aprobado, error claro.
 * Caché en memoria y una petición cada vez: nada de scraping agresivo.
 * Si NameMC bloquea (403/429/captcha), error honesto con enlace a su web.
 */
const fs = require('node:fs');
const path = require('node:path');
const { parsePngHeader } = require('./cosmetics/png.cjs');

const UA = 'SoyHckrcitoo/MoonClient/0.2.0 (github.com/SoyHckrcitoo/moonclient)';
const cache = new Map(); // url -> {at, body}
const CACHE_MS = 10 * 60 * 1000;
let lastRequestAt = 0;

class SkinsError extends Error {
  constructor(message, code) { super(message); this.code = code || 'SKINS'; }
}

async function fetchText(url, fetchImpl) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.body;
  const wait = Math.max(0, 350 - (Date.now() - lastRequestAt));
  if (wait) await new Promise((r) => setTimeout(r, wait));
  lastRequestAt = Date.now();
  const doFetch = fetchImpl || globalThis.fetch;
  let res;
  try {
    res = await doFetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/json' } });
  } catch (err) {
    throw new SkinsError(`No se pudo contactar con NameMC (${err.message}). Revisa tu conexión o busca en https://namemc.com/minecraft-skins`, 'NAMEMC_RED');
  }
  if (res.status === 403 || res.status === 429) {
    throw new SkinsError(`NameMC ha bloqueado temporalmente las peticiones (HTTP ${res.status}). Espera un rato o busca directamente en https://namemc.com/minecraft-skins`, 'NAMEMC_BLOQUEO');
  }
  if (!res.ok) throw new SkinsError(`NameMC respondió HTTP ${res.status} para ${url}.`, 'NAMEMC_HTTP');
  const body = await res.text();
  cache.set(url, { at: Date.now(), body });
  return body;
}

/** Extrae hashes de skin de una página pública de NameMC. */
function parseSkinHashes(html) {
  const hashes = [];
  const re = /\/skin\/([a-f0-9]{8,64})/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (!hashes.includes(m[1])) hashes.push(m[1]);
  }
  return hashes;
}
function skinResult(hash, extra = {}) {
  return {
    id: hash,
    name: extra.name || `Skin ${hash.slice(0, 8)}`,
    username: extra.username || null,
    source: extra.source || 'namemc',
    pageUrl: `https://namemc.com/skin/${hash}`,
    textureUrl: `https://namemc.com/texture/${hash}.png`,
    previewUrl: `https://render.namemc.com/skin/3d/body.png?skin=${hash}&model=big&theta=20&phi=10&time=0&width=300&height=400`,
  };
}

async function searchByTerm(term, fetchImpl) {
  const slug = String(term).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) throw new SkinsError('Escribe un término para buscar skins.', 'SIN_TERMINO');
  const html = await fetchText(`https://namemc.com/minecraft-skins/tag/${encodeURIComponent(slug)}`, fetchImpl);
  const hashes = parseSkinHashes(html).slice(0, 30);
  return {
    results: hashes.map((h) => skinResult(h)),
    source: 'namemc',
    note: hashes.length
      ? 'Resultados de NameMC (namemc.com), skins públicas de la comunidad.'
      : `NameMC no tiene skins con la etiqueta «${slug}». Prueba con otro término o busca por nombre de usuario.`,
    attributionUrl: `https://namemc.com/minecraft-skins/tag/${encodeURIComponent(slug)}`,
  };
}

async function mojangFallback(username, fetchImpl) {
  // API pública de perfiles: username -> UUID -> textura actual.
  const lookup = await fetchText(
    `https://api.minecraftservices.com/minecraft/profile/lookup/name/${encodeURIComponent(username)}`, fetchImpl)
    .catch(() => null);
  let uuid = null; let name = username;
  if (lookup) {
    try { const j = JSON.parse(lookup); uuid = j.id; name = j.name || username; } catch { /* sigue */ }
  }
  if (!uuid) {
    const legacy = await fetchText(
      `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(username)}`, fetchImpl).catch(() => null);
    if (legacy) { try { const j = JSON.parse(legacy); uuid = j.id; name = j.name || username; } catch { /* sigue */ } }
  }
  if (!uuid) return null;
  const profileText = await fetchText(
    `https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`, fetchImpl).catch(() => null);
  if (!profileText) return null;
  try {
    const profile = JSON.parse(profileText);
    const prop = (profile.properties || []).find((p) => p.name === 'textures');
    const textures = JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8'));
    const skin = textures.textures && textures.textures.SKIN;
    if (!skin || !skin.url) return null;
    const hash = skin.url.split('/').pop();
    return {
      id: hash, name: `Skin actual de ${name}`, username: name, source: 'mojang',
      pageUrl: `https://namemc.com/profile/${encodeURIComponent(name)}`,
      textureUrl: skin.url.replace('http://', 'https://'),
      previewUrl: `https://render.namemc.com/skin/3d/body.png?skin=${hash}&model=${skin.metadata && skin.metadata.model === 'slim' ? 'slim' : 'big'}&theta=20&phi=10&time=0&width=300&height=400`,
      variant: skin.metadata && skin.metadata.model === 'slim' ? 'slim' : 'classic',
    };
  } catch { return null; }
}

async function searchByUsername(username, fetchImpl) {
  const name = String(username).trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) {
    throw new SkinsError('Ese nombre de usuario no es válido (3-16 letras, números o _).', 'USUARIO_INVALIDO');
  }
  try {
    const html = await fetchText(`https://namemc.com/profile/${encodeURIComponent(name)}`, fetchImpl);
    const hashes = parseSkinHashes(html).slice(0, 12);
    if (hashes.length) {
      return {
        results: hashes.map((h, i) => skinResult(h, {
          username: name,
          name: i === 0 ? `Skin actual de ${name}` : `Skin anterior de ${name} (${i})`,
        })),
        source: 'namemc',
        note: `Skins del perfil público de ${name} en NameMC.`,
        attributionUrl: `https://namemc.com/profile/${encodeURIComponent(name)}`,
      };
    }
  } catch (err) {
    if (err.code === 'NAMEMC_BLOQUEO') throw err;
    // Si NameMC no responde, se intenta el fallback y se dice.
  }
  const fallback = await mojangFallback(name, fetchImpl);
  if (fallback) {
    return {
      results: [fallback], source: 'mojang',
      note: 'NameMC no devolvió skins para ese usuario; esta es su skin actual según la API pública de perfiles de Mojang.',
      attributionUrl: `https://namemc.com/profile/${encodeURIComponent(name)}`,
    };
  }
  return {
    results: [], source: 'namemc',
    note: `No se encontró ninguna skin para «${name}». Comprueba que el nombre existe en https://namemc.com/search?q=${encodeURIComponent(name)}`,
    attributionUrl: `https://namemc.com/search?q=${encodeURIComponent(name)}`,
  };
}

async function downloadTexture(textureUrl, fetchImpl) {
  if (!/^https:\/\/(namemc\.com|textures\.minecraft\.net)\//.test(String(textureUrl))) {
    throw new SkinsError('Solo se descargan texturas de NameMC o del servidor oficial de texturas de Minecraft.', 'URL_NO_PERMITIDA');
  }
  const doFetch = fetchImpl || globalThis.fetch;
  const res = await doFetch(textureUrl, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new SkinsError(`No se pudo descargar la textura (HTTP ${res.status}).`, 'DESCARGA');
  const buf = Buffer.from(await res.arrayBuffer());
  let header;
  try { header = parsePngHeader(buf); } catch {
    throw new SkinsError('La textura descargada no es un PNG válido; no se ha aplicado nada.', 'PNG_INVALIDO');
  }
  if (!(header.width === 64 && (header.height === 64 || header.height === 32))) {
    throw new SkinsError(`La textura es ${header.width}x${header.height}; una skin debe ser 64x64 o 64x32. No se ha aplicado nada.`, 'PNG_INVALIDO');
  }
  return buf;
}

function registerSkins(ctx = {}) {
  const { handle, auth, dataDir, fetchImpl } = ctx;
  if (typeof handle !== 'function') throw new Error('registerSkins necesita handle(channel, fn).');

  handle('skins:search', async (p = {}) => {
    const query = String(p.query || '').trim();
    if (!query) throw new SkinsError('Escribe un nombre de usuario o un término (ej. dragon).', 'SIN_TERMINO');
    if (p.mode === 'username' || (!p.mode && /^[A-Za-z0-9_]{3,16}$/.test(query) && p.username)) {
      return searchByUsername(query, fetchImpl);
    }
    if (p.mode === 'term') return searchByTerm(query, fetchImpl);
    // Sin modo: primero usuario si parece username y existe perfil; si no, término.
    if (/^[A-Za-z0-9_]{3,16}$/.test(query)) {
      const byUser = await searchByUsername(query, fetchImpl);
      if (byUser.results.length) return byUser;
    }
    return searchByTerm(query, fetchImpl);
  });

  handle('skins:save', async (p = {}) => {
    const buf = await downloadTexture(p.textureUrl, fetchImpl);
    const dir = path.join(dataDir, 'skins');
    fs.mkdirSync(dir, { recursive: true });
    const safe = String(p.name || 'skin').replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-') || 'skin';
    const file = path.join(dir, `${safe}.png`);
    fs.writeFileSync(file, buf);
    return { filePath: file, bytes: buf.length };
  });

  handle('skins:apply', async (p = {}) => {
    const buf = await downloadTexture(p.textureUrl, fetchImpl);
    if (!auth || typeof auth.accountForLaunch !== 'function') {
      throw new SkinsError('No hay cuenta Microsoft activa. Inicia sesión en Perfil para ponértela directo, o guarda el PNG.', 'NO_ACCOUNT');
    }
    let account;
    try {
      account = await auth.accountForLaunch();
    } catch (err) {
      throw new SkinsError(
        `${err.message} Sin cuenta activa (o sin Client ID aprobado por Mojang) no se puede aplicar directo; guarda el PNG y súbelo desde minecraft.net.`,
        err.code || 'NO_ACCOUNT');
    }
    const variant = p.variant === 'slim' ? 'slim' : 'classic';
    const form = new FormData();
    form.append('variant', variant);
    form.append('file', new Blob([buf], { type: 'image/png' }), 'skin.png');
    const doFetch = fetchImpl || globalThis.fetch;
    const res = await doFetch('https://api.minecraftservices.com/minecraft/profile/skins', {
      method: 'POST',
      headers: { authorization: `Bearer ${account.accessToken}` },
      body: form,
    });
    if (res.status === 401 || res.status === 403) {
      throw new SkinsError(
        `Minecraft Services rechazó el cambio de skin (HTTP ${res.status}): sesión caducada o Client ID aún sin aprobar por Mojang. Vuelve a iniciar sesión o guarda el PNG.`,
        'APP_NOT_APPROVED');
    }
    if (!res.ok) {
      throw new SkinsError(`Minecraft Services rechazó el cambio de skin (HTTP ${res.status}). No se ha cambiado nada.`, 'APPLY');
    }
    return { applied: true, account: account.name, variant };
  });

  return {};
}

module.exports = { registerSkins, SkinsError, parseSkinHashes, searchByTerm, searchByUsername, downloadTexture };
