'use strict';
/**
 * PNG propio sin dependencias: encoder RGBA (zlib + CRC32) y decoder básico
 * 8-bit (gris, RGB, paleta, gris+alfa, RGBA) para validar/redimensionar
 * texturas generadas o importadas. No es un decoder PNG completo (sin
 * entrelazado Adam7 ni 16-bit real: 16-bit se trunca a 8).
 */
const zlib = require('node:zlib');

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** pixels: Uint8Array/Buffer RGBA de width*height*4. Devuelve Buffer PNG. */
function encodePng(width, height, pixels) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 4096 || height > 4096) {
    throw new Error(`Dimensiones PNG no válidas: ${width}x${height}`);
  }
  if (!pixels || pixels.length !== width * height * 4) {
    throw new Error('El buffer de píxeles no coincide con las dimensiones PNG.');
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filtro None
    Buffer.from(pixels.buffer, pixels.byteOffset + y * stride, stride)
      .copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function parsePngHeader(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(SIGNATURE)) return null;
  let offset = 8;
  let header = null;
  let hasIdat = false;
  let hasIend = false;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    if (offset + 12 + length > buf.length) return null;
    if (type === 'IHDR' && length === 13) {
      const d = offset + 8;
      header = {
        width: buf.readUInt32BE(d),
        height: buf.readUInt32BE(d + 4),
        bitDepth: buf[d + 8],
        colorType: buf[d + 9],
        interlace: buf[d + 12],
      };
    } else if (type === 'IDAT') hasIdat = true;
    else if (type === 'IEND') { hasIend = true; break; }
    offset += 12 + length;
  }
  if (!header || !hasIdat || !hasIend) return null;
  return header;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decodifica a RGBA. Lanza Error en español si el formato no se soporta. */
function decodePng(buf) {
  const header = parsePngHeader(buf);
  if (!header) throw new Error('El archivo no es un PNG válido.');
  const { width, height, bitDepth, colorType, interlace } = header;
  if (interlace !== 0) throw new Error('PNG entrelazado (Adam7) no soportado.');
  if (![8, 16].includes(bitDepth)) throw new Error(`Profundidad PNG no soportada: ${bitDepth} bits.`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`Tipo de color PNG no soportado: ${colorType}.`);

  let palette = null;
  let transparency = null;
  const idat = [];
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') transparency = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const bytesPerSample = bitDepth / 8;
  const bpp = channels * bytesPerSample;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  if (raw.length < (stride + 1) * height) throw new Error('PNG truncado: faltan datos de imagen.');

  const rows = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const dst = rows.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? rows.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? dst[i - bpp] : 0;
      const up = prev ? prev[i] : 0;
      const upLeft = prev && i >= bpp ? prev[i - bpp] : 0;
      let value = src[i];
      if (filter === 1) value = (value + left) & 0xff;
      else if (filter === 2) value = (value + up) & 0xff;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) value = (value + paeth(left, up, upLeft)) & 0xff;
      else if (filter !== 0) throw new Error(`Filtro PNG desconocido: ${filter}.`);
      dst[i] = value;
    }
  }

  const pixels = new Uint8Array(width * height * 4);
  const sample = (index) => (bitDepth === 16 ? rows[index * 2] : rows[index]);
  for (let i = 0; i < width * height; i++) {
    const base = i * channels;
    let r; let g; let b; let a = 255;
    if (colorType === 0) { r = g = b = sample(base); }
    else if (colorType === 2) { r = sample(base); g = sample(base + 1); b = sample(base + 2); }
    else if (colorType === 3) {
      const idx = rows[base];
      if (!palette || idx * 3 + 2 >= palette.length) throw new Error('PNG con paleta no válida.');
      r = palette[idx * 3]; g = palette[idx * 3 + 1]; b = palette[idx * 3 + 2];
      if (transparency && idx < transparency.length) a = transparency[idx];
    } else if (colorType === 4) { r = g = b = sample(base); a = sample(base + 1); }
    else { r = sample(base); g = sample(base + 1); b = sample(base + 2); a = sample(base + 3); }
    pixels.set([r, g, b, a], i * 4);
  }
  return { width, height, pixels };
}

/** Redimensiona RGBA (vecino más cercano: pixel-art de Minecraft). */
function resizeRgba(src, srcW, srcH, dstW, dstH) {
  const out = new Uint8Array(dstW * dstH * 4);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / dstH) * srcH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / dstW) * srcW));
      out.set(src.subarray((sy * srcW + sx) * 4, (sy * srcW + sx) * 4 + 4), (y * dstW + x) * 4);
    }
  }
  return out;
}

/**
 * Validación posterior de textura: formato, dimensiones, tamaño y contenido
 * no vacío (variación de color real). No sustituye a una moderación visual
 * con IA; eso se dice en docs/COSMETICS.md.
 */
function validateTexture(buf, { width, height, maxBytes = 2 * 1024 * 1024 } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) throw new Error('La textura está vacía.');
  if (buf.length > maxBytes) throw new Error(`La textura supera el tamaño máximo (${Math.round(maxBytes / 1024)} KB).`);
  const header = parsePngHeader(buf);
  if (!header) throw new Error('La textura no es un PNG válido.');
  if (width && (header.width !== width || header.height !== height)) {
    throw new Error(`La textura debe medir ${width}x${height} y mide ${header.width}x${header.height}.`);
  }
  if (header.width > 1024 || header.height > 1024) throw new Error('La textura es demasiado grande (máximo 1024x1024).');
  const { pixels } = decodePng(buf);
  const colors = new Set();
  let opaque = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] > 8) opaque++;
    if (colors.size < 8) colors.add(`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]},${pixels[i + 3]}`);
  }
  if (opaque === 0) throw new Error('La textura es totalmente transparente.');
  if (colors.size < 2) throw new Error('La textura es de un solo color: parece vacía o corrupta.');
  return header;
}

module.exports = { encodePng, decodePng, parsePngHeader, resizeRgba, validateTexture, crc32 };
