package com.soyhckrcitoo.moonclient.bedrock;

import java.util.Locale;

/**
 * Catálogo Moon Cosmetics: 2.500 por tipo × 14 tipos = 35.000, todos
 * gratis. No hay 35.000 archivos: cada cosmético se genera de forma
 * determinista combinando parámetros (50 estilos × 50 temas), así el
 * APK no se infla y el mismo número siempre es el mismo cosmético.
 * Nombres originales en español, con humor meme sin personajes ni
 * imágenes con copyright. Equipar = entra en el .mcaddon generado y
 * se ve dentro del juego en mundos con el pack activado.
 */
final class Cosmetics {
    static final int PER_TYPE = 2500;

    static final String[] TYPE_IDS = {
        "aura", "capa", "alas", "sombrero", "mascara", "mochila",
        "accesorio", "mascota", "efecto", "emote", "badge",
        "muerte", "kill", "meme"
    };
    static final String[] TYPE_NAMES = {
        "Auras", "Capas", "Alas", "Sombreros", "Máscaras", "Mochilas",
        "Accesorios flotantes", "Mascotas", "Efectos", "Emotes", "Badges",
        "Animaciones de muerte", "Efectos de kill", "Memes"
    };
    /** Cómo se materializa cada tipo dentro de Bedrock (honesto). */
    static final String[] TYPE_HOW = {
        "Partículas orbitando a tu alrededor en el juego",
        "Estela de partículas tras de ti al moverte",
        "Estela doble de partículas como alas al moverte/saltar",
        "Partículas sobre tu cabeza",
        "Partículas frente a tu cara",
        "Partículas en tu espalda",
        "Objeto de partículas flotando y girando junto a ti",
        "Compañero de partículas que te sigue orbitando",
        "Explosión de partículas con !moon efecto",
        "Mensaje + partículas + sonido con !moon emote",
        "Tu insignia en mensajes de MoonClient y !moon",
        "Al morir: explosión de partículas, sonido y mensaje",
        "Al matar: partículas sobre la víctima, sonido y mensaje",
        "Mensaje meme + partículas con !moon meme y al matar/morir"
    };

    // 50 estilos × 50 temas = 2.500 combinaciones únicas por tipo.
    private static final String[] STYLES = {
        "Galaxia", "Neón", "Lunar", "Cósmico", "Turbio", "Legendario",
        "Épico", "Místico", "Salvaje", "Dorado", "Sombra", "Cristal",
        "Fuego", "Hielo", "Rayo", "Veneno", "Sakura", "Desierto",
        "Océano", "Volcán", "Arcoíris", "Fantasma", "Robot", "Pirata",
        "Ninja", "Vikingo", "Mago", "Dragón", "Fénix", "Lobo",
        "Gato", "Pato", "Creeper Amable", "Zombie Bailarín", "Esqueleto DJ",
        "Abeja", "Axolote", "Pingüino", "Koala", "Panda",
        "Retro", "Pixel", "Glitch", "Vapor", "Cyber",
        "Medieval", "Espacial", "Submarino", "Jungla", "Aurora"
    };
    private static final String[] THEMES = {
        "sin Contexto", "Modo Tieso", "Ultra Instinto Casero",
        "de Andar por Casa", "con Flow", "Nivel Dios", "3000",
        "Turbo", "Deluxe", "Supremo", "Infinito", "Secreto",
        "Prohibido", "Inesperado", "Random", "Mítico", "Brutal",
        "Suave", "Intenso", "Feliz", "Dramático", "Épico Total",
        "de la Luna", "del Vacío", "de Neón", "de Cristal",
        "de Fuego Lento", "de Hielo Seco", "con Brillo", "con Estilo",
        "Sin Miedo", "Sin Piedad", "Con Actitud", "De Locura",
        "De Otro Planeta", "De Campeonato", "De Leyenda", "Del Barrio",
        "Del Futuro", "Del Pasado", "Versión Meme", "Versión Pro",
        "Edición Dorada", "Edición Oscura", "Edición Fiesta",
        "Que No Esperabas", "Que Lo Peta", "Que Impresiona",
        "Para Presumir", "Para Ganar"
    };

    private static final String[] PARTICLES = {
        "minecraft:endrod", "minecraft:basic_flame_particle",
        "minecraft:heart_particle", "minecraft:crit_particle",
        "minecraft:enchantment_table_particle", "minecraft:totem_particle",
        "minecraft:electric_spark_particle", "minecraft:lava_particle",
        "minecraft:bubble_particle", "minecraft:basic_smoke_particle",
        "minecraft:portal_directional", "minecraft:falling_border_dust_particle"
    };
    private static final String[] SOUNDS = {
        "random.levelup", "random.pop", "note.pling", "random.orb",
        "mob.wolf.bark", "mob.cat.meow", "random.explode", "firework.launch"
    };
    private static final String[] MEME_LINES = {
        "esto no estaba en el guion", "modo tieso activado",
        "sin contexto, pero con estilo", "la jugada que nadie vio venir",
        "esto cuenta como habilidad", "confía en el proceso",
        "ni yo sé cómo ha pasado", "nivel de suerte: legendario",
        "esto va directo al recopilatorio", "cero dudas, cero miedo",
        "la física ha dejado de funcionar", "esto es cine",
        "pov: eres el protagonista", "daño emocional recibido",
        "esto no es un bug, es una función", "respeto máximo",
        "la remontada empieza ahora", "esto se celebra",
        "qué acaba de pasar", "histórico, sin más"
    };

    private Cosmetics() {}

    static int typeIndex(String id) {
        for (int i = 0; i < TYPE_IDS.length; i++) {
            if (TYPE_IDS[i].equals(id)) return i;
        }
        return -1;
    }

    static String name(int type, int index) {
        String style = STYLES[index % STYLES.length];
        String theme = THEMES[(index / STYLES.length) % THEMES.length];
        String noun;
        switch (TYPE_IDS[type]) {
            case "aura": noun = "Aura"; break;
            case "capa": noun = "Capa"; break;
            case "alas": noun = "Alas"; break;
            case "sombrero": noun = "Sombrero"; break;
            case "mascara": noun = "Máscara"; break;
            case "mochila": noun = "Mochila"; break;
            case "accesorio": noun = "Accesorio"; break;
            case "mascota": noun = "Mascota"; break;
            case "efecto": noun = "Efecto"; break;
            case "emote": noun = "Emote"; break;
            case "badge": noun = "Badge"; break;
            case "muerte": noun = "Muerte"; break;
            case "kill": noun = "Kill"; break;
            default: noun = "Meme"; break;
        }
        return noun + " " + style + " " + theme;
    }

    static String rarity(int index) {
        int band = index % 100;
        if (band < 40) return "Common";
        if (band < 65) return "Rare";
        if (band < 83) return "Epic";
        if (band < 93) return "Legendary";
        if (band < 98) return "Mythic";
        return "Exclusive";
    }

    static int rarityColor(String rarity) {
        switch (rarity) {
            case "Rare": return 0xFF7CC4FF;
            case "Epic": return 0xFFB79CFF;
            case "Legendary": return 0xFFFFD24D;
            case "Mythic": return 0xFFFF8FB3;
            case "Exclusive": return 0xFFFF6B6B;
            default: return 0xFFA9BCD9;
        }
    }

    /** Color propio del cosmético, determinista por tipo+número. */
    static int color(int type, int index) {
        // HSV->RGB a mano: sin depender de android.graphics (testeable).
        float h = ((type * 137 + index * 61) % 360) / 60f;
        float sat = 0.65f, val = 0.95f;
        float c = val * sat;
        float x = c * (1 - Math.abs(h % 2 - 1));
        float m = val - c;
        float r, g, b;
        if (h < 1) { r = c; g = x; b = 0; }
        else if (h < 2) { r = x; g = c; b = 0; }
        else if (h < 3) { r = 0; g = c; b = x; }
        else if (h < 4) { r = 0; g = x; b = c; }
        else if (h < 5) { r = x; g = 0; b = c; }
        else { r = c; g = 0; b = x; }
        return 0xFF000000
                | (Math.round((r + m) * 255) << 16)
                | (Math.round((g + m) * 255) << 8)
                | Math.round((b + m) * 255);
    }

    static String particle(int type, int index) {
        return PARTICLES[Math.abs(type * 31 + index * 7) % PARTICLES.length];
    }

    static String sound(int type, int index) {
        return SOUNDS[Math.abs(type * 17 + index * 5) % SOUNDS.length];
    }

    static String memeLine(int index) {
        return MEME_LINES[Math.abs(index) % MEME_LINES.length];
    }

    static boolean matches(int type, int index, String queryLower) {
        if (queryLower == null || queryLower.isEmpty()) return true;
        return name(type, index).toLowerCase(Locale.ROOT).contains(queryLower)
                || rarity(index).toLowerCase(Locale.ROOT).contains(queryLower)
                || String.valueOf(index + 1).equals(queryLower);
    }

    static int equipped(Prefs prefs, int type) {
        return prefs.getInt("cos_" + TYPE_IDS[type], -1);
    }

    static void equip(Prefs prefs, int type, int index) {
        prefs.setInt("cos_" + TYPE_IDS[type], index);
    }
}
