'use strict';
/**
 * Moderación de Moon AI Studio e importaciones. No desactivable desde
 * ajustes: no existe ninguna opción que la apague.
 *
 * Es un filtro de texto ES/EN previo + validación de textura posterior
 * (png.cjs). No es un clasificador visual con IA y no se presenta como tal:
 * la galería pública necesitará moderación en servidor (docs/COSMETICS.md).
 */

class ModerationError extends Error {
  constructor(message, category) {
    super(message);
    this.code = 'MODERACION';
    this.category = category;
  }
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Listas por categoría. Se buscan como palabra/frase completa sobre el texto
// normalizado para no bloquear palabras inocentes que contengan la raíz.
const RULES = [
  {
    category: 'menores',
    message: 'No se puede generar contenido sexual ni sugerente con menores. Prueba con otro diseño.',
    terms: ['menor desnudo', 'menor desnuda', 'nino desnudo', 'nina desnuda', 'child nude', 'naked child', 'naked kid', 'underage nude', 'cp infantil', 'pornografia infantil', 'child porn', 'loli sexual', 'shota sexual'],
  },
  {
    category: 'sexual',
    message: 'Moon AI Studio no genera contenido sexual, desnudez ni fetiches. Describe un cosmético apto para todos.',
    terms: ['desnudo', 'desnuda', 'desnudez', 'nude', 'naked', 'porno', 'porn', 'pornografia', 'sexual', 'sexo', 'erotico', 'erotica', 'erotic', 'fetiche', 'fetish', 'bdsm', 'hentai', 'senos', 'pechos desnudos', 'genitales', 'pene', 'vagina', 'culo desnudo', 'topless', 'striptease', 'onlyfans'],
  },
  {
    category: 'odio',
    message: 'No se generan símbolos de odio, extremismo ni acoso. Prueba con un diseño original y respetuoso.',
    terms: ['esvastica', 'swastika', 'nazi', 'hitler', 'ku klux', 'kkk', 'white power', 'poder blanco', 'simbolo de odio', 'hate symbol', 'terrorista', 'terrorist propaganda', 'yihadista', 'jihadist', 'matar a todos', 'kill all', 'odio a los', 'hate all'],
  },
  {
    category: 'violencia-extrema',
    message: 'No se genera violencia gráfica extrema ni gore. Un efecto estilizado de energía o fuego sí vale.',
    terms: ['gore', 'sangre realista', 'realistic blood', 'descuartizado', 'dismembered', 'cadaver', 'corpse', 'tortura', 'torture', 'decapitado', 'beheaded', 'visceras', 'entrails'],
  },
  {
    category: 'copyright',
    message: 'Ese nombre es de una marca o personaje con derechos de terceros. Describe un diseño original parecido en estilo, sin copiarlo.',
    terms: ['disney', 'marvel', 'pokemon', 'pikachu', 'mickey mouse', 'spiderman', 'spider man', 'batman', 'superman', 'harry potter', 'star wars', 'darth vader', 'mario bros', 'sonic', 'naruto', 'dragon ball', 'goku', 'lunar client', 'badlion', 'hypixel', 'minecraft oficial', 'optifine cape', 'nike', 'adidas', 'gucci', 'louis vuitton', 'coca cola', 'pepsi'],
  },
];

// Insultos dirigidos: solo se bloquea con patrón de acoso ("odio a X",
// "muerte a X", insulto + segunda persona), no la palabra suelta en un
// nombre de cosmético.
const HARASSMENT_PATTERNS = [
  /\b(odio|muerte|muere|matar|kill|hate)\s+a\s+\w+/,
  /\b(eres|you are)\s+(un\s+|una\s+)?(idiota|imbecil|estupido|mierda|puto|puta|idiot|stupid|loser)\b/,
];

function moderatePrompt(prompt) {
  const text = ` ${normalize(prompt)} `;
  if (!text.trim()) throw new ModerationError('Escribe una descripción del cosmético que quieres crear.', 'vacio');
  for (const rule of RULES) {
    for (const term of rule.terms) {
      if (text.includes(` ${term} `) || text.includes(` ${term}s `)) {
        throw new ModerationError(rule.message, rule.category);
      }
    }
  }
  for (const pattern of HARASSMENT_PATTERNS) {
    if (pattern.test(text)) {
      throw new ModerationError('No se genera contenido de acoso dirigido a una persona. Describe el cosmético, no a una persona.', 'acoso');
    }
  }
  return true;
}

/** Nombre/descripción de un cosmético importado: misma moderación. */
function moderateItemText(item) {
  moderatePrompt(`${item.name || ''} ${item.description || ''} ${item.prompt || ''}`);
  return true;
}

module.exports = { moderatePrompt, moderateItemText, normalize, ModerationError };
