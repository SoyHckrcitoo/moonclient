'use strict';
/**
 * ZIP mínimo propio (store + deflate, vía zlib) para .mrpack y modpacks
 * CurseForge. Se decidió no depender de adm-zip: el core aún no lo declara
 * y así Moon Library funciona sin dependencias extra. Sin ZIP64: si un
 * archivo lo necesita (>4 GiB) se avisa claro en vez de fallar raro.
 */
const zlib = require('node:zlib');
const { LibraryError } = require('./util.cjs');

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

/**
 * Lee el directorio central de un ZIP en memoria.
 * Devuelve [{name, size, compressedSize, method, data():Buffer}]
 */
function readZip(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new LibraryError('El archivo no es un ZIP válido (demasiado pequeño).', 'ZIP');
  }
  // Localizar End Of Central Directory (firma 0x06054b50), buscando desde el final.
  let eocd = -1;
  const min = Math.max(0, buffer.length - 22 - 65536);
  for (let i = buffer.length - 22; i >= min; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new LibraryError('El archivo no es un ZIP válido (sin directorio central).', 'ZIP');
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (offset === 0xffffffff || count === 0xffff) {
    throw new LibraryError('Este ZIP usa ZIP64 (más de 4 GiB) y MoonClient aún no puede abrirlo.', 'ZIP');
  }
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new LibraryError('El ZIP está dañado (directorio central ilegible).', 'ZIP');
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const size = buffer.readUInt32LE(offset + 24);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLen).replace(/\\/g, '/');
    entries.push({
      name, size, compressedSize, method,
      data() {
        if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
          throw new LibraryError(`El ZIP está dañado en «${name}».`, 'ZIP');
        }
        const lNameLen = buffer.readUInt16LE(localOffset + 26);
        const lExtraLen = buffer.readUInt16LE(localOffset + 28);
        const start = localOffset + 30 + lNameLen + lExtraLen;
        const raw = buffer.subarray(start, start + compressedSize);
        if (method === 0) return Buffer.from(raw);
        if (method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) });
        throw new LibraryError(`«${name}» usa una compresión ZIP no soportada (método ${method}).`, 'ZIP');
      },
    });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Crea un ZIP (deflate) desde [{name, data:Buffer|string}]. */
function writeZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const nameBuf = Buffer.from(String(file.name).replace(/\\/g, '/'), 'utf8');
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(String(file.data), 'utf8');
    const compressed = zlib.deflateRawSync(data, { level: 6 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);            // versión necesaria
    local.writeUInt16LE(0x0800, 6);        // nombres UTF-8
    local.writeUInt16LE(8, 8);             // deflate
    local.writeUInt16LE(0, 10);            // hora
    local.writeUInt16LE(0x21, 12);         // fecha 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }
  const centralSize = centrals.reduce((a, b) => a + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

module.exports = { readZip, writeZip, crc32 };
