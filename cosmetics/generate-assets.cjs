'use strict';
/**
 * Regenera cosmetics/catalog.json con el resumen del catálogo virtual
 * (35.000 items: 2.500 × 14 tipos) y las texturas de los 60 curados.
 * El resto de texturas se pintan bajo demanda al equipar; no se guardan
 * 35.000 archivos. Uso: node cosmetics/generate-assets.cjs
 */
const fs = require('node:fs');
const path = require('node:path');
const { CURATED, catalogCounts, CATEGORIES } = require('../src/main/services/cosmetics/catalog.cjs');
const { textureForItem } = require('../src/main/services/cosmetics/texture.cjs');

const outDir = __dirname;
const texturesDir = path.join(outDir, 'textures');
fs.mkdirSync(texturesDir, { recursive: true });

const items = CURATED.map((item) => {
  const textureFile = `textures/${item.id}.png`;
  fs.writeFileSync(path.join(outDir, textureFile), textureForItem(item));
  return { ...item, textureFile };
});

fs.writeFileSync(
  path.join(outDir, 'catalog.json'),
  JSON.stringify({
    version: 2, generatedAt: new Date().toISOString(), free: true,
    catalog: catalogCounts(), categories: CATEGORIES,
    note: 'Catálogo virtual determinista: 2.500 por tipo. Solo los curados llevan textura en disco; el resto se genera bajo demanda.',
    curated: items,
  }, null, 2),
);
console.log(`Catálogo virtual: ${catalogCounts().totalCatalog} cosméticos; texturas curadas: ${items.length}`);
