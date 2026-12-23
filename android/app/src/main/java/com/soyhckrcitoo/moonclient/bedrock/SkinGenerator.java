package com.soyhckrcitoo.moonclient.bedrock;

import android.graphics.Bitmap;
import android.graphics.Color;

import java.util.Locale;
import java.util.Random;

/**
 * Generador procedural local de skins Bedrock 64x64 desde una descripción.
 * Es generación por reglas+semilla, etiquetada como procedural: no es IA
 * externa ni promete serlo. Determinista: misma descripción, misma skin.
 */
final class SkinGenerator {
    private SkinGenerator() {}

    static final class Palette {
        int skin, hair, top, topAccent, pants, shoes, eyes;
    }

    static Palette paletteFor(String prompt) {
        String p = Moderation.normalize(prompt);
        Palette pal = new Palette();
        pal.skin = 0xFFC68863;
        pal.hair = 0xFF1A1A22;
        pal.top = 0xFF14141C;
        pal.topAccent = 0xFF9D7BFF;
        pal.pants = 0xFF23232E;
        pal.shoes = 0xFF0B0B10;
        pal.eyes = 0xFF7CC4FF;
        if (has(p, "azul", "blue", "hielo", "ice", "oceano")) {
            pal.top = 0xFF123A6B; pal.topAccent = 0xFF7CC4FF; pal.hair = 0xFF0E2233;
        } else if (has(p, "rojo", "red", "fuego", "fire", "lava", "dragon")) {
            pal.top = 0xFF5C1414; pal.topAccent = 0xFFFF7A3C; pal.hair = 0xFF2A0E0E;
            pal.eyes = 0xFFFFB03C;
        } else if (has(p, "verde", "green", "bosque", "creeper", "naturaleza")) {
            pal.top = 0xFF17401F; pal.topAccent = 0xFF6BFF8A; pal.pants = 0xFF2E3B2A;
        } else if (has(p, "dorado", "gold", "oro", "rey", "reina", "corona")) {
            pal.top = 0xFF3A2A08; pal.topAccent = 0xFFFFD24D; pal.hair = 0xFF4A3208;
        } else if (has(p, "galaxia", "galaxy", "cosmico", "espacio", "estrellas", "luna", "moon")) {
            pal.top = 0xFF10102E; pal.topAccent = 0xFFB79DFF; pal.hair = 0xFF0A0A1E;
        } else if (has(p, "cyberpunk", "neon", "robot", "futurista")) {
            pal.top = 0xFF0D0D12; pal.topAccent = 0xFF00E5FF; pal.eyes = 0xFFFF2E9A;
            pal.skin = 0xFFB9C4CC;
        } else if (has(p, "blanco", "white", "angel", "nieve")) {
            pal.top = 0xFFE8ECF2; pal.topAccent = 0xFF7CC4FF; pal.hair = 0xFFD8DEE8;
            pal.pants = 0xFFC9D2DE;
        } else if (has(p, "morado", "purple", "violeta", "magia", "mago")) {
            pal.top = 0xFF2A1450; pal.topAccent = 0xFFC49DFF;
        }
        if (has(p, "rubio", "blonde")) pal.hair = 0xFFE8C86B;
        if (has(p, "pelirrojo", "ginger")) pal.hair = 0xFFB44A1E;
        if (has(p, "moreno", "dark skin")) pal.skin = 0xFF8A5A3B;
        if (has(p, "claro", "pale")) pal.skin = 0xFFE8BFA0;
        return pal;
    }

    private static boolean has(String p, String... words) {
        for (String w : words) if (p.contains(w)) return true;
        return false;
    }

    /** Skin 64x64 formato moderno (cabeza, torso, brazos, piernas + capas). */
    static Bitmap generate(String prompt) {
        Palette pal = paletteFor(prompt);
        Random rnd = new Random(prompt.trim().toLowerCase(Locale.ROOT).hashCode() * 31L + 7);
        Bitmap b = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888);
        b.eraseColor(Color.TRANSPARENT);

        // Cabeza: frente (8,8)-(16,16), lados y parte superior
        rect(b, 8, 8, 8, 8, pal.skin);
        rect(b, 0, 8, 8, 8, shade(pal.skin, 0.85f));
        rect(b, 16, 8, 8, 8, shade(pal.skin, 0.8f));
        rect(b, 24, 8, 8, 8, shade(pal.skin, 0.75f));
        rect(b, 8, 0, 8, 8, pal.hair);
        // Pelo: flequillo y laterales
        rect(b, 8, 8, 8, 3, pal.hair);
        rect(b, 0, 8, 8, 5, pal.hair);
        rect(b, 16, 8, 8, 5, pal.hair);
        rect(b, 24, 8, 8, 8, pal.hair);
        // Ojos y boca
        px(b, 9, 13, pal.eyes); px(b, 10, 13, 0xFFFFFFFF);
        px(b, 13, 13, 0xFFFFFFFF); px(b, 14, 13, pal.eyes);
        rect(b, 11, 15, 2, 1, shade(pal.skin, 0.65f));
        // Cuernos/orejas si los pide la descripción
        String p = Moderation.normalize(prompt);
        if (has(p, "cuernos", "horns", "demonio", "dragon")) {
            rect(b, 40, 8, 2, 3, pal.topAccent);
            rect(b, 46, 8, 2, 3, pal.topAccent);
            rect(b, 8, 6, 2, 2, pal.topAccent);
            rect(b, 14, 6, 2, 2, pal.topAccent);
        }
        // Torso frente (20,20)-(28,32) y espalda (32,20)
        rect(b, 20, 20, 8, 12, pal.top);
        rect(b, 32, 20, 8, 12, shade(pal.top, 0.85f));
        rect(b, 16, 20, 4, 12, shade(pal.top, 0.9f));
        rect(b, 28, 20, 4, 12, shade(pal.top, 0.9f));
        rect(b, 20, 16, 8, 4, shade(pal.top, 0.95f));
        // Emblema lunar en el pecho + detalles con semilla
        rect(b, 23, 23, 2, 2, pal.topAccent);
        px(b, 22, 24, pal.topAccent); px(b, 25, 24, pal.topAccent);
        for (int i = 0; i < 14; i++) {
            int x = 20 + rnd.nextInt(8), y = 20 + rnd.nextInt(12);
            if (rnd.nextBoolean()) px(b, x, y, pal.topAccent);
        }
        rect(b, 20, 30, 8, 2, shade(pal.top, 0.7f));
        // Brazos derecho (44,20) e izquierdo (36,52)
        arm(b, 44, 20, pal);
        arm(b, 36, 52, pal);
        // Piernas derecha (4,20) e izquierda (20,52)
        leg(b, 4, 20, pal);
        leg(b, 20, 52, pal);
        // Capa de cabeza (sombrero/capucha) si se pide
        if (has(p, "capucha", "hood", "gorro", "sombrero", "hat")) {
            rect(b, 40, 8, 8, 4, pal.top);
            rect(b, 40, 0, 8, 8, pal.top);
        }
        return b;
    }

    private static void arm(Bitmap b, int x, int y, Palette pal) {
        rect(b, x, y, 4, 12, pal.top);              // manga
        rect(b, x, y + 8, 4, 4, pal.skin);          // mano
        rect(b, x - 4, y, 4, 12, shade(pal.top, 0.85f));
        rect(b, x + 4, y, 4, 12, shade(pal.top, 0.8f));
    }

    private static void leg(Bitmap b, int x, int y, Palette pal) {
        rect(b, x, y, 4, 12, pal.pants);
        rect(b, x, y + 10, 4, 2, pal.shoes);
        rect(b, x - 4, y, 4, 12, shade(pal.pants, 0.85f));
        rect(b, x + 4, y, 4, 12, shade(pal.pants, 0.8f));
    }

    private static void rect(Bitmap b, int x, int y, int w, int h, int color) {
        for (int yy = y; yy < y + h; yy++)
            for (int xx = x; xx < x + w; xx++)
                if (xx >= 0 && xx < 64 && yy >= 0 && yy < 64) b.setPixel(xx, yy, color);
    }

    private static void px(Bitmap b, int x, int y, int color) {
        if (x >= 0 && x < 64 && y >= 0 && y < 64) b.setPixel(x, y, color);
    }

    static int shade(int color, float f) {
        int a = Color.alpha(color);
        int r = Math.min(255, (int) (Color.red(color) * f));
        int g = Math.min(255, (int) (Color.green(color) * f));
        int bl = Math.min(255, (int) (Color.blue(color) * f));
        return Color.argb(a, r, g, bl);
    }

    /** Vista previa frontal sencilla dibujada desde la propia skin. */
    static Bitmap preview(Bitmap skin) {
        Bitmap out = Bitmap.createBitmap(16, 32, Bitmap.Config.ARGB_8888);
        out.eraseColor(Color.TRANSPARENT);
        blit(skin, out, 8, 8, 4, 0, 8, 8);      // cabeza
        blit(skin, out, 20, 20, 4, 8, 8, 12);   // torso
        blit(skin, out, 44, 20, 0, 8, 4, 12);   // brazo der
        blit(skin, out, 36, 52, 12, 8, 4, 12);  // brazo izq
        blit(skin, out, 4, 20, 4, 20, 4, 12);   // pierna der
        blit(skin, out, 20, 52, 8, 20, 4, 12);  // pierna izq
        return Bitmap.createScaledBitmap(out, 16 * 14, 32 * 14, false);
    }

    private static void blit(Bitmap src, Bitmap dst, int sx, int sy, int dx, int dy, int w, int h) {
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) {
                int c = src.getPixel(sx + x, sy + y);
                if (Color.alpha(c) > 0) dst.setPixel(dx + x, dy + y, c);
            }
    }
}
