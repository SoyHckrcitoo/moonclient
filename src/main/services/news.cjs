'use strict';
/** Noticias oficiales de Minecraft (launchercontent.mojang.com) con caché. */
const path = require('path');
const { readJson, writeJsonAtomic } = require('./util.cjs');
const { fetchJson } = require('./download.cjs');

const NEWS_URL = 'https://launchercontent.mojang.com/news.json';
const BASE = 'https://launchercontent.mojang.com';

function normalize(entry) {
  const img = entry.playPageImage?.url || entry.newsPageImage?.url || '';
  return {
    title: entry.title || 'Novedad de Minecraft',
    date: entry.date || '',
    text: (entry.text || '').replace(/<[^>]+>/g, '').slice(0, 300),
    imageUrl: img ? (img.startsWith('http') ? img : BASE + img) : '',
    url: entry.readMoreLink || 'https://www.minecraft.net/es-es/articles',
  };
}
class News {
  constructor(store) { this.cacheFile = path.join(store.dataDir, 'cache', 'news.json'); }
  async list() {
    const cached = readJson(this.cacheFile, null);
    if (cached && Date.now() - cached.fetchedAt < 6 * 60 * 60 * 1000) return cached.items;
    try {
      const json = await fetchJson(NEWS_URL);
      const items = (json.entries || []).slice(0, 12).map(normalize);
      writeJsonAtomic(this.cacheFile, { fetchedAt: Date.now(), items });
      return items;
    } catch (e) {
      if (cached?.items) return cached.items;
      throw new Error(`No se pudieron cargar las noticias oficiales de Minecraft: ${e.message}`);
    }
  }
}
module.exports = { News, normalize };
