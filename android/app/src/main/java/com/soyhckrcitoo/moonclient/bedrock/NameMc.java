package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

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
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Buscador de skins de NameMC con endpoints públicos de la web
 * (namemc.com/search, /texture/<hash>.png, render.namemc.com), con
 * User-Agent propio, caché en el teléfono y límite de ritmo. Si
 * NameMC no responde o bloquea, fallback a la API pública de
 * perfiles de Mojang por nombre de usuario, indicado en la UI.
 * NameMC no está afiliado a Mojang ni Microsoft.
 */
final class NameMc {
    private static final String UA = "SoyHckrcitoo/MoonClient-Bedrock/0.3.0";
    private static long lastRequestAt = 0;
    private static final Pattern SKIN_HASH =
            Pattern.compile("/skin/([0-9a-f]{16})");

    static final class SkinResult {
        String hash;       // hash NameMC o id Mojang
        String title;      // nombre a mostrar
        String textureUrl; // PNG 64x64
        String previewUrl; // render 3D o la propia textura
        String source;     // "NameMC" o "Mojang (fallback)"
    }

    static final class SearchOutcome {
        final List<SkinResult> results = new ArrayList<>();
        String error;
        boolean usedFallback;
    }

    private NameMc() {}

    private static synchronized void throttle() throws Exception {
        long wait = 1200 - (System.currentTimeMillis() - lastRequestAt);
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
            throw new Exception("HTTP " + code + " en " + hostOf(url));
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

    private static String hostOf(String url) {
        try { return new URL(url).getHost(); } catch (Exception e) { return url; }
    }

    private static File cacheDir(Context ctx) {
        File d = new File(ctx.getCacheDir(), "namemc");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** Busca skins por usuario o término. Llamar fuera del hilo UI. */
    static SearchOutcome search(Context ctx, String query) {
        SearchOutcome out = new SearchOutcome();
        String q = query == null ? "" : query.trim();
        if (q.isEmpty()) { out.error = "Escribe un usuario o término."; return out; }
        try {
            // Caché de búsqueda (6 h) para no martillear NameMC.
            File cache = new File(cacheDir(ctx),
                    "search-" + q.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_]", "_") + ".json");
            if (cache.exists()
                    && System.currentTimeMillis() - cache.lastModified() < 6L * 3600 * 1000) {
                parseCache(cache, out);
                if (!out.results.isEmpty()) return out;
            }
            String html = new String(get(
                    "https://namemc.com/search?q=" + URLEncoder.encode(q, "UTF-8"),
                    2 * 1024 * 1024), StandardCharsets.UTF_8);
            LinkedHashSet<String> hashes = new LinkedHashSet<>();
            Matcher m = SKIN_HASH.matcher(html);
            while (m.find() && hashes.size() < 24) hashes.add(m.group(1));
            for (String hash : hashes) {
                SkinResult r = new SkinResult();
                r.hash = hash;
                r.title = "Skin de " + q;
                r.textureUrl = "https://namemc.com/texture/" + hash + ".png";
                r.previewUrl = "https://render.namemc.com/skin/3d/body.png?skin="
                        + hash + "&model=big&theta=25&phi=15&time=0&width=300&height=400";
                r.source = "NameMC";
                out.results.add(r);
            }
            if (!out.results.isEmpty()) {
                writeCache(cache, out);
                return out;
            }
            out.error = "NameMC no devolvió skins para «" + q + "».";
        } catch (Exception e) {
            out.error = "NameMC no respondió (" + e.getMessage() + ").";
        }
        // Fallback Mojang por nombre de usuario exacto.
        try {
            SkinResult r = mojangSkin(q);
            if (r != null) {
                out.results.clear();
                out.results.add(r);
                out.usedFallback = true;
                out.error = null;
            }
        } catch (Exception ignored) {
            // Se conserva el error honesto de NameMC.
        }
        return out;
    }

    private static SkinResult mojangSkin(String username) throws Exception {
        if (!username.matches("[A-Za-z0-9_]{3,16}")) return null;
        String id = null;
        try {
            JSONObject o = new JSONObject(new String(get(
                    "https://api.minecraftservices.com/minecraft/profile/lookup/name/"
                            + URLEncoder.encode(username, "UTF-8"),
                    64 * 1024), StandardCharsets.UTF_8));
            id = o.optString("id", null);
        } catch (Exception ignored) {}
        if (id == null || id.isEmpty()) {
            JSONObject o = new JSONObject(new String(get(
                    "https://api.mojang.com/users/profiles/minecraft/"
                            + URLEncoder.encode(username, "UTF-8"),
                    64 * 1024), StandardCharsets.UTF_8));
            id = o.optString("id", null);
        }
        if (id == null || id.isEmpty()) return null;
        JSONObject profile = new JSONObject(new String(get(
                "https://sessionserver.mojang.com/session/minecraft/profile/" + id,
                256 * 1024), StandardCharsets.UTF_8));
        JSONArray props = profile.optJSONArray("properties");
        if (props == null) return null;
        for (int i = 0; i < props.length(); i++) {
            JSONObject p = props.getJSONObject(i);
            if (!"textures".equals(p.optString("name"))) continue;
            String json = new String(Base64.decode(p.optString("value"),
                    Base64.DEFAULT), StandardCharsets.UTF_8);
            JSONObject textures = new JSONObject(json).optJSONObject("textures");
            JSONObject skin = textures == null ? null : textures.optJSONObject("SKIN");
            if (skin == null) return null;
            SkinResult r = new SkinResult();
            r.hash = id;
            r.title = "Skin de " + username;
            r.textureUrl = skin.optString("url");
            r.previewUrl = r.textureUrl;
            r.source = "Mojang (fallback)";
            return r;
        }
        return null;
    }

    /** Descarga y valida el PNG de la skin (64x64 o 64x32). Fuera del hilo UI. */
    static File downloadSkin(Context ctx, SkinResult r) throws Exception {
        File cached = new File(cacheDir(ctx), "skin-" + r.hash + ".png");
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

    static boolean validSkinPng(byte[] data) {
        if (data == null || data.length < 24) return false;
        // Firma PNG
        int[] sig = {0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        for (int i = 0; i < sig.length; i++) {
            if ((data[i] & 0xFF) != sig[i]) return false;
        }
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(data, 0, data.length, o);
        return o.outWidth == 64 && (o.outHeight == 64 || o.outHeight == 32);
    }

    /** Vista previa (render o textura) como Bitmap. Fuera del hilo UI. */
    static Bitmap preview(Context ctx, SkinResult r) {
        try {
            File cached = new File(cacheDir(ctx), "preview-" + r.hash + ".png");
            byte[] data;
            if (cached.exists()) {
                data = readAll(cached);
            } else {
                data = get(r.previewUrl, 1024 * 1024);
                try (FileOutputStream os = new FileOutputStream(cached)) {
                    os.write(data);
                }
            }
            return BitmapFactory.decodeByteArray(data, 0, data.length);
        } catch (Exception e) {
            return null;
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

    private static void writeCache(File cache, SearchOutcome out) {
        try {
            JSONArray arr = new JSONArray();
            for (SkinResult r : out.results) {
                JSONObject o = new JSONObject();
                o.put("hash", r.hash);
                o.put("title", r.title);
                o.put("textureUrl", r.textureUrl);
                o.put("previewUrl", r.previewUrl);
                o.put("source", r.source);
                arr.put(o);
            }
            try (FileOutputStream os = new FileOutputStream(cache)) {
                os.write(arr.toString().getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {}
    }

    private static void parseCache(File cache, SearchOutcome out) {
        try {
            JSONArray arr = new JSONArray(new String(readAll(cache),
                    StandardCharsets.UTF_8));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                SkinResult r = new SkinResult();
                r.hash = o.optString("hash");
                r.title = o.optString("title");
                r.textureUrl = o.optString("textureUrl");
                r.previewUrl = o.optString("previewUrl");
                r.source = o.optString("source", "NameMC");
                if (!r.hash.isEmpty()) out.results.add(r);
            }
        } catch (Exception ignored) {}
    }
}
