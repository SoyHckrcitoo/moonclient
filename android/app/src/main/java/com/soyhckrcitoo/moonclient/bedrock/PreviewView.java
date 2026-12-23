package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.view.View;

import java.io.InputStream;

/**
 * Vista previa premium de cualquier cosmético del catálogo.
 *
 * El personaje NO es un muñeco inventado: es la skin real de
 * SoyHckrcitoo (asset skin-soyhckrcitoo.png, textura 64×64) recortada
 * por las caras frontales exactas de la plantilla Minecraft y pintada
 * pixelada, sin suavizar (filterBitmap=false), con sus capas overlay
 * (pelo/cuernos, chaqueta, mangas y pantalón). La ropa es siempre la
 * de su skin; el color del cosmético solo tiñe el cosmético, el halo
 * y las partículas.
 *
 * Cada tipo tiene su escena: aura con anillo y partículas con brillo,
 * capa degradada ondeando, alas de plumas por capas, sombrero /
 * máscara / mochila con detalle, accesorio y mascota con estela,
 * efecto de explosión con anillos, emote saltando con notas, badge
 * dorado con destello, muerte con caída + fantasma + bocadillo, kill
 * con rayo/marcador sobre un dummy gris de bloques y meme con
 * bocadillo. La rareza real del catálogo (Cosmetics.rarity) manda en
 * la intensidad: más partículas, más brillo y anillos extra.
 *
 * En miniatura (animated=false) se dibuja una sola vez en el mejor
 * instante de la escena, también con la skin real.
 */
final class PreviewView extends View {
    private final int type;
    private final int index;
    private final boolean animated;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint skinPaint = new Paint();
    private final long start = System.currentTimeMillis();
    private boolean attached = false;

    /** Skin real cacheada: se decodifica una vez para todas las vistas. */
    private static Bitmap skin;
    private static boolean skinTried = false;

    PreviewView(Context c, int type, int index, boolean animated) {
        super(c);
        this.type = type;
        this.index = index;
        this.animated = animated;
        skinPaint.setFilterBitmap(false);   // píxeles nítidos, sin suavizar
        skinPaint.setAntiAlias(false);
        skinPaint.setDither(false);
        loadSkin(c);
    }

    private static synchronized void loadSkin(Context c) {
        if (skinTried) return;
        skinTried = true;
        try (InputStream in = c.getAssets().open("skin-soyhckrcitoo.png")) {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inScaled = false;
            skin = BitmapFactory.decodeStream(in, null, opts);
        } catch (Exception e) {
            skin = null; // sin asset se cae al dummy gris de bloques
        }
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        attached = true;
        if (animated) postInvalidateDelayed(16);
    }

    @Override protected void onDetachedFromWindow() {
        attached = false;
        super.onDetachedFromWindow();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth(), h = getHeight();
        if (w <= 0 || h <= 0) return;
        float t = animated
                ? (System.currentTimeMillis() - start) / 1000f
                : staticTime(Cosmetics.TYPE_IDS[type]);
        drawScene(canvas, w, h, t);
        if (animated && attached) postInvalidateDelayed(16);
    }

    /** Instante más bonito de cada escena para la miniatura estática. */
    private static float staticTime(String id) {
        switch (id) {
            case "muerte": return 2.45f;  // caído + fantasma + explosión
            case "kill": return 1.55f;    // dummy caído + rayo + bocadillo
            case "emote": return 0.32f;   // en lo alto del salto
            case "efecto": return 0.55f;  // anillos a media expansión
            case "aura": return 1.1f;
            default: return 0.9f;
        }
    }

    // ---------- utilidades de color / paint ----------

    private int col() { return Cosmetics.color(type, index); }

    /** 0 Common … 5 Exclusive, de la rareza real del catálogo. */
    private int rarityLevel() {
        switch (Cosmetics.rarity(index)) {
            case "Rare": return 1;
            case "Epic": return 2;
            case "Legendary": return 3;
            case "Mythic": return 4;
            case "Exclusive": return 5;
            default: return 0;
        }
    }

    private static int alpha(int color, int a) {
        return Color.argb(Math.max(0, Math.min(255, a)),
                Color.red(color), Color.green(color), Color.blue(color));
    }

    private static int scale(int color, float f) {
        return Color.rgb(
                Math.min(255, (int) (Color.red(color) * f)),
                Math.min(255, (int) (Color.green(color) * f)),
                Math.min(255, (int) (Color.blue(color) * f)));
    }

    private static int mix(int a, int b, float f) {
        return Color.rgb(
                (int) (Color.red(a) + (Color.red(b) - Color.red(a)) * f),
                (int) (Color.green(a) + (Color.green(b) - Color.green(a)) * f),
                (int) (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * f));
    }

    private void reset() {
        paint.reset();
        paint.setAntiAlias(true);
        paint.setStyle(Paint.Style.FILL);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
    }

    private void fill(int color) {
        reset();
        paint.setColor(color);
    }

    private void stroke(int color, float width) {
        reset();
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(width);
        paint.setColor(color);
    }

    /** Resplandor suave: capas concéntricas con alpha decreciente. */
    private void glow(Canvas c, float x, float y, float r, int color,
                      int peakAlpha) {
        for (int i = 4; i >= 1; i--) {
            fill(alpha(color, peakAlpha / (i + 1)));
            c.drawCircle(x, y, r * i / 2.2f, paint);
        }
    }

    private static float hash(int i, int seed) {
        double v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
        return (float) (v - Math.floor(v));
    }

    /** Estrella de 4 puntas (destello) centrada en (x,y). */
    private void sparkle(Canvas c, float x, float y, float r, int color) {
        Path p = new Path();
        p.moveTo(x, y - r);
        p.quadTo(x, y, x + r, y);
        p.quadTo(x, y, x, y + r);
        p.quadTo(x, y, x - r, y);
        p.quadTo(x, y, x, y - r);
        p.close();
        fill(color);
        c.drawPath(p, paint);
    }

    /** Destellos repartidos alrededor de un centro, parpadeando. */
    private void sparkles(Canvas c, float cx, float cy, float u, float t,
                          int count, float radius, int color, int seed) {
        for (int i = 0; i < count; i++) {
            float ang = hash(i, seed) * 6.283f + t * 0.25f;
            float dist = (0.45f + hash(i, seed + 7) * 0.75f) * radius * u;
            float x = cx + (float) Math.cos(ang) * dist;
            float y = cy + (float) Math.sin(ang) * dist * 0.82f;
            float tw = 0.5f + 0.5f * (float) Math.sin(t * 3.4f + i * 1.7f);
            float r = (1.1f + hash(i, seed + 13) * 1.8f) * u * (0.5f + tw);
            sparkle(c, x, y, r, alpha(mix(color, 0xFFFFFFFF, 0.55f),
                    (int) (90 + 150 * tw)));
        }
    }

    /** Partículas orbitando con estela y brillo. */
    private void orbit(Canvas c, float cx, float cy, float u, float t,
                       int color, float radius, int count, float speed) {
        for (int i = 0; i < count; i++) {
            double base = t * speed + i * (Math.PI * 2 / count);
            for (int trail = 3; trail >= 0; trail--) {
                double a = base - trail * 0.16;
                float px = cx + (float) Math.cos(a) * radius * u;
                float py = cy + (float) Math.sin(a) * radius * 0.52f * u;
                float size = (1.7f + (i % 3) * 0.65f) * u
                        * (1f - trail * 0.2f);
                int a255 = trail == 0 ? 255 : 130 - trail * 34;
                if (trail == 0) {
                    fill(alpha(color, 70));
                    c.drawCircle(px, py, size * 2.3f, paint);
                }
                fill(alpha(trail == 0 ? mix(color, 0xFFFFFFFF, 0.35f)
                        : color, a255));
                c.drawCircle(px, py, size, paint);
            }
        }
    }

    // ---------- personaje con la skin real ----------

    /**
     * Recorte frontal de la textura 64×64 a un rectángulo destino.
     * Caras frontales de la plantilla Minecraft (x, y, ancho, alto).
     */
    private void blit(Canvas c, int sx, int sy, int sw, int sh, RectF dst) {
        c.drawBitmap(skin, new Rect(sx, sy, sx + sw, sy + sh), dst,
                skinPaint);
    }

    /**
     * Personaje de frente con la skin real, pies en (cx, feetY).
     * s = píxeles de pantalla por píxel de skin. Proporciones
     * Minecraft: cabeza 8, torso 12, piernas 12 (total 32), ancho 16
     * con brazos. armDeg rota los brazos desde el hombro (emote).
     */
    private void drawSkinCharacter(Canvas c, float cx, float feetY, float s,
                                   float armDeg, boolean ghost) {
        if (skin == null) {
            drawDummy(c, cx, feetY, s, 0xFF8A97AD, false);
            return;
        }
        skinPaint.setAlpha(ghost ? 115 : 255);
        skinPaint.setColorFilter(ghost
                ? new PorterDuffColorFilter(0xFFDFF2FF,
                        PorterDuff.Mode.SRC_ATOP)
                : null);
        float legTop = feetY - 12 * s;
        float torsoTop = feetY - 24 * s;
        float headTop = feetY - 32 * s;
        float ov = 0.28f * s; // el overlay sobresale un poco, como en 3D

        // Piernas: derecha (4,20)+pantalón (4,36); izquierda frontal
        // (20,52)+pantalón (4,52). Ojo: (24,52)/(8,52) son el lateral.
        blit(c, 4, 20, 4, 12, new RectF(cx - 4 * s, legTop, cx, feetY));
        blit(c, 4, 36, 4, 12, new RectF(cx - 4 * s - ov, legTop - ov / 2,
                cx + ov / 2, feetY));
        blit(c, 20, 52, 4, 12, new RectF(cx, legTop, cx + 4 * s, feetY));
        blit(c, 4, 52, 4, 12, new RectF(cx - ov / 2, legTop - ov / 2,
                cx + 4 * s + ov, feetY));

        // Brazos (con rotación opcional desde el hombro)
        drawArm(c, cx - 8 * s, cx - 4 * s, torsoTop, s, ov,
                44, 20, 44, 36, armDeg, cx - 6 * s);
        drawArm(c, cx + 4 * s, cx + 8 * s, torsoTop, s, ov,
                36, 52, 52, 52, -armDeg, cx + 6 * s);

        // Torso (20,20) + chaqueta (20,36)
        blit(c, 20, 20, 8, 12, new RectF(cx - 4 * s, torsoTop,
                cx + 4 * s, legTop));
        blit(c, 20, 36, 8, 12, new RectF(cx - 4 * s - ov, torsoTop - ov / 2,
                cx + 4 * s + ov, legTop + ov / 2));

        // Cabeza (8,8) + overlay pelo/cuernos (40,8), un poco mayor
        float hov = 0.45f * s;
        blit(c, 8, 8, 8, 8, new RectF(cx - 4 * s, headTop,
                cx + 4 * s, torsoTop));
        blit(c, 40, 8, 8, 8, new RectF(cx - 4 * s - hov, headTop - hov,
                cx + 4 * s + hov, torsoTop + hov / 2));

        skinPaint.setAlpha(255);
        skinPaint.setColorFilter(null);
    }

    private void drawArm(Canvas c, float x0, float x1, float top, float s,
                         float ov, int bx, int by, int ox, int oy,
                         float deg, float shoulderX) {
        c.save();
        if (deg != 0f) c.rotate(deg, shoulderX, top + 1.5f * s);
        blit(c, bx, by, 4, 12, new RectF(x0, top, x1, top + 12 * s));
        blit(c, ox, oy, 4, 12, new RectF(x0 - ov / 2, top - ov / 2,
                x1 + ov / 2, top + 12 * s + ov / 2));
        c.restore();
    }

    /** Dummy gris con forma Minecraft (víctima de kill / fallback). */
    private void drawDummy(Canvas c, float cx, float feetY, float s,
                           int base, boolean dead) {
        int dark = scale(base, 0.68f);
        int darker = scale(base, 0.5f);
        fill(dark);   // piernas
        c.drawRect(cx - 4 * s, feetY - 12 * s, cx - 0.3f * s, feetY, paint);
        c.drawRect(cx + 0.3f * s, feetY - 12 * s, cx + 4 * s, feetY, paint);
        fill(base);   // brazos
        c.drawRect(cx - 8 * s, feetY - 24 * s, cx - 4 * s,
                feetY - 12 * s, paint);
        c.drawRect(cx + 4 * s, feetY - 24 * s, cx + 8 * s,
                feetY - 12 * s, paint);
        fill(scale(base, 0.85f)); // torso
        c.drawRect(cx - 4 * s, feetY - 24 * s, cx + 4 * s,
                feetY - 12 * s, paint);
        fill(mix(base, 0xFFFFFFFF, 0.18f)); // cabeza
        c.drawRect(cx - 4 * s, feetY - 32 * s, cx + 4 * s,
                feetY - 24 * s, paint);
        fill(darker); // pelo / borde superior
        c.drawRect(cx - 4 * s, feetY - 32 * s, cx + 4 * s,
                feetY - 30.4f * s, paint);
        // Ojos: normales o X si está caído
        float ey = feetY - 28.6f * s;
        if (dead) {
            stroke(0xFF232B3A, 0.55f * s);
            for (int side = -1; side <= 1; side += 2) {
                float ex = cx + side * 2 * s;
                c.drawLine(ex - s, ey - s, ex + s, ey + s, paint);
                c.drawLine(ex - s, ey + s, ex + s, ey - s, paint);
            }
        } else {
            fill(0xFF232B3A);
            c.drawRect(cx - 3 * s, ey - 0.6f * s, cx - 1 * s,
                    ey + 0.6f * s, paint);
            c.drawRect(cx + 1 * s, ey - 0.6f * s, cx + 3 * s,
                    ey + 0.6f * s, paint);
        }
        fill(darker); // boca
        c.drawRect(cx - 1.2f * s, feetY - 25.6f * s, cx + 1.2f * s,
                feetY - 24.9f * s, paint);
    }

    // ---------- escena ----------

    private void drawScene(Canvas c, float w, float h, float t) {
        float u = Math.min(w, h) / 100f;
        float cx = w / 2f;
        float ground = h * 0.905f;
        int color = col();
        int rarity = rarityLevel();
        int rarityColor = Cosmetics.rarityColor(Cosmetics.rarity(index));
        String id = Cosmetics.TYPE_IDS[type];

        // Recorte con esquinas redondeadas: tarjeta premium.
        Path clip = new Path();
        clip.addRoundRect(new RectF(0, 0, w, h), 7 * u, 7 * u,
                Path.Direction.CW);
        c.save();
        c.clipPath(clip);

        drawBackground(c, w, h, u, t, color, rarityColor);

        // Escala del personaje según escena (grande siempre).
        float s = 2.32f * u;
        float px = cx;              // centro del personaje
        if (id.equals("kill")) { px = cx - 17 * u; s = 2.15f * u; }
        if (id.equals("mascota")) px = cx - 9 * u;
        if (id.equals("badge")) px = cx - 8 * u;
        if (id.equals("meme") || id.equals("muerte")) s = 2.08f * u;

        float bounce = 0f;
        float shadowScale = 1f;
        if (id.equals("emote")) {
            bounce = -Math.abs((float) Math.sin(t * 4.6f)) * 9 * u;
            shadowScale = 1f - Math.abs(bounce) / (22 * u);
        } else if (animated && !id.equals("muerte")) {
            bounce = (float) Math.sin(t * 2.1f) * 0.7f * u; // respiración
        }
        float feetY = ground + bounce;

        drawPlatform(c, cx, ground, u, color, rarity);
        // Sombra del personaje en el suelo
        fill(alpha(0xFF000000, 130));
        c.drawOval(new RectF(px - 17 * u * shadowScale, ground - 2.4f * u,
                px + 17 * u * shadowScale, ground + 3.4f * u), paint);

        // Detrás del personaje
        switch (id) {
            case "capa": drawCape(c, px, feetY, u, s, t, color, rarity); break;
            case "alas": drawWings(c, px, feetY, u, s, t, color, rarity); break;
            case "mochila": drawBackpackBack(c, px, feetY, u, s, t, color); break;
            case "aura": drawAuraBack(c, px, feetY, u, t, color, rarity); break;
            case "efecto": drawEffectBack(c, px, feetY, u, t, color, rarity); break;
            default: break;
        }

        // Personaje (muerte: cae y sale el fantasma; kill: dummy)
        float armDeg = id.equals("emote")
                ? 135f + (float) Math.sin(t * 9.2f) * 22f : 0f;
        if (id.equals("muerte")) {
            drawDeath(c, px, ground, u, s, t, color, rarity);
        } else {
            drawSkinCharacter(c, px, feetY, s, armDeg, false);
        }
        if (id.equals("kill")) drawKill(c, px, cx, ground, u, s, t, color, rarity);

        // Delante / encima según tipo
        switch (id) {
            case "sombrero": drawHat(c, px, feetY, u, s, t, color, rarity); break;
            case "mascara": drawMask(c, px, feetY, u, s, t, color, rarity); break;
            case "mochila": drawBackpackFront(c, px, feetY, u, s, t, color); break;
            case "aura": drawAuraFront(c, px, feetY, u, t, color, rarity); break;
            case "accesorio": drawAccessory(c, px, feetY, u, t, color, rarity); break;
            case "mascota": drawPet(c, cx + 27 * u, ground, u, t, color, rarity); break;
            case "efecto": drawEffectFront(c, px, feetY, u, t, color, rarity); break;
            case "emote": drawEmoteFx(c, px, feetY, u, t, color, rarity); break;
            case "badge": drawBadge(c, cx + 29 * u, ground - 52 * u, u, t,
                    color, rarityColor, rarity); break;
            case "meme":
                drawBubble(c, px, ground - 32 * s - 13 * u, u,
                        Cosmetics.memeLine(index), color);
                sparkles(c, px, feetY - 34 * u, u, t, 6 + rarity * 2,
                        30f, color, index);
                orbit(c, px, feetY - 30 * u, u, t, color, 27f,
                        5 + rarity, 1.5f);
                break;
            default: break;
        }

        // Borde interior sutil con el color de rareza
        stroke(alpha(rarityColor, 90), 1.1f * u);
        c.drawRoundRect(new RectF(0.8f * u, 0.8f * u, w - 0.8f * u,
                h - 0.8f * u), 6.5f * u, 6.5f * u, paint);
        c.restore();
    }

    private void drawBackground(Canvas c, float w, float h, float u,
                                float t, int color, int rarityColor) {
        reset();
        paint.setShader(new LinearGradient(0, 0, 0, h,
                new int[]{mix(0xFF0A0F24, color, 0.16f),
                        0xFF0D1230,
                        mix(0xFF070A1A, color, 0.10f)},
                new float[]{0f, 0.55f, 1f}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, w, h, paint);
        reset();
        // Halo radial premium tras el personaje
        float cx = w / 2f, cy = h * 0.46f;
        paint.setShader(new RadialGradient(cx, cy, 52 * u,
                new int[]{alpha(mix(color, 0xFFFFFFFF, 0.25f), 120),
                        alpha(color, 55), alpha(color, 0)},
                new float[]{0f, 0.55f, 1f}, Shader.TileMode.CLAMP));
        c.drawCircle(cx, cy, 52 * u, paint);
        reset();
        // Anillo decorativo fino tras el personaje
        stroke(alpha(rarityColor, 60), 0.9f * u);
        c.drawCircle(cx, cy, 40 * u, paint);
        stroke(alpha(color, 36), 2.6f * u);
        c.drawCircle(cx, cy, 43.5f * u, paint);
        // Estrellitas deterministas con parpadeo
        for (int i = 0; i < 42; i++) {
            float x = hash(i, 3) * w;
            float y = hash(i, 11) * h * 0.82f;
            float tw = 0.45f + 0.55f * (float) Math.abs(
                    Math.sin(t * 1.6f + i * 2.3f));
            fill(alpha(0xFFFFFFFF, (int) (40 + 110 * tw)));
            c.drawCircle(x, y, (0.35f + hash(i, 17) * 0.55f) * u, paint);
        }
    }

    private void drawPlatform(Canvas c, float cx, float ground, float u,
                              int color, int rarity) {
        // Podio elíptico con degradado y borde brillante
        reset();
        paint.setShader(new LinearGradient(0, ground - 5 * u, 0,
                ground + 7 * u,
                new int[]{mix(0xFF2A3560, color, 0.35f), 0xFF111830},
                null, Shader.TileMode.CLAMP));
        c.drawOval(new RectF(cx - 42 * u, ground - 5 * u, cx + 42 * u,
                ground + 7 * u), paint);
        reset();
        stroke(alpha(color, 170), 1.3f * u);
        c.drawOval(new RectF(cx - 42 * u, ground - 5 * u, cx + 42 * u,
                ground + 7 * u), paint);
        stroke(alpha(mix(color, 0xFFFFFFFF, 0.5f), 90), 0.8f * u);
        c.drawOval(new RectF(cx - 33 * u, ground - 3.4f * u, cx + 33 * u,
                ground + 5.2f * u), paint);
        if (rarity >= 3) { // anillo extra para rarezas altas
            stroke(alpha(color, 70), 2.2f * u);
            c.drawOval(new RectF(cx - 47 * u, ground - 6.4f * u,
                    cx + 47 * u, ground + 8.6f * u), paint);
        }
    }

    // ---------- aura / efecto ----------

    private void drawAuraBack(Canvas c, float px, float feetY, float u,
                              float t, int color, int rarity) {
        float cy = feetY - 34 * u;
        glow(c, px, cy, 30 * u, color, 60 + rarity * 14);
        // Anillo orbital inclinado (detrás)
        stroke(alpha(color, 150), 1.6f * u);
        c.drawOval(new RectF(px - 31 * u, cy - 13 * u, px + 31 * u,
                cy + 13 * u), paint);
        stroke(alpha(mix(color, 0xFFFFFFFF, 0.4f), 80), 0.9f * u);
        c.drawOval(new RectF(px - 35 * u, cy - 15 * u, px + 35 * u,
                cy + 15 * u), paint);
        // Anillo en el suelo pulsante
        float pulse = 1f + (float) Math.sin(t * 3f) * 0.05f;
        stroke(alpha(color, 190), 1.8f * u);
        c.drawOval(new RectF(px - 26 * u * pulse, feetY - 4.5f * u * pulse,
                px + 26 * u * pulse, feetY + 4.5f * u * pulse), paint);
        orbit(c, px, cy, u, t, color, 31f, 10 + rarity * 3, 1.9f);
    }

    private void drawAuraFront(Canvas c, float px, float feetY, float u,
                               float t, int color, int rarity) {
        // Partículas que suben como llamas/espíritus
        for (int i = 0; i < 12 + rarity * 3; i++) {
            float phase = (t * 0.35f + hash(i, 23)) % 1f;
            float x = px + (hash(i, 29) - 0.5f) * 44 * u
                    + (float) Math.sin(t * 2.4f + i) * 2.4f * u;
            float y = feetY - phase * 78 * u;
            float size = (2.3f - phase * 1.5f) * u;
            int a = (int) (215 * (1f - phase));
            fill(alpha(color, a / 3));
            c.drawCircle(x, y, size * 2.2f, paint);
            fill(alpha(mix(color, 0xFFFFFFFF, 0.45f), a));
            c.drawCircle(x, y, size, paint);
        }
        sparkles(c, px, feetY - 40 * u, u, t, 5 + rarity * 2, 34f,
                color, index + 5);
    }

    private void drawEffectBack(Canvas c, float px, float feetY, float u,
                                float t, int color, int rarity) {
        glow(c, px, feetY - 32 * u, 26 * u, color, 70 + rarity * 12);
    }

    private void drawEffectFront(Canvas c, float px, float feetY, float u,
                                 float t, int color, int rarity) {
        float cy = feetY - 32 * u;
        // Anillos de onda expandiéndose
        for (int i = 0; i < 3 + (rarity >= 3 ? 1 : 0); i++) {
            float phase = (t * 0.75f + i / 3f) % 1f;
            stroke(alpha(color, (int) (220 * (1 - phase))),
                    (2.6f - phase * 1.4f) * u);
            float r = (9 + phase * 36) * u;
            c.drawOval(new RectF(px - r, cy - r * 0.86f, px + r,
                    cy + r * 0.86f), paint);
        }
        // Onda en el suelo
        float gp = (t * 0.75f) % 1f;
        stroke(alpha(mix(color, 0xFFFFFFFF, 0.3f),
                (int) (200 * (1 - gp))), 1.8f * u);
        c.drawOval(new RectF(px - (12 + gp * 34) * u, feetY - (2 + gp * 6) * u,
                px + (12 + gp * 34) * u, feetY + (2 + gp * 6) * u), paint);
        burst(c, px, cy, u, color, (t * 0.75f) % 1f, 16 + rarity * 3);
        orbit(c, px, cy, u, t, color, 25f, 8 + rarity * 2, 2.3f);
        sparkles(c, px, cy, u, t, 6 + rarity * 2, 36f, color, index + 9);
    }

    /** Explosión de partículas con gravedad y rayos cortos. */
    private void burst(Canvas c, float cx, float cy, float u, int color,
                       float phase, int count) {
        for (int i = 0; i < count; i++) {
            double a = i * 2.39996 + hash(i, 31) * 0.7;
            float dist = phase * (15 + hash(i, 37) * 26) * u;
            float x = cx + (float) Math.cos(a) * dist;
            float y = cy + (float) Math.sin(a) * dist * 0.9f
                    + phase * phase * 15 * u;
            float size = Math.max(0.4f, (2.7f - phase * 1.9f)) * u;
            int a255 = (int) (240 * (1 - phase));
            fill(alpha(color, a255 / 3));
            c.drawCircle(x, y, size * 2.1f, paint);
            fill(alpha(i % 3 == 0 ? mix(color, 0xFFFFFFFF, 0.6f) : color,
                    a255));
            c.drawCircle(x, y, size, paint);
        }
        // Rayos radiales en la primera mitad
        if (phase < 0.5f) {
            stroke(alpha(mix(color, 0xFFFFFFFF, 0.5f),
                    (int) (200 * (1 - phase * 2))), 1.5f * u);
            for (int i = 0; i < 8; i++) {
                double a = i * Math.PI / 4 + 0.4;
                float r0 = (6 + phase * 20) * u;
                float r1 = r0 + 9 * u;
                c.drawLine(cx + (float) Math.cos(a) * r0,
                        cy + (float) Math.sin(a) * r0,
                        cx + (float) Math.cos(a) * r1,
                        cy + (float) Math.sin(a) * r1, paint);
            }
        }
    }

    // ---------- capa / alas ----------

    private void drawCape(Canvas c, float px, float feetY, float u, float s,
                          float t, int color, int rarity) {
        float top = feetY - 23.5f * s;
        float wave = (float) Math.sin(t * 3.1f) * 3.4f * u;
        float wave2 = (float) Math.sin(t * 3.1f + 1.3f) * 4.4f * u;
        // Silueta ancha tras el cuerpo, dobladillo ondeando
        Path cape = new Path();
        cape.moveTo(px - 5 * s, top);
        cape.quadTo(px - 15.5f * s + wave, feetY - 13 * s,
                px - 13.5f * s + wave2, feetY - 1.5f * s);
        cape.quadTo(px - 7 * s, feetY - 4.5f * s + wave * 0.5f,
                px, feetY - 2.2f * s - wave * 0.4f);
        cape.quadTo(px + 7 * s, feetY - 4.5f * s - wave * 0.5f,
                px + 13.5f * s - wave2, feetY - 1.5f * s);
        cape.quadTo(px + 15.5f * s - wave, feetY - 13 * s,
                px + 5 * s, top);
        cape.quadTo(px, top + 2.4f * s, px - 5 * s, top);
        cape.close();
        glow(c, px, feetY - 14 * s, 24 * u, color, 46 + rarity * 10);
        reset();
        paint.setShader(new LinearGradient(px, top, px, feetY,
                new int[]{mix(color, 0xFFFFFFFF, 0.30f), color,
                        scale(color, 0.42f)},
                new float[]{0f, 0.45f, 1f}, Shader.TileMode.CLAMP));
        c.drawPath(cape, paint);
        reset();
        // Pliegues
        stroke(alpha(scale(color, 0.45f), 150), 1.1f * u);
        for (int i = -2; i <= 2; i++) {
            if (i == 0) continue;
            Path fold = new Path();
            fold.moveTo(px + i * 2.6f * s, top + 2 * s);
            fold.quadTo(px + i * 4.6f * s + wave * 0.6f, feetY - 12 * s,
                    px + i * 4.2f * s + wave2 * 0.7f, feetY - 3.4f * s);
            c.drawPath(fold, paint);
        }
        // Borde brillante
        stroke(alpha(mix(color, 0xFFFFFFFF, 0.65f), 215), 1.5f * u);
        c.drawPath(cape, paint);
        // Emblema luna/estrella en el centro bajo
        float ex = px, ey = feetY - 7.5f * s;
        fill(alpha(mix(color, 0xFFFFFFFF, 0.75f), 235));
        c.drawCircle(ex, ey, 2.5f * u, paint);
        fill(alpha(scale(color, 0.55f), 235));
        c.drawCircle(ex + 1.1f * u, ey - 0.7f * u, 2.1f * u, paint);
        sparkles(c, px, feetY - 16 * s, u, t, 5 + rarity * 2, 34f,
                color, index + 3);
        orbit(c, px, feetY - 6 * u, u, t, color, 24f, 6 + rarity, 1.6f);
    }

    private void drawWings(Canvas c, float px, float feetY, float u, float s,
                           float t, int color, int rarity) {
        float flap = (float) Math.sin(t * 5.2f) * 13f;
        glow(c, px, feetY - 18 * s, 26 * u, color, 52 + rarity * 12);
        for (int side = -1; side <= 1; side += 2) {
            c.save();
            c.translate(px, feetY - 20 * s);
            c.scale(side, 1f);
            c.rotate(-flap * 0.55f);
            // Tres filas de plumas, de atrás (oscura/grande) a delante
            for (int row = 0; row < 3; row++) {
                int feathers = 5 - row;
                float len = (30 - row * 6.5f) * u;
                int rowColor = row == 0 ? scale(color, 0.55f)
                        : row == 1 ? color : mix(color, 0xFFFFFFFF, 0.38f);
                for (int i = 0; i < feathers; i++) {
                    float ang = -52f + i * 17f + row * 7f;
                    c.save();
                    c.rotate(ang);
                    float fl = len * (1f - i * 0.07f);
                    Path feather = new Path();
                    feather.moveTo(2 * u, 0);
                    feather.quadTo(fl * 0.55f, -4.6f * u, fl, 0);
                    feather.quadTo(fl * 0.55f, 4.6f * u, 2 * u, 0);
                    feather.close();
                    reset();
                    paint.setShader(new LinearGradient(0, 0, fl, 0,
                            new int[]{alpha(scale(rowColor, 0.7f), 235),
                                    alpha(mix(rowColor, 0xFFFFFFFF, 0.35f),
                                            240)},
                            null, Shader.TileMode.CLAMP));
                    c.drawPath(feather, paint);
                    reset();
                    stroke(alpha(scale(rowColor, 0.5f), 120), 0.7f * u);
                    c.drawLine(3 * u, 0, fl * 0.92f, 0, paint);
                    c.restore();
                }
            }
            // Hombro / cobertura
            fill(mix(color, 0xFFFFFFFF, 0.25f));
            c.drawOval(new RectF(-2 * u, -6.5f * u, 13 * u, 6.5f * u),
                    paint);
            fill(alpha(0xFFFFFFFF, 120));
            c.drawOval(new RectF(1 * u, -5 * u, 9 * u, -0.5f * u), paint);
            c.restore();
        }
        sparkles(c, px, feetY - 20 * s, u, t, 6 + rarity * 2, 38f,
                color, index + 7);
    }

    // ---------- sombrero / máscara / mochila ----------

    private void drawHat(Canvas c, float px, float feetY, float u, float s,
                         float t, int color, int rarity) {
        float bob = (float) Math.sin(t * 2.4f) * 1.1f * u;
        float headTop = feetY - 32 * s + bob;
        float hw = 4.6f * s; // semiancho cabeza con overlay
        glow(c, px, headTop - 4 * u, 13 * u, color, 55 + rarity * 12);
        int variant = Math.abs(index) % 4;
        int light = mix(color, 0xFFFFFFFF, 0.35f);
        int dark = scale(color, 0.5f);
        if (variant == 1) {
            // Corona dorada con gemas
            int gold = mix(color, 0xFFFFD24D, 0.55f);
            Path crown = new Path();
            crown.moveTo(px - hw, headTop + 1.5f * u);
            crown.lineTo(px - hw, headTop - 6.5f * u);
            crown.lineTo(px - hw * 0.5f, headTop - 2.5f * u);
            crown.lineTo(px, headTop - 9.5f * u);
            crown.lineTo(px + hw * 0.5f, headTop - 2.5f * u);
            crown.lineTo(px + hw, headTop - 6.5f * u);
            crown.lineTo(px + hw, headTop + 1.5f * u);
            crown.close();
            reset();
            paint.setShader(new LinearGradient(0, headTop - 10 * u, 0,
                    headTop + 2 * u,
                    new int[]{mix(gold, 0xFFFFFFFF, 0.45f), gold,
                            scale(gold, 0.6f)},
                    null, Shader.TileMode.CLAMP));
            c.drawPath(crown, paint);
            reset();
            stroke(alpha(scale(gold, 0.45f), 200), 1f * u);
            c.drawPath(crown, paint);
            for (int i = -1; i <= 1; i++) {
                float gx = px + i * hw * 0.55f;
                fill(i == 0 ? color : rarityColorSafe());
                c.drawCircle(gx, headTop - 0.6f * u, 1.7f * u, paint);
                fill(alpha(0xFFFFFFFF, 190));
                c.drawCircle(gx - 0.5f * u, headTop - 1.2f * u, 0.55f * u,
                        paint);
            }
            fill(mix(gold, 0xFFFFFFFF, 0.5f));
            c.drawCircle(px, headTop - 10.3f * u, 1.5f * u, paint);
            c.drawCircle(px - hw, headTop - 7.3f * u, 1.2f * u, paint);
            c.drawCircle(px + hw, headTop - 7.3f * u, 1.2f * u, paint);
        } else if (variant == 2) {
            // Gorra con visera y botón
            reset();
            paint.setShader(new LinearGradient(0, headTop - 8 * u, 0,
                    headTop + 2 * u, new int[]{light, color, dark},
                    null, Shader.TileMode.CLAMP));
            Path cap = new Path();
            cap.moveTo(px - hw - 0.6f * u, headTop + 1.2f * u);
            cap.quadTo(px - hw, headTop - 7.5f * u, px, headTop - 7.8f * u);
            cap.quadTo(px + hw, headTop - 7.5f * u, px + hw + 0.6f * u,
                    headTop + 1.2f * u);
            cap.close();
            c.drawPath(cap, paint);
            reset();
            fill(dark);
            c.drawRoundRect(new RectF(px - hw - 4.5f * u, headTop + 0.4f * u,
                    px + hw + 4.5f * u, headTop + 3.4f * u),
                    1.6f * u, 1.6f * u, paint);
            fill(light);
            c.drawCircle(px, headTop - 7.8f * u, 1.6f * u, paint);
            stroke(alpha(dark, 160), 0.9f * u);
            c.drawLine(px, headTop - 7.6f * u, px - hw * 0.7f,
                    headTop + 0.8f * u, paint);
            c.drawLine(px, headTop - 7.6f * u, px + hw * 0.7f,
                    headTop + 0.8f * u, paint);
            sparkle(c, px, headTop - 4 * u, 2.6f * u,
                    alpha(0xFFFFFFFF, 220));
        } else if (variant == 3) {
            // Sombrero de mago con estrellas
            Path cone = new Path();
            cone.moveTo(px - hw * 0.92f, headTop + 1 * u);
            cone.quadTo(px - hw * 0.4f, headTop - 9 * u,
                    px + 3.4f * u, headTop - 13.2f * u);
            cone.quadTo(px + hw * 0.55f, headTop - 8 * u,
                    px + hw * 0.92f, headTop + 1 * u);
            cone.close();
            reset();
            paint.setShader(new LinearGradient(px - hw, headTop, px + hw,
                    headTop, new int[]{dark, color, light},
                    null, Shader.TileMode.CLAMP));
            c.drawPath(cone, paint);
            reset();
            fill(dark);
            c.drawRoundRect(new RectF(px - hw - 4.2f * u, headTop - 0.6f * u,
                    px + hw + 4.2f * u, headTop + 2.8f * u),
                    1.8f * u, 1.8f * u, paint);
            fill(mix(color, 0xFFFFD24D, 0.5f));
            c.drawRect(px - hw * 0.95f, headTop - 2.6f * u,
                    px + hw * 0.95f, headTop - 0.4f * u, paint);
            sparkle(c, px - 3 * u, headTop - 7 * u, 2.2f * u,
                    alpha(0xFFFFE9A8, 240));
            sparkle(c, px + 2.6f * u, headTop - 11 * u, 1.7f * u,
                    alpha(0xFFFFFFFF, 230));
            fill(light);
            c.drawCircle(px + 3.6f * u, headTop - 13.5f * u, 1.7f * u,
                    paint);
        } else {
            // Chistera premium con banda y gema
            reset();
            paint.setShader(new LinearGradient(px - hw, 0, px + hw, 0,
                    new int[]{dark, color, light, color},
                    new float[]{0f, 0.35f, 0.62f, 1f},
                    Shader.TileMode.CLAMP));
            c.drawRoundRect(new RectF(px - hw * 0.88f, headTop - 12.5f * u,
                    px + hw * 0.88f, headTop + 1.2f * u),
                    2 * u, 2 * u, paint);
            reset();
            fill(dark);
            c.drawRoundRect(new RectF(px - hw - 4.6f * u, headTop - 0.4f * u,
                    px + hw + 4.6f * u, headTop + 3.2f * u),
                    1.8f * u, 1.8f * u, paint);
            fill(mix(color, 0xFFFFD24D, 0.45f));
            c.drawRect(px - hw * 0.88f, headTop - 3.6f * u,
                    px + hw * 0.88f, headTop - 0.6f * u, paint);
            Path gem = new Path();
            gem.moveTo(px, headTop - 3.4f * u);
            gem.lineTo(px + 1.9f * u, headTop - 2.1f * u);
            gem.lineTo(px, headTop - 0.8f * u);
            gem.lineTo(px - 1.9f * u, headTop - 2.1f * u);
            gem.close();
            fill(mix(color, 0xFFFFFFFF, 0.55f));
            c.drawPath(gem, paint);
            fill(alpha(0xFFFFFFFF, 110));
            c.drawRoundRect(new RectF(px - hw * 0.62f, headTop - 11.8f * u,
                    px - hw * 0.28f, headTop - 4.2f * u),
                    1.2f * u, 1.2f * u, paint);
        }
        sparkles(c, px, headTop - 6 * u, u, t, 4 + rarity * 2, 19f,
                color, index + 15);
    }

    private int rarityColorSafe() {
        return Cosmetics.rarityColor(Cosmetics.rarity(index));
    }

    private void drawMask(Canvas c, float px, float feetY, float u, float s,
                          float t, int color, int rarity) {
        float headTop = feetY - 32 * s;
        float hw = 4.6f * s;
        int variant = Math.abs(index) % 3;
        int light = mix(color, 0xFFFFFFFF, 0.35f);
        int dark = scale(color, 0.48f);
        glow(c, px, headTop + 4 * s, 12 * u, color, 48 + rarity * 10);
        if (variant == 2) { // orejitas
            for (int side = -1; side <= 1; side += 2) {
                Path ear = new Path();
                ear.moveTo(px + side * hw * 0.95f, headTop + 1.2f * u);
                ear.lineTo(px + side * hw * 0.82f, headTop - 5.2f * u);
                ear.lineTo(px + side * hw * 0.30f, headTop - 0.4f * u);
                ear.close();
                fill(color);
                c.drawPath(ear, paint);
                Path inner = new Path();
                inner.moveTo(px + side * hw * 0.82f, headTop + 0.2f * u);
                inner.lineTo(px + side * hw * 0.76f, headTop - 3.4f * u);
                inner.lineTo(px + side * hw * 0.48f, headTop - 0.2f * u);
                inner.close();
                fill(mix(color, 0xFFFFB3D9, 0.55f));
                c.drawPath(inner, paint);
            }
        }
        float maskTop = variant == 1 ? headTop + 0.6f * s
                : headTop + 2.4f * s;
        float maskBot = variant == 1 ? headTop + 7.6f * s
                : headTop + 5.6f * s;
        reset();
        paint.setShader(new LinearGradient(0, maskTop, 0, maskBot,
                new int[]{light, color, dark}, null, Shader.TileMode.CLAMP));
        RectF mask = new RectF(px - hw - 0.5f * u, maskTop,
                px + hw + 0.5f * u, maskBot);
        c.drawRoundRect(mask, 3.2f * u, 3.2f * u, paint);
        reset();
        stroke(alpha(mix(color, 0xFFFFFFFF, 0.6f), 200), 1.1f * u);
        c.drawRoundRect(mask, 3.2f * u, 3.2f * u, paint);
        // Ojos brillantes
        float ey = headTop + 4.1f * s;
        for (int side = -1; side <= 1; side += 2) {
            float ex = px + side * 2 * s;
            fill(alpha(color, 110));
            c.drawOval(new RectF(ex - 1.7f * s, ey - 1.1f * s,
                    ex + 1.7f * s, ey + 1.1f * s), paint);
            fill(0xFF0A0F1C);
            c.drawOval(new RectF(ex - 1.25f * s, ey - 0.75f * s,
                    ex + 1.25f * s, ey + 0.75f * s), paint);
            fill(mix(color, 0xFFFFFFFF, 0.75f));
            c.drawCircle(ex, ey, 0.52f * s, paint);
            fill(0xFFFFFFFF);
            c.drawCircle(ex - 0.2f * s, ey - 0.25f * s, 0.2f * s, paint);
        }
        if (variant == 1) { // sonrisa y mejillas
            stroke(alpha(0xFF0A0F1C, 210), 1.1f * u);
            c.drawArc(new RectF(px - 2.2f * s, headTop + 5.2f * s,
                    px + 2.2f * s, headTop + 7.6f * s), 15, 150, false,
                    paint);
            fill(alpha(0xFFFF9EBB, 150));
            c.drawCircle(px - 3.3f * s, headTop + 6.1f * s, 0.85f * s,
                    paint);
            c.drawCircle(px + 3.3f * s, headTop + 6.1f * s, 0.85f * s,
                    paint);
        }
        // Gema central + destellos
        sparkle(c, px, maskTop + 1.4f * u, 2.4f * u,
                alpha(0xFFFFFFFF, 235));
        sparkles(c, px, headTop + 4 * s, u, t, 4 + rarity * 2, 18f,
                color, index + 21);
    }

    private void drawBackpackBack(Canvas c, float px, float feetY, float u,
                                  float s, float t, int color) {
        float top = feetY - 25.5f * s;
        float bot = feetY - 10.5f * s;
        glow(c, px, (top + bot) / 2, 18 * u, color, 50);
        // Cuerpo asomando por ambos lados del torso
        reset();
        paint.setShader(new LinearGradient(px - 21 * u, 0, px + 21 * u, 0,
                new int[]{scale(color, 0.5f), color,
                        mix(color, 0xFFFFFFFF, 0.3f), color,
                        scale(color, 0.5f)},
                null, Shader.TileMode.CLAMP));
        c.drawRoundRect(new RectF(px - 21 * u, top, px + 21 * u, bot),
                5 * u, 5 * u, paint);
        reset();
        stroke(alpha(mix(color, 0xFFFFFFFF, 0.55f), 190), 1.2f * u);
        c.drawRoundRect(new RectF(px - 21 * u, top, px + 21 * u, bot),
                5 * u, 5 * u, paint);
        // Bolsillos laterales con cremallera brillante
        for (int side = -1; side <= 1; side += 2) {
            float x0 = side < 0 ? px - 20.6f * u : px + 16.2f * u;
            fill(alpha(scale(color, 0.62f), 240));
            c.drawRoundRect(new RectF(x0, feetY - 17 * s,
                    x0 + 4.4f * u, feetY - 11.5f * s),
                    1.8f * u, 1.8f * u, paint);
            stroke(alpha(0xFFFFFFFF, 170), 0.8f * u);
            c.drawLine(x0 + 0.7f * u, feetY - 15.6f * s,
                    x0 + 3.7f * u, feetY - 15.6f * s, paint);
        }
        // Asa superior + antena con orbe
        stroke(scale(color, 0.65f), 2f * u);
        c.drawArc(new RectF(px - 4.5f * u, top - 5 * u, px + 4.5f * u,
                top + 3 * u), 180, 180, false, paint);
        float sway = (float) Math.sin(t * 2.8f) * 2 * u;
        stroke(alpha(mix(color, 0xFFFFFFFF, 0.4f), 220), 1.1f * u);
        c.drawLine(px + 15 * u, top + 1 * u, px + 19 * u + sway,
                top - 8 * u, paint);
        glow(c, px + 19 * u + sway, top - 9 * u, 3.4f * u, color, 130);
        fill(mix(color, 0xFFFFFFFF, 0.5f));
        c.drawCircle(px + 19 * u + sway, top - 9 * u, 2.3f * u, paint);
        fill(0xFFFFFFFF);
        c.drawCircle(px + 18.3f * u + sway, top - 9.8f * u, 0.8f * u, paint);
    }

    private void drawBackpackFront(Canvas c, float px, float feetY, float u,
                                   float s, float t, int color) {
        // Correas sobre el torso con hebillas (se lee "mochila" de frente)
        float top = feetY - 23.6f * s;
        float bot = feetY - 12.4f * s;
        for (int side = -1; side <= 1; side += 2) {
            float x = px + side * 2.9f * s;
            reset();
            paint.setShader(new LinearGradient(x - 1.6f * u, 0,
                    x + 1.6f * u, 0,
                    new int[]{scale(color, 0.55f), color,
                            mix(color, 0xFFFFFFFF, 0.3f)},
                    null, Shader.TileMode.CLAMP));
            c.drawRoundRect(new RectF(x - 1.6f * u, top, x + 1.6f * u, bot),
                    1.4f * u, 1.4f * u, paint);
            reset();
            // Hebilla dorada
            fill(mix(color, 0xFFFFD24D, 0.55f));
            c.drawRoundRect(new RectF(x - 2f * u, feetY - 16.4f * s,
                    x + 2f * u, feetY - 14.6f * s), 0.9f * u, 0.9f * u,
                    paint);
            fill(scale(color, 0.5f));
            c.drawRoundRect(new RectF(x - 1f * u, feetY - 16f * s,
                    x + 1f * u, feetY - 15f * s), 0.6f * u, 0.6f * u, paint);
        }
        // Correa de pecho con gema
        fill(scale(color, 0.7f));
        c.drawRoundRect(new RectF(px - 2.9f * s, feetY - 19.6f * s,
                px + 2.9f * s, feetY - 18.2f * s), 1f * u, 1f * u, paint);
        sparkle(c, px, feetY - 18.9f * s, 2.5f * u,
                alpha(mix(color, 0xFFFFFFFF, 0.7f), 240));
        sparkles(c, px, feetY - 18 * s, u, t, 4 + rarityLevel() * 2, 24f,
                color, index + 27);
    }

    // ---------- accesorio / mascota / emote / badge ----------

    private void drawAccessory(Canvas c, float px, float feetY, float u,
                               float t, int color, int rarity) {
        float a = t * 2.0f;
        float ox = px + (float) Math.cos(a) * 27 * u;
        float oy = feetY - 42 * u + (float) Math.sin(a) * 11 * u;
        // Estela
        for (int i = 6; i >= 1; i--) {
            float ta = a - i * 0.14f;
            float tx = px + (float) Math.cos(ta) * 27 * u;
            float ty = feetY - 42 * u + (float) Math.sin(ta) * 11 * u;
            fill(alpha(color, 120 - i * 16));
            c.drawCircle(tx, ty, (3.6f - i * 0.42f) * u, paint);
        }
        glow(c, ox, oy, 7.5f * u, color, 140 + rarity * 16);
        int variant = Math.abs(index) % 3;
        if (variant == 1) {
            // Gema facetada girando
            c.save();
            c.translate(ox, oy);
            c.rotate((float) Math.sin(t * 2.6f) * 18f);
            Path gem = new Path();
            gem.moveTo(0, -7 * u);
            gem.lineTo(5.2f * u, -1.6f * u);
            gem.lineTo(0, 7.4f * u);
            gem.lineTo(-5.2f * u, -1.6f * u);
            gem.close();
            reset();
            paint.setShader(new LinearGradient(-5 * u, -7 * u, 5 * u, 7 * u,
                    new int[]{mix(color, 0xFFFFFFFF, 0.65f), color,
                            scale(color, 0.45f)},
                    null, Shader.TileMode.CLAMP));
            c.drawPath(gem, paint);
            reset();
            stroke(alpha(0xFFFFFFFF, 200), 0.9f * u);
            c.drawLine(-5.2f * u, -1.6f * u, 5.2f * u, -1.6f * u, paint);
            c.drawLine(0, -7 * u, 0, 7.4f * u, paint);
            c.restore();
        } else if (variant == 2) {
            // Estrella dorada
            Path star = new Path();
            for (int i = 0; i < 10; i++) {
                double ang = -Math.PI / 2 + i * Math.PI / 5
                        + Math.sin(t * 2.2f) * 0.25;
                float r = (i % 2 == 0 ? 7.6f : 3.4f) * u;
                float x = ox + (float) Math.cos(ang) * r;
                float y = oy + (float) Math.sin(ang) * r;
                if (i == 0) star.moveTo(x, y); else star.lineTo(x, y);
            }
            star.close();
            reset();
            paint.setShader(new LinearGradient(ox, oy - 8 * u, ox,
                    oy + 8 * u,
                    new int[]{mix(color, 0xFFFFE9A8, 0.65f), color,
                            scale(color, 0.55f)},
                    null, Shader.TileMode.CLAMP));
            c.drawPath(star, paint);
            reset();
            stroke(alpha(mix(color, 0xFFFFFFFF, 0.6f), 210), 1f * u);
            c.drawPath(star, paint);
        } else {
            // Orbe con anillo tipo Saturno
            reset();
            paint.setShader(new RadialGradient(ox - 2 * u, oy - 2.4f * u,
                    7 * u,
                    new int[]{mix(color, 0xFFFFFFFF, 0.75f), color,
                            scale(color, 0.45f)},
                    null, Shader.TileMode.CLAMP));
            c.drawCircle(ox, oy, 5.6f * u, paint);
            reset();
            stroke(alpha(mix(color, 0xFFFFFFFF, 0.55f), 220), 1.5f * u);
            c.save();
            c.rotate(-18f, ox, oy);
            c.drawOval(new RectF(ox - 10 * u, oy - 3.2f * u, ox + 10 * u,
                    oy + 3.2f * u), paint);
            c.restore();
            fill(alpha(0xFFFFFFFF, 220));
            c.drawCircle(ox - 2 * u, oy - 2.4f * u, 1.5f * u, paint);
        }
        sparkles(c, ox, oy, u, t, 4 + rarity * 2, 15f, color, index + 33);
        orbit(c, px, feetY - 30 * u, u, t, color, 24f, 5 + rarity, 1.4f);
    }

    private void drawPet(Canvas c, float petX, float ground, float u,
                         float t, int color, int rarity) {
        float hop = Math.abs((float) Math.sin(t * 4.2f)) * 6 * u;
        float py = ground - hop;
        int variant = Math.abs(index) % 3;
        // Sombra
        fill(alpha(0xFF000000, 110));
        c.drawOval(new RectF(petX - 9 * u, ground - 1.6f * u,
                petX + 9 * u, ground + 2.6f * u), paint);
        // Estela de huellitas / corazones
        for (int i = 0; i < 4; i++) {
            float phase = (t * 0.8f + i / 4f) % 1f;
            float hx = petX - 12 * u - phase * 10 * u;
            float hy = ground - 4 * u - phase * 16 * u
                    + (float) Math.sin(phase * 9f) * 2 * u;
            fill(alpha(mix(color, 0xFFFFB3D9, 0.4f),
                    (int) (190 * (1 - phase))));
            c.drawCircle(hx - 1.1f * u, hy, 1.5f * u, paint);
            c.drawCircle(hx + 1.1f * u, hy, 1.5f * u, paint);
            Path heart = new Path();
            heart.moveTo(hx - 2.4f * u, hy + 0.6f * u);
            heart.lineTo(hx + 2.4f * u, hy + 0.6f * u);
            heart.lineTo(hx, hy + 3.6f * u);
            heart.close();
            c.drawPath(heart, paint);
        }
        glow(c, petX, py - 9 * u, 12 * u, color, 70 + rarity * 12);
        // Cola moviéndose
        float wag = (float) Math.sin(t * 9f) * 3.4f * u;
        stroke(color, 3f * u);
        Path tail = new Path();
        tail.moveTo(petX + 8 * u, py - 5 * u);
        tail.quadTo(petX + 14 * u, py - 8 * u + wag,
                petX + 15 * u, py - 14 * u + wag);
        c.drawPath(tail, paint);
        fill(mix(color, 0xFFFFFFFF, 0.55f));
        c.drawCircle(petX + 15 * u, py - 14 * u + wag, 2.4f * u, paint);
        // Orejas / cuernos según variante
        for (int side = -1; side <= 1; side += 2) {
            if (variant == 1) { // cuernitos
                Path horn = new Path();
                horn.moveTo(petX + side * 6.5f * u, py - 16 * u);
                horn.quadTo(petX + side * 10 * u, py - 21 * u,
                        petX + side * 8 * u, py - 24 * u);
                horn.quadTo(petX + side * 5 * u, py - 20 * u,
                        petX + side * 4 * u, py - 17 * u);
                horn.close();
                fill(mix(color, 0xFFFFD24D, 0.5f));
                c.drawPath(horn, paint);
            } else { // orejas puntiagudas
                Path ear = new Path();
                ear.moveTo(petX + side * 8.6f * u, py - 14 * u);
                ear.lineTo(petX + side * 8 * u, py - 22.5f * u);
                ear.lineTo(petX + side * 3.4f * u, py - 17.5f * u);
                ear.close();
                fill(scale(color, 0.8f));
                c.drawPath(ear, paint);
                Path inner = new Path();
                inner.moveTo(petX + side * 7.2f * u, py - 15.4f * u);
                inner.lineTo(petX + side * 7 * u, py - 20 * u);
                inner.lineTo(petX + side * 4.8f * u, py - 17 * u);
                inner.close();
                fill(mix(color, 0xFFFFB3D9, 0.6f));
                c.drawPath(inner, paint);
            }
        }
        // Cuerpo redondito con degradado y barriga clara
        reset();
        paint.setShader(new LinearGradient(0, py - 19 * u, 0, py,
                new int[]{mix(color, 0xFFFFFFFF, 0.38f), color,
                        scale(color, 0.58f)},
                null, Shader.TileMode.CLAMP));
        c.drawRoundRect(new RectF(petX - 9.5f * u, py - 19 * u,
                petX + 9.5f * u, py), 7 * u, 7 * u, paint);
        reset();
        fill(alpha(0xFFFFFFFF, 165));
        c.drawOval(new RectF(petX - 5 * u, py - 9.5f * u, petX + 5 * u,
                py - 0.6f * u), paint);
        // Patitas
        fill(scale(color, 0.62f));
        c.drawRoundRect(new RectF(petX - 8 * u, py - 3.4f * u,
                petX - 2.4f * u, py + 0.4f * u), 1.6f * u, 1.6f * u, paint);
        c.drawRoundRect(new RectF(petX + 2.4f * u, py - 3.4f * u,
                petX + 8 * u, py + 0.4f * u), 1.6f * u, 1.6f * u, paint);
        // Cara: ojos grandes con brillo, hocico, mejillas
        for (int side = -1; side <= 1; side += 2) {
            float ex = petX + side * 3.8f * u;
            fill(0xFF14102A);
            c.drawOval(new RectF(ex - 1.7f * u, py - 14.6f * u,
                    ex + 1.7f * u, py - 10.2f * u), paint);
            fill(0xFFFFFFFF);
            c.drawCircle(ex - 0.55f * u, py - 13.6f * u, 0.65f * u, paint);
            c.drawCircle(ex + 0.6f * u, py - 11.4f * u, 0.38f * u, paint);
            fill(alpha(0xFFFF9EBB, 170));
            c.drawCircle(petX + side * 6.8f * u, py - 9.6f * u, 1.7f * u,
                    paint);
        }
        fill(0xFF14102A);
        c.drawOval(new RectF(petX - 1.2f * u, py - 10.6f * u,
                petX + 1.2f * u, py - 8.8f * u), paint);
        stroke(alpha(0xFF14102A, 220), 0.9f * u);
        c.drawArc(new RectF(petX - 2.6f * u, py - 10.4f * u,
                petX, py - 7.4f * u), 20, 130, false, paint);
        c.drawArc(new RectF(petX, py - 10.4f * u, petX + 2.6f * u,
                py - 7.4f * u), 30, 130, false, paint);
        // Collar con gema
        stroke(mix(color, 0xFFFFD24D, 0.45f), 1.7f * u);
        c.drawArc(new RectF(petX - 6.5f * u, py - 12.5f * u,
                petX + 6.5f * u, py - 4.5f * u), 25, 130, false, paint);
        sparkle(c, petX, py - 5.6f * u, 2.6f * u,
                alpha(mix(color, 0xFFFFFFFF, 0.75f), 245));
        orbit(c, petX, py - 10 * u, u, t * 1.3f, color, 15f,
                5 + rarity, 2.2f);
    }

    private void drawEmoteFx(Canvas c, float px, float feetY, float u,
                             float t, int color, int rarity) {
        // Arcos de movimiento
        stroke(alpha(color, 130), 1.6f * u);
        float r = 30 * u + (float) Math.sin(t * 4.6f) * 3 * u;
        c.drawArc(new RectF(px - r, feetY - 38 * u - r * 0.7f, px + r,
                feetY - 38 * u + r * 0.7f), 200, 55, false, paint);
        c.drawArc(new RectF(px - r, feetY - 38 * u - r * 0.7f, px + r,
                feetY - 38 * u + r * 0.7f), -75, 55, false, paint);
        // Notas musicales flotando
        reset();
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextAlign(Paint.Align.CENTER);
        String[] notes = {"♪", "♫", "♪", "♬"};
        for (int i = 0; i < notes.length; i++) {
            float phase = (t * 0.45f + i / (float) notes.length) % 1f;
            float side = i % 2 == 0 ? -1 : 1;
            float nx = px + side * (22 + phase * 9) * u
                    + (float) Math.sin(t * 3f + i * 2f) * 2.4f * u;
            float ny = feetY - (46 + phase * 34) * u;
            paint.setTextSize((10 + (i % 2) * 3.5f) * u);
            paint.setColor(alpha(i % 2 == 0 ? color
                    : mix(color, 0xFFFFFFFF, 0.45f),
                    (int) (245 * (1f - phase * 0.75f))));
            c.drawText(notes[i], nx, ny, paint);
        }
        sparkles(c, px, feetY - 42 * u, u, t, 7 + rarity * 2, 34f,
                color, index + 39);
        orbit(c, px, feetY - 26 * u, u, t, color, 26f, 7 + rarity, 2.4f);
    }

    private void drawBadge(Canvas c, float bx, float by, float u, float t,
                           int color, int rarityColor, int rarity) {
        float bob = (float) Math.sin(t * 2.2f) * 2.2f * u;
        by += bob;
        int gold = mix(color, 0xFFFFD24D, 0.62f);
        glow(c, bx, by, 17 * u, gold, 90 + rarity * 16);
        // Cintas
        for (int side = -1; side <= 1; side += 2) {
            Path ribbon = new Path();
            ribbon.moveTo(bx + side * 3 * u, by + 10 * u);
            ribbon.lineTo(bx + side * 9.5f * u, by + 13 * u);
            ribbon.lineTo(bx + side * 7.5f * u, by + 23 * u);
            ribbon.lineTo(bx + side * 4.5f * u, by + 19.5f * u);
            ribbon.lineTo(bx + side * 1.5f * u, by + 23 * u);
            ribbon.close();
            fill(side < 0 ? scale(color, 0.75f) : color);
            c.drawPath(ribbon, paint);
        }
        // Escudo
        Path shield = new Path();
        shield.moveTo(bx, by - 15 * u);
        shield.lineTo(bx + 12.5f * u, by - 10 * u);
        shield.lineTo(bx + 12.5f * u, by + 3 * u);
        shield.quadTo(bx + 12.5f * u, by + 12 * u, bx, by + 16.5f * u);
        shield.quadTo(bx - 12.5f * u, by + 12 * u, bx - 12.5f * u,
                by + 3 * u);
        shield.lineTo(bx - 12.5f * u, by - 10 * u);
        shield.close();
        reset();
        paint.setShader(new LinearGradient(bx - 12 * u, by - 15 * u,
                bx + 12 * u, by + 16 * u,
                new int[]{mix(gold, 0xFFFFFFFF, 0.55f), gold,
                        scale(gold, 0.55f)},
                null, Shader.TileMode.CLAMP));
        c.drawPath(shield, paint);
        reset();
        // Escudo interior con el color del cosmético
        Path inner = new Path();
        inner.moveTo(bx, by - 11.4f * u);
        inner.lineTo(bx + 9.2f * u, by - 7.4f * u);
        inner.lineTo(bx + 9.2f * u, by + 2.6f * u);
        inner.quadTo(bx + 9.2f * u, by + 9.4f * u, bx, by + 13 * u);
        inner.quadTo(bx - 9.2f * u, by + 9.4f * u, bx - 9.2f * u,
                by + 2.6f * u);
        inner.lineTo(bx - 9.2f * u, by - 7.4f * u);
        inner.close();
        reset();
        paint.setShader(new LinearGradient(0, by - 11 * u, 0, by + 13 * u,
                new int[]{mix(color, 0xFFFFFFFF, 0.3f), color,
                        scale(color, 0.5f)},
                null, Shader.TileMode.CLAMP));
        c.drawPath(inner, paint);
        reset();
        stroke(alpha(mix(gold, 0xFFFFFFFF, 0.7f), 230), 1.3f * u);
        c.drawPath(shield, paint);
        // Estrella central
        Path star = new Path();
        for (int i = 0; i < 10; i++) {
            double ang = -Math.PI / 2 + i * Math.PI / 5;
            float r = (i % 2 == 0 ? 7.4f : 3.2f) * u;
            float x = bx + (float) Math.cos(ang) * r;
            float y = by + 0.6f * u + (float) Math.sin(ang) * r;
            if (i == 0) star.moveTo(x, y); else star.lineTo(x, y);
        }
        star.close();
        fill(mix(gold, 0xFFFFFFFF, 0.35f));
        c.drawPath(star, paint);
        stroke(alpha(scale(gold, 0.5f), 200), 0.9f * u);
        c.drawPath(star, paint);
        // Destello que barre el escudo
        c.save();
        c.clipPath(shield);
        float sweep = ((t * 0.55f) % 1.6f) / 1.6f;
        float sx = bx - 20 * u + sweep * 40 * u;
        reset();
        paint.setShader(new LinearGradient(sx - 6 * u, 0, sx + 6 * u, 0,
                new int[]{alpha(0xFFFFFFFF, 0), alpha(0xFFFFFFFF, 130),
                        alpha(0xFFFFFFFF, 0)},
                null, Shader.TileMode.CLAMP));
        c.save();
        c.rotate(18f, bx, by);
        c.drawRect(bx - 22 * u, by - 22 * u, bx + 22 * u, by + 22 * u,
                paint);
        c.restore();
        c.restore();
        reset();
        // Puntitos de laurel + destellos de rareza
        for (int i = 0; i < 7; i++) {
            double ang = Math.PI * (0.15 + i * 0.117);
            fill(alpha(rarityColor, 220));
            c.drawCircle(bx + (float) Math.cos(ang) * 16.5f * u,
                    by + 2 * u + (float) Math.sin(ang) * 15 * u,
                    1.25f * u, paint);
        }
        sparkles(c, bx, by, u, t, 5 + rarity * 2, 22f, gold, index + 45);
    }

    // ---------- muerte / kill / bocadillo ----------

    private void drawDeath(Canvas c, float px, float ground, float u,
                           float s, float t, int color, int rarity) {
        float phase = (t % 3.2f) / 3.2f;
        if (phase < 0.28f) {
            float shake = phase > 0.2f
                    ? (float) Math.sin(t * 55f) * 0.9f * u : 0f;
            drawSkinCharacter(c, px + shake, ground, s, 0f, false);
            if (phase > 0.2f) {
                sparkle(c, px + 13 * u, ground - 30 * s, 3.4f * u,
                        alpha(0xFFFFE9A8, 240));
            }
            return;
        }
        float fall = Math.min(1f, (phase - 0.28f) / 0.16f);
        float ease = fall * fall;
        c.save();
        c.rotate(-88f * ease, px, ground);
        drawSkinCharacter(c, px, ground, s, 0f, false);
        c.restore();
        if (phase > 0.42f) {
            float burstPhase = Math.min(1f, (phase - 0.42f) / 0.4f);
            burst(c, px - 26 * u, ground - 10 * u, u, color, burstPhase,
                    18 + rarity * 3);
            // Anillo de onda en el suelo
            stroke(alpha(color, (int) (200 * (1 - burstPhase))),
                    1.8f * u);
            c.drawOval(new RectF(px - (10 + burstPhase * 34) * u,
                    ground - (2 + burstPhase * 6) * u,
                    px + (10 + burstPhase * 34) * u,
                    ground + (2 + burstPhase * 6) * u), paint);
        }
        if (phase > 0.5f) {
            // Fantasma de su propio personaje subiendo y desvaneciéndose
            float gp = Math.min(1f, (phase - 0.5f) / 0.45f);
            float gy = ground - gp * 30 * u
                    + (float) Math.sin(t * 3.4f) * 1.6f * u;
            float gx = px + 16 * u + (float) Math.sin(t * 2.2f) * 2.4f * u;
            glow(c, gx, gy - 16 * s * 0.62f, 15 * u, 0xFFBFE6FF,
                    (int) (110 * (1 - gp * 0.6f)));
            drawSkinCharacter(c, gx, gy, s * 0.62f, 0f, true);
            // Ojitos del fantasma
            fill(alpha(0xFF10304A, (int) (230 * (1 - gp * 0.5f))));
            float ey = gy - 27.5f * s * 0.62f;
            c.drawCircle(gx - 2 * s * 0.62f, ey, 0.85f * u, paint);
            c.drawCircle(gx + 2 * s * 0.62f, ey, 0.85f * u, paint);
            sparkles(c, gx, gy - 14 * u, u, t, 5 + rarity, 18f,
                    0xFFBFE6FF, index + 51);
            drawBubble(c, px - 4 * u, ground - 32 * s - 12 * u, u,
                    Cosmetics.memeLine(index), color);
        }
    }

    private void drawKill(Canvas c, float px, float cx, float ground,
                          float u, float s, float t, int color, int rarity) {
        float phase = (t % 2.6f) / 2.6f;
        float dx = cx + 28 * u;
        float ds = s * 0.8f;
        // Sombra del dummy
        fill(alpha(0xFF000000, 110));
        c.drawOval(new RectF(dx - 13 * u, ground - 2 * u, dx + 13 * u,
                ground + 3 * u), paint);
        boolean hit = phase >= 0.42f;
        if (!hit) {
            float tremble = phase > 0.3f
                    ? (float) Math.sin(t * 48f) * 0.7f * u : 0f;
            drawDummy(c, dx + tremble, ground, ds, 0xFF8A97AD, false);
        } else {
            float fall = Math.min(1f, (phase - 0.42f) / 0.16f);
            c.save();
            c.rotate(88f * fall * fall, dx, ground);
            drawDummy(c, dx, ground, ds, 0xFF8A97AD, true);
            c.restore();
            float bp = Math.min(1f, (phase - 0.42f) / 0.5f);
            burst(c, dx, ground - 26 * u, u, color, bp, 18 + rarity * 3);
            drawLightning(c, dx, ground - 62 * u, u, t, color);
            // Marcador de impacto (crosshair) sobre el dummy
            float mx = dx, my = ground - 30 * u;
            float mr = (7.5f - bp * 2f) * u;
            stroke(alpha(0xFFFFFFFF, (int) (235 * (1 - bp * 0.55f))),
                    1.7f * u);
            c.drawCircle(mx, my, mr, paint);
            c.drawLine(mx - mr - 3 * u, my, mx - mr + 2.4f * u, my, paint);
            c.drawLine(mx + mr - 2.4f * u, my, mx + mr + 3 * u, my, paint);
            c.drawLine(mx, my - mr - 3 * u, mx, my - mr + 2.4f * u, paint);
            c.drawLine(mx, my + mr - 2.4f * u, mx, my + mr + 3 * u, paint);
            fill(alpha(color, 240));
            c.drawCircle(mx, my, 1.7f * u, paint);
            if (phase > 0.55f) {
                // "+1 KILL" flotante con contorno
                float rise = Math.min(1f, (phase - 0.55f) / 0.3f);
                reset();
                paint.setTypeface(Typeface.DEFAULT_BOLD);
                paint.setTextAlign(Paint.Align.CENTER);
                paint.setTextSize(8.6f * u);
                float ty = ground - 58 * u - rise * 7 * u;
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(2.4f * u);
                paint.setColor(alpha(0xFF0A0F1C, 230));
                c.drawText("+1 KILL", dx - 4 * u, ty, paint);
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(mix(color, 0xFFFFFFFF, 0.35f));
                c.drawText("+1 KILL", dx - 4 * u, ty, paint);
                drawBubble(c, px, ground - 32 * s - 12 * u, u,
                        Cosmetics.memeLine(index), color);
            }
        }
        // Tajo de espada: arco luminoso entre ambos
        if (phase > 0.3f && phase < 0.58f) {
            float sp = (phase - 0.3f) / 0.28f;
            for (int i = 3; i >= 0; i--) {
                stroke(alpha(i == 0 ? 0xFFFFFFFF : color,
                        (int) ((i == 0 ? 240 : 150 - i * 36)
                                * (1f - sp * 0.6f))),
                        (i == 0 ? 2f : 3.6f + i * 2.2f) * u);
                Path slash = new Path();
                float x0 = px + 13 * u, y0 = ground - 52 * u;
                float x1 = dx - 7 * u, y1 = ground - 24 * u;
                slash.moveTo(x0, y0);
                slash.quadTo((x0 + x1) / 2 + 7 * u, (y0 + y1) / 2 - 9 * u,
                        x0 + (x1 - x0) * Math.min(1f, sp * 1.6f),
                        y0 + (y1 - y0) * Math.min(1f, sp * 1.6f));
                c.drawPath(slash, paint);
            }
            sparkle(c, dx - 8 * u, ground - 30 * u, 4.6f * u,
                    alpha(0xFFFFFFFF, 240));
        }
    }

    /** Rayo con resplandor cayendo sobre el dummy. */
    private void drawLightning(Canvas c, float x, float top, float u,
                               float t, int color) {
        float flicker = 0.65f + 0.35f * (float) Math.abs(
                Math.sin(t * 31f));
        Path bolt = new Path();
        bolt.moveTo(x + 3 * u, top);
        bolt.lineTo(x - 3.4f * u, top + 15 * u);
        bolt.lineTo(x + 0.6f * u, top + 15 * u);
        bolt.lineTo(x - 4.6f * u, top + 31 * u);
        bolt.lineTo(x + 5.4f * u, top + 13.4f * u);
        bolt.lineTo(x + 1.2f * u, top + 13.4f * u);
        bolt.close();
        glow(c, x, top + 15 * u, 10 * u, 0xFFFFE9A8,
                (int) (130 * flicker));
        fill(alpha(mix(color, 0xFFFFE9A8, 0.65f),
                (int) (245 * flicker)));
        c.drawPath(bolt, paint);
        stroke(alpha(0xFFFFFFFF, (int) (220 * flicker)), 0.9f * u);
        c.drawPath(bolt, paint);
    }

    private void drawBubble(Canvas c, float cx, float top, float u,
                            String text, int color) {
        reset();
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextSize(6.6f * u);
        paint.setTextAlign(Paint.Align.CENTER);
        float tw = paint.measureText(text);
        float bw = Math.min(tw + 13 * u, 94 * u);
        float bh = 12.5f * u;
        RectF bubble = new RectF(cx - bw / 2, top - bh / 2,
                cx + bw / 2, top + bh / 2);
        // Sombra + cuerpo con degradado + borde del cosmético
        fill(alpha(0xFF000000, 110));
        c.drawRoundRect(new RectF(bubble.left + 1.2f * u,
                bubble.top + 1.8f * u, bubble.right + 1.2f * u,
                bubble.bottom + 1.8f * u), 5 * u, 5 * u, paint);
        reset();
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextSize(6.6f * u);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setShader(new LinearGradient(0, bubble.top, 0, bubble.bottom,
                new int[]{0xFFFFFFFF, mix(0xFFF2F6FF, color, 0.16f)},
                null, Shader.TileMode.CLAMP));
        c.drawRoundRect(bubble, 5 * u, 5 * u, paint);
        Path tail = new Path();
        tail.moveTo(cx - 3.4f * u, bubble.bottom - 1 * u);
        tail.lineTo(cx + 3.4f * u, bubble.bottom - 1 * u);
        tail.lineTo(cx, bubble.bottom + 5.5f * u);
        tail.close();
        c.drawPath(tail, paint);
        reset();
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextSize(6.6f * u);
        paint.setTextAlign(Paint.Align.CENTER);
        stroke(alpha(color, 235), 1.3f * u);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextSize(6.6f * u);
        paint.setTextAlign(Paint.Align.CENTER);
        c.drawRoundRect(bubble, 5 * u, 5 * u, paint);
        // Texto (recortado con … si no cabe)
        fill(0xFF141E36);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextSize(6.6f * u);
        paint.setTextAlign(Paint.Align.CENTER);
        String shown = text;
        while (paint.measureText(shown) > bw - 9 * u && shown.length() > 4) {
            shown = shown.substring(0, shown.length() - 2);
        }
        if (!shown.equals(text)) shown = shown.trim() + "…";
        c.drawText(shown, cx, top + 2.3f * u, paint);
        sparkle(c, bubble.right - 2 * u, bubble.top + 1 * u, 2.6f * u,
                alpha(mix(color, 0xFFFFFFFF, 0.4f), 240));
    }
}
