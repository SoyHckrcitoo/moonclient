'use strict';
/**
 * Regenera cosmetics/catalog.json y cosmetics/textures/<id>.png desde el
 * catálogo en código. Uso: node cosmetics/generate-assets.cjs
 * Las texturas son procedurales propias (semilla = id del item).
 */
const fs = require('node:fs');
const path = require('node:path');
const { CATALOG } = require('../src/main/services/cosmetics/catalog.cjs');
const { TYPES, generateLocal } = require('../src/main/services/cosmetics/generator.cjs');

const outDir = __dirname;
const texturesDir = path.join(outDir, 'textures');
fs.mkdirSync(texturesDir, { recursive: true });

const typeByCategory = {};
for (const [type, meta] of Object.entries(TYPES)) {
  if (!typeByCategory[meta.category]) typeByCategory[meta.category] = type;
}

const items = CATALOG.map((item) => {
  const type = typeByCategory[item.category] || 'cape';
  const { texturePng } = generateLocal({
    prompt: item.name, type, options: { colors: item.colors },
  });
  const textureFile = `textures/${item.id}.png`;
  fs.writeFileSync(path.join(outDir, textureFile), texturePng);
  return { ...item, textureFile };
});

fs.writeFileSync(
  path.join(outDir, 'catalog.json'),
  JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), free: true, items }, null, 2),
);
console.log(`Catálogo: ${items.length} cosméticos, texturas en cosmetics/textures/`);
