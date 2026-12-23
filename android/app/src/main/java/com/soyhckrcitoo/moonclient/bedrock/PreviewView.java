package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;

/**
 * Vista previa animada de cualquier cosmético del catálogo, dibujada
 * con Canvas propio: personaje de bloques y el cosmético animado
 * según su tipo y parámetros (color determinista). Sin imágenes ni
 * assets: todo se pinta al momento, así el APK no se infla con los
 * 35.000. En miniatura se dibuja una sola vez, sin animar.
 */
final class PreviewView extends View {
    private final int type;
    private final int index;
    private final boolean animated;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final long start = System.currentTimeMillis();
    private boolean attached = false;

    PreviewView(Context c, int type, int index, boolean animated) {
        super(c);
        this.type = type;
        this.index = index;
        this.animated = animated;
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        attached = true;
        if (animated) postInvalidateDelayed(33);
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
                ? (System.currentTimeMillis() - start) / 1000f : 0.9f;
        drawScene(canvas, w, h, t);
        if (animated && attached) postInvalidateDelayed(33);
    }

    private int col() { return Cosmetics.color(type, index); }

    private int alpha(int color, int a) {
        return Color.argb(a, Color.red(color), Color.green(color),
                Color.blue(color));
    }

    private int darken(int color, float f) {
        return Color.rgb((int) (Color.red(color) * f),
                (int) (Color.green(color) * f),
                (int) (Color.blue(color) * f));
    }

    private void drawScene(Canvas c, float w, float h, float t) {
        float u = Math.min(w, h) / 100f;      // unidad de diseño
        float cx = w / 2f;
        float ground = h * 0.88f;
        int color = col();
        String id = Cosmetics.TYPE_IDS[type];

        // Fondo: suelo y halo suave del color del cosmético.
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(alpha(color, 26));
        c.drawCircle(cx, h * 0.46f, 42 * u, paint);
        paint.setColor(0xFF16263F);
        c.drawRoundRect(new RectF(cx - 40 * u, ground, cx + 40 * u,
                ground + 3 * u), 2 * u, 2 * u, paint);

        float bounce = 0f;
        if (id.equals("emote")) bounce = -Math.abs((float) Math.sin(t * 5)) * 6 * u;
        float feetY = ground + bounce;

        // Detrás del personaje: capa, alas, mochila, aura trasera.
        if (id.equals("capa")) drawCape(c, cx, feetY, u, t, color);
        if (id.equals("alas")) drawWings(c, cx, feetY, u, t, color);
        if (id.equals("mochila")) {
            paint.setColor(darken(color, 0.75f));
            c.drawRoundRect(new RectF(cx + 9 * u, feetY - 46 * u,
                    cx + 19 * u, feetY - 26 * u), 3 * u, 3 * u, paint);
            paint.setColor(color);
            c.drawRoundRect(new RectF(cx + 11 * u, feetY - 42 * u,
                    cx + 17 * u, feetY - 34 * u), 2 * u, 2 * u, paint);
        }
        if (id.equals("aura")) drawOrbit(c, cx, feetY - 28 * u, u, t, color, 30f, 16);

        // Personaje (muerte: se cae en bucle; kill: dummy a la derecha).
        if (id.equals("muerte")) {
            drawDeath(c, cx, ground, u, t, color);
        } else {
            drawCharacter(c, cx, feetY, u, color, t, id.equals("emote"));
        }
        if (id.equals("kill")) drawKill(c, cx, ground, u, t, color);

        // Delante / encima según tipo.
        switch (id) {
            case "sombrero": drawHat(c, cx, feetY, u, color); break;
            case "mascara": drawMask(c, cx, feetY, u, color); break;
            case "accesorio": {
                float a = t * 2.2f;
                float ox = cx + (float) Math.cos(a) * 26 * u;
                float oy = feetY - 40 * u + (float) Math.sin(a) * 10 * u;
                paint.setColor(alpha(color, 90));
                c.drawCircle(ox, oy, 7 * u, paint);
                paint.setColor(color);
                c.drawCircle(ox, oy, 4.2f * u, paint);
                paint.setColor(0xFFFFFFFF);
                c.drawCircle(ox - 1.2f * u, oy - 1.2f * u, 1.3f * u, paint);
                break;
            }
            case "mascota": {
                float hop = Math.abs((float) Math.sin(t * 4)) * 5 * u;
                float px = cx + 24 * u, py = ground - hop;
                paint.setColor(color);
                c.drawRoundRect(new RectF(px - 6 * u, py - 12 * u,
                        px + 6 * u, py), 3 * u, 3 * u, paint);
                paint.setColor(0xFF0A0F1C);
                c.drawCircle(px - 2.4f * u, py - 7 * u, 1.1f * u, paint);
                c.drawCircle(px + 2.4f * u, py - 7 * u, 1.1f * u, paint);
                drawOrbit(c, px, py - 6 * u, u, t * 1.6f, color, 11f, 6);
                break;
            }
            case "efecto": {
                for (int i = 0; i < 3; i++) {
                    float phase = (t * 0.9f + i / 3f) % 1f;
                    paint.setStyle(Paint.Style.STROKE);
                    paint.setStrokeWidth(2.2f * u);
                    paint.setColor(alpha(color, (int) (200 * (1 - phase))));
                    c.drawCircle(cx, feetY - 28 * u, (8 + phase * 34) * u, paint);
                }
                paint.setStyle(Paint.Style.FILL);
                drawOrbit(c, cx, feetY - 28 * u, u, t * 1.4f, color, 24f, 10);
                break;
            }
            case "emote": {
                paint.setColor(color);
                paint.setTextSize(11 * u);
                paint.setTextAlign(Paint.Align.CENTER);
                float bob = (float) Math.sin(t * 5) * 3 * u;
                c.drawText("♪", cx - 22 * u, feetY - 58 * u + bob, paint);
                c.drawText("♫", cx + 22 * u, feetY - 64 * u - bob, paint);
                break;
            }
            case "badge": {
                float bx = cx + 24 * u, by = feetY - 56 * u;
                paint.setColor(color);
                Path shield = new Path();
                shield.moveTo(bx, by - 9 * u);
                shield.lineTo(bx + 8 * u, by - 5 * u);
                shield.lineTo(bx + 8 * u, by + 3 * u);
                shield.quadTo(bx + 8 * u, by + 9 * u, bx, by + 12 * u);
                shield.quadTo(bx - 8 * u, by + 9 * u, bx - 8 * u, by + 3 * u);
                shield.lineTo(bx - 8 * u, by - 5 * u);
                shield.close();
                c.drawPath(shield, paint);
                paint.setColor(0xFF0A0F1C);
                paint.setTextSize(10 * u);
                paint.setTextAlign(Paint.Align.CENTER);
                c.drawText("★", bx, by + 4 * u, paint);
                break;
            }
            case "meme":
                drawBubble(c, cx, feetY - 72 * u, u,
                        Cosmetics.memeLine(index), color);
                drawOrbit(c, cx, feetY - 28 * u, u, t, color, 27f, 8);
                break;
            default:
                break;
        }
    }

    /** Personaje de bloques de frente, pies en (cx, feetY). Alto 62u. */
    private void drawCharacter(Canvas c, float cx, float feetY, float u,
                               int color, float t, boolean dancing) {
        float sway = dancing ? (float) Math.sin(t * 5) * 2 * u : 0f;
        float x = cx + sway;
        paint.setStyle(Paint.Style.FILL);
        // Piernas
        paint.setColor(0xFF2B3A5E);
        c.drawRoundRect(new RectF(x - 8 * u, feetY - 22 * u, x - 0.6f * u,
                feetY), 1.5f * u, 1.5f * u, paint);
        c.drawRoundRect(new RectF(x + 0.6f * u, feetY - 22 * u, x + 8 * u,
                feetY), 1.5f * u, 1.5f * u, paint);
        // Brazos
        float armSwing = dancing ? (float) Math.sin(t * 5) * 4 * u : 0f;
        paint.setColor(darken(color, 0.8f));
        c.drawRoundRect(new RectF(x - 14 * u, feetY - 46 * u - armSwing,
                x - 8.6f * u, feetY - 24 * u - armSwing), 2 * u, 2 * u, paint);
        c.drawRoundRect(new RectF(x + 8.6f * u, feetY - 46 * u + armSwing,
                x + 14 * u, feetY - 24 * u + armSwing), 2 * u, 2 * u, paint);
        // Torso con el color del cosmético
        paint.setColor(darken(color, 0.62f));
        c.drawRoundRect(new RectF(x - 9 * u, feetY - 48 * u, x + 9 * u,
                feetY - 21 * u), 2.5f * u, 2.5f * u, paint);
        paint.setColor(color);
        c.drawRect(new RectF(x - 9 * u, feetY - 30 * u, x + 9 * u,
                feetY - 26 * u), paint);
        // Cabeza
        paint.setColor(0xFFF2C9A4);
        c.drawRoundRect(new RectF(x - 8 * u, feetY - 64 * u, x + 8 * u,
                feetY - 48 * u), 2 * u, 2 * u, paint);
        paint.setColor(0xFF241A12);
        c.drawRoundRect(new RectF(x - 8 * u, feetY - 64 * u, x + 8 * u,
                feetY - 58 * u), 2 * u, 2 * u, paint);
        paint.setColor(0xFF1B2436);
        c.drawRect(new RectF(x - 4.6f * u, feetY - 54 * u, x - 2.2f * u,
                feetY - 51.6f * u), paint);
        c.drawRect(new RectF(x + 2.2f * u, feetY - 54 * u, x + 4.6f * u,
                feetY - 51.6f * u), paint);
        c.drawRect(new RectF(x - 2 * u, feetY - 50.4f * u, x + 2 * u,
                feetY - 49.4f * u), paint);
    }

    private void drawCape(Canvas c, float cx, float feetY, float u,
                          float t, int color) {
        float wave = (float) Math.sin(t * 3.2) * 4 * u;
        Path cape = new Path();
        cape.moveTo(cx - 9 * u, feetY - 47 * u);
        cape.quadTo(cx - 22 * u + wave, feetY - 30 * u,
                cx - 16 * u + wave, feetY - 4 * u);
        cape.quadTo(cx - 6 * u, feetY - 10 * u, cx - 4 * u, feetY - 24 * u);
        cape.close();
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(alpha(color, 215));
        c.drawPath(cape, paint);
        drawOrbit(c, cx - 14 * u, feetY - 18 * u, u, t, color, 9f, 6);
    }

    private void drawWings(Canvas c, float cx, float feetY, float u,
                           float t, int color) {
        float flap = (float) Math.sin(t * 6) * 8 * u;
        paint.setStyle(Paint.Style.FILL);
        for (int side = -1; side <= 1; side += 2) {
            Path wing = new Path();
            wing.moveTo(cx + side * 8 * u, feetY - 44 * u);
            wing.quadTo(cx + side * 34 * u, feetY - 58 * u - flap,
                    cx + side * 36 * u, feetY - 40 * u - flap);
            wing.quadTo(cx + side * 26 * u, feetY - 38 * u,
                    cx + side * 30 * u, feetY - 26 * u - flap * 0.5f);
            wing.quadTo(cx + side * 18 * u, feetY - 28 * u,
                    cx + side * 8 * u, feetY - 30 * u);
            wing.close();
            paint.setColor(alpha(color, 200));
            c.drawPath(wing, paint);
        }
    }

    private void drawHat(Canvas c, float cx, float feetY, float u, int color) {
        float bob = (float) Math.sin(
                (animated ? (System.currentTimeMillis() - start) / 1000f : 0.9f)
                        * 2.4) * 1.2f * u;
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(color);
        c.drawRoundRect(new RectF(cx - 11 * u, feetY - 66 * u + bob,
                cx + 11 * u, feetY - 62.4f * u + bob), 2 * u, 2 * u, paint);
        c.drawRoundRect(new RectF(cx - 7 * u, feetY - 76 * u + bob,
                cx + 7 * u, feetY - 65 * u + bob), 2.5f * u, 2.5f * u, paint);
        paint.setColor(darken(color, 0.6f));
        c.drawRect(new RectF(cx - 7 * u, feetY - 68 * u + bob,
                cx + 7 * u, feetY - 65 * u + bob), paint);
    }

    private void drawMask(Canvas c, float cx, float feetY, float u, int color) {
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(alpha(color, 235));
        c.drawRoundRect(new RectF(cx - 8.4f * u, feetY - 57 * u,
                cx + 8.4f * u, feetY - 49 * u), 2.5f * u, 2.5f * u, paint);
        paint.setColor(0xFF0A0F1C);
        c.drawCircle(cx - 3.4f * u, feetY - 53 * u, 1.7f * u, paint);
        c.drawCircle(cx + 3.4f * u, feetY - 53 * u, 1.7f * u, paint);
        paint.setColor(0xFFFFFFFF);
        c.drawCircle(cx - 3.4f * u, feetY - 53 * u, 0.7f * u, paint);
        c.drawCircle(cx + 3.4f * u, feetY - 53 * u, 0.7f * u, paint);
    }

    private void drawDeath(Canvas c, float cx, float ground, float u,
                           float t, int color) {
        float phase = (t % 2.6f) / 2.6f;
        if (phase < 0.35f) {
            drawCharacter(c, cx, ground, u, color, t, false);
            return;
        }
        float fall = Math.min(1f, (phase - 0.35f) / 0.25f);
        c.save();
        c.rotate(-88f * fall, cx, ground);
        drawCharacter(c, cx, ground, u, color, t, false);
        c.restore();
        if (phase > 0.55f) {
            float burst = (phase - 0.55f) / 0.45f;
            drawBurst(c, cx - 30 * u, ground - 8 * u, u, color, burst);
            drawBubble(c, cx, ground - 78 * u, u,
                    Cosmetics.memeLine(index), color);
        }
    }

    private void drawKill(Canvas c, float cx, float ground, float u,
                          float t, int color) {
        float phase = (t % 2.2f) / 2.2f;
        float dx = cx + 30 * u;
        // Dummy víctima (gris) que cae al golpe.
        if (phase < 0.45f) {
            drawCharacter(c, dx, ground, u, 0xFF8A97AD, t, false);
        } else {
            float fall = Math.min(1f, (phase - 0.45f) / 0.2f);
            c.save();
            c.rotate(88f * fall, dx, ground);
            drawCharacter(c, dx, ground, u, 0xFF8A97AD, t, false);
            c.restore();
            drawBurst(c, dx, ground - 34 * u, u, color,
                    Math.min(1f, (phase - 0.45f) / 0.55f));
            if (phase > 0.6f) {
                drawBubble(c, cx, ground - 78 * u, u,
                        Cosmetics.memeLine(index), color);
            }
        }
        // Espadazo
        if (phase > 0.32f && phase < 0.55f) {
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(3 * u);
            paint.setColor(color);
            c.drawLine(cx + 12 * u, ground - 52 * u,
                    dx - 6 * u, ground - 30 * u, paint);
            paint.setStyle(Paint.Style.FILL);
        }
    }

    private void drawBurst(Canvas c, float cx, float cy, float u,
                           int color, float phase) {
        paint.setStyle(Paint.Style.FILL);
        for (int i = 0; i < 22; i++) {
            double a = i * 2.39996;
            float dist = phase * (14 + (i % 5) * 6) * u;
            float px = cx + (float) Math.cos(a) * dist;
            float py = cy + (float) Math.sin(a) * dist
                    + phase * phase * 16 * u;
            paint.setColor(alpha(color, (int) (235 * (1 - phase))));
            c.drawCircle(px, py, (2.6f - phase * 1.6f) * u, paint);
        }
    }

    private void drawOrbit(Canvas c, float cx, float cy, float u, float t,
                           int color, float radius, int count) {
        paint.setStyle(Paint.Style.FILL);
        for (int i = 0; i < count; i++) {
            double a = t * 1.8 + i * (Math.PI * 2 / count);
            float px = cx + (float) Math.cos(a) * radius * u;
            float py = cy + (float) Math.sin(a) * radius * 0.55f * u;
            float size = (1.6f + (i % 3) * 0.7f) * u;
            paint.setColor(alpha(color, 120));
            c.drawCircle(px, py, size * 1.9f, paint);
            paint.setColor(color);
            c.drawCircle(px, py, size, paint);
        }
    }

    private void drawBubble(Canvas c, float cx, float top, float u,
                            String text, int color) {
        paint.setTextSize(6.4f * u);
        paint.setTextAlign(Paint.Align.CENTER);
        float tw = paint.measureText(text);
        float bw = Math.min(tw + 10 * u, 92 * u);
        RectF bubble = new RectF(cx - bw / 2, top - 6 * u,
                cx + bw / 2, top + 5 * u);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xFFF2F6FF);
        c.drawRoundRect(bubble, 4 * u, 4 * u, paint);
        Path tail = new Path();
        tail.moveTo(cx - 3 * u, top + 5 * u);
        tail.lineTo(cx + 3 * u, top + 5 * u);
        tail.lineTo(cx, top + 10 * u);
        tail.close();
        c.drawPath(tail, paint);
        paint.setColor(0xFF141E36);
        String shown = text;
        while (paint.measureText(shown) > bw - 8 * u && shown.length() > 4) {
            shown = shown.substring(0, shown.length() - 2);
        }
        if (!shown.equals(text)) shown = shown.trim() + "…";
        c.drawText(shown, cx, top + 2.2f * u, paint);
    }
}
