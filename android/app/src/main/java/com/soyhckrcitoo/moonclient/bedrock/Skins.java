package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Buscador de skins que funciona: vía principal OFICIAL de Mojang
 * (api.minecraftservices.com lookup por nombre -> sessionserver ->
 * textura oficial textures.minecraft.net). NameMC devuelve 403
 * Cloudflare a peticiones directas (verificado el 2026-12-23), así
 * que queda como enlace externo «Ver en NameMC» y fuente secundaria
 * solo si algún día responde; la app no depende de él. La vista
 * previa se dibuja en la app recortando el frente del personaje de
 * la propia textura PNG, sin renders de terceros.
 */
final class Skins {
    private static final String UA = "SoyHckrcitoo/MoonClient-Bedrock/0.4.0";
    private static long lastRequestAt = 0;
    private static final Pattern ID_RE =
            Pattern.compile("\"id\"\\s*:\\s*\"([0-9a-fA-F]{32})\"");
    private static final Pattern TEXTURES_VALUE_RE =
            Pattern.compile("\"name\"\\s*:\\s*\"textures\"\\s*,\\s*\"value\"\\s*:\\s*\"([A-Za-z0-9+/=]+)\"");
    private static final Pattern SKIN_URL_RE =
            Pattern.compile("\"SKIN\"\\s*:\\s*\\{\\s*\"url\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern NAMEMC_HASH_RE =
            Pattern.compile("/skin/([0-9a-f]{16})");

    /** Skins populares precargadas por username (vía oficial). */
    static final String[] POPULAR = {
        "SoyHckrcitoo", "Notch", "Dream", "Technoblade", "GeorgeNotFound",
        "Sapnap", "MrBeast", "Steve", "Alex", "Herobrine"
    };

    static final class SkinResult {
        String username;
        String textureUrl;
        String source; // "Mojang oficial" o "NameMC"
    }

    static final class SearchOutcome {
        final List<SkinResult> results = new ArrayList<>();
        String note;  // línea honesta para la UI
        String error;
    }

    private Skins() {}

    // ---------- Parseo puro (testeable sin Android) ----------

    static String extractId(String lookupJson) {
        if (lookupJson == null) return null;
        Matcher m = ID_RE.matcher(lookupJson);
        return m.find() ? m.group(1) : null;
    }

    static String extractTexturesJson(String profileJson) {
        if (profileJson == null) return null;
        Matcher m = TEXTURES_VALUE_RE.matcher(profileJson);
        if (!m.find()) return null;
        try {
            return new String(Base64.getDecoder().decode(m.group(1)),
                    StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    static String extractSkinUrl(String texturesJson) {
        if (texturesJson == null) return null;
        Matcher m = SKIN_URL_RE.matcher(texturesJson);
        if (!m.find()) return null;
        String url = m.group(1);
        if (url.startsWith("http://")) url = "https://" + url.substring(7);
        return url;
    }

    /** PNG válido de skin: firma + IHDR 64x64 o 64x32. Puro Java. */
    static boolean validSkinPng(byte[] data) {
        if (data == null || data.length < 24) return false;
        int[] sig = {0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        for (int i = 0; i < sig.length; i++) {
            if ((data[i] & 0xFF) != sig[i]) return false;
        }
        int w = be32(data, 16), h = be32(data, 20);
        return w == 64 && (h == 64 || h == 32);
    }

    private static int be32(byte[] d, int off) {
        return ((d[off] & 0xFF) << 24) | ((d[off + 1] & 0xFF) << 16)
                | ((d[off + 2] & 0xFF) << 8) | (d[off + 3] & 0xFF);
    }

    static boolean isUsername(String q) {
        return q != null && q.matches("[A-Za-z0-9_]{3,16}");
    }

    // ---------- Red ----------

    private static synchronized void throttle() throws Exception {
        long wait = 350 - (System.currentTimeMillis() - lastRequestAt);
        if (wait > 0) Thread.sleep(wait);
        lastRequestAt = System.currentTimeMillis();
    }

    private static byte[] get(String url, int maxBytes) throws Exception {
        throttle();
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept", "*/*");
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        c.setInstanceFollowRedirects(true);
        int code = c.getResponseCode();
        if (code < 200 || code >= 300) {
            c.disconnect();
            throw new Exception("HTTP " + code + " en " + new URL(url).getHost());
        }
        try (InputStream in = c.getInputStream();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > maxBytes) throw new Exception("respuesta demasiado grande");
            }
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    private static File cacheDir(Context ctx) {
        File d = new File(ctx.getCacheDir(), "skins");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** Cadena oficial completa: nombre -> UUID -> perfil -> textura. */
    static SkinResult officialSkin(String username) throws Exception {
        String lookup = new String(get(
                "https://api.minecraftservices.com/minecraft/profile/lookup/name/"
                        + URLEncoder.encode(username, "UTF-8"),
                64 * 1024), StandardCharsets.UTF_8);
        String id = extractId(lookup);
        if (id == null) throw new Exception("sin UUID para " + username);
        String profile = new String(get(
                "https://sessionserver.mojang.com/session/minecraft/profile/" + id,
                256 * 1024), StandardCharsets.UTF_8);
        String url = extractSkinUrl(extractTexturesJson(profile));
        if (url == null) throw new Exception(username + " no tiene skin en su perfil");
        SkinResult r = new SkinResult();
        r.username = username;
        r.textureUrl = url;
        r.source = "Mojang oficial";
        return r;
    }

    /** NameMC secundario: solo si responde (hoy da 403 Cloudflare). */
    private static List<SkinResult> nameMcSkins(String q) throws Exception {
        String html = new String(get(
                "https://namemc.com/search?q=" + URLEncoder.encode(q, "UTF-8"),
                2 * 1024 * 1024), StandardCharsets.UTF_8);
        LinkedHashSet<String> hashes = new LinkedHashSet<>();
        Matcher m = NAMEMC_HASH_RE.matcher(html);
        while (m.find() && hashes.size() < 12) hashes.add(m.group(1));
        List<SkinResult> out = new ArrayList<>();
        for (String hash : hashes) {
            SkinResult r = new SkinResult();
            r.username = q;
            r.textureUrl = "https://namemc.com/texture/" + hash + ".png";
            r.source = "NameMC";
            out.add(r);
        }
        return out;
    }

    /**
     * Busca skins. Usuario exacto por vía oficial; término: populares
     * que coincidan + NameMC secundario si responde. Fuera del hilo UI.
     */
    static SearchOutcome search(String query) {
        SearchOutcome out = new SearchOutcome();
        String q = query == null ? "" : query.trim();
        if (q.isEmpty()) {
            // Sin término: populares precargadas.
            for (String name : POPULAR) addOfficial(out, name);
            out.note = "Skins populares vía oficial de Mojang. "
                    + "NameMC bloquea la búsqueda directa (403): "
                    + "úsalo con el botón «Ver en NameMC».";
            if (out.results.isEmpty()) out.error = "Sin conexión con Mojang.";
            return out;
        }
        if (isUsername(q)) {
            try {
                out.results.add(officialSkin(q));
            } catch (Exception e) {
                out.error = "No se encontró el usuario «" + q
                        + "» en Mojang (" + e.getMessage() + ").";
            }
        }
        // Populares que coincidan con el término (sin duplicar el exacto).
        String ql = q.toLowerCase(Locale.ROOT);
        for (String name : POPULAR) {
            if (name.equalsIgnoreCase(q)) continue;
            if (name.toLowerCase(Locale.ROOT).contains(ql)) addOfficial(out, name);
        }
        if (out.results.isEmpty()) {
            try {
                out.results.addAll(nameMcSkins(q));
                if (!out.results.isEmpty()) out.error = null;
            } catch (Exception e) {
                if (out.error == null) {
                    out.error = "Sin resultados para «" + q + "». NameMC "
                            + "bloquea la búsqueda directa (" + e.getMessage()
                            + "); prueba con un nombre de usuario exacto.";
                }
            }
        }
        if (!out.results.isEmpty()) {
            out.note = "Vía oficial de Mojang. NameMC bloquea la búsqueda "
                    + "directa (403): mírala allí con «Ver en NameMC».";
            out.error = null;
        }
        return out;
    }

    private static void addOfficial(SearchOutcome out, String name) {
        try {
            out.results.add(officialSkin(name));
        } catch (Exception ignored) {
            // Popular que falle se omite; el resto sigue.
        }
    }

    /** Descarga y valida el PNG de la skin. Fuera del hilo UI. */
    static File downloadSkin(Context ctx, SkinResult r) throws Exception {
        String key = (r.username + "-" + r.textureUrl.hashCode())
                .replaceAll("[^A-Za-z0-9_-]", "_");
        File cached = new File(cacheDir(ctx), "skin-" + key + ".png");
        if (cached.exists() && validSkinPng(readAll(cached))) return cached;
        byte[] png = get(r.textureUrl, 512 * 1024);
        if (!validSkinPng(png)) {
            throw new Exception("el archivo descargado no es una skin PNG válida (64x64)");
        }
        try (FileOutputStream os = new FileOutputStream(cached)) {
            os.write(png);
        }
        return cached;
    }

    /**
     * Vista previa dibujada en la app: frente del personaje recortado
     * de la textura (cabeza+capa, torso, brazos, piernas), píxel a
     * píxel sin suavizar. Fuera del hilo UI.
     */
    static Bitmap preview(Context ctx, SkinResult r) {
        try {
            File png = downloadSkin(ctx, r);
            byte[] data = readAll(png);
            Bitmap tex = BitmapFactory.decodeByteArray(data, 0, data.length);
            if (tex == null) return null;
            return renderFront(tex);
        } catch (Exception e) {
            return null;
        }
    }

    static Bitmap renderFront(Bitmap tex) {
        int scale = 8;
        Bitmap out = Bitmap.createBitmap(16 * scale, 32 * scale,
                Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        Paint p = new Paint();
        p.setFilterBitmap(false);
        boolean modern = tex.getHeight() >= 64;
        // Brazos (detrás del torso no importa: no se solapan en frente)
        part(c, tex, p, 44, 20, 4, 12, 0, 8, scale, false);            // brazo der.
        if (modern) part(c, tex, p, 36, 52, 4, 12, 12, 8, scale, false); // brazo izq.
        else part(c, tex, p, 44, 20, 4, 12, 12, 8, scale, true);
        // Piernas
        part(c, tex, p, 4, 20, 4, 12, 4, 20, scale, false);            // pierna der.
        if (modern) part(c, tex, p, 20, 52, 4, 12, 8, 20, scale, false); // pierna izq.
        else part(c, tex, p, 4, 20, 4, 12, 8, 20, scale, true);
        // Torso + capa del torso
        part(c, tex, p, 20, 20, 8, 12, 4, 8, scale, false);
        if (modern) part(c, tex, p, 20, 36, 8, 12, 4, 8, scale, false);
        // Cabeza + sombrero/capa de la cabeza
        part(c, tex, p, 8, 8, 8, 8, 4, 0, scale, false);
        part(c, tex, p, 40, 8, 8, 8, 4, 0, scale, false);
        return out;
    }

    private static void part(Canvas c, Bitmap tex, Paint p,
                             int sx, int sy, int w, int h,
                             int dx, int dy, int scale, boolean mirror) {
        Rect src = new Rect(sx, sy, sx + w, sy + h);
        RectF dst = new RectF(dx * scale, dy * scale,
                (dx + w) * scale, (dy + h) * scale);
        if (mirror) {
            c.save();
            c.scale(-1, 1, dst.centerX(), dst.centerY());
            c.drawBitmap(tex, src, dst, p);
            c.restore();
        } else {
            c.drawBitmap(tex, src, dst, p);
        }
    }

    private static byte[] readAll(File f) throws Exception {
        try (InputStream in = new FileInputStream(f);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }
}
