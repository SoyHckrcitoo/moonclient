package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Genera el .mcaddon integrado de MoonClient (resource pack + behavior
 * pack con Script API oficial) según los módulos elegidos en la app.
 * Es un pack normal de Bedrock: se activa dentro del mundo, no inyecta
 * nada ni modifica el juego. En servidores solo funciona si el servidor
 * lo instala.
 */
final class AddonGenerator {
    // UUIDs fijos: Minecraft reconoce el pack como el mismo en cada versión.
    private static final String RES_HEADER = "7c9e2a41-5b3d-4f6a-9c1e-2d8a4b6f0e51";
    private static final String RES_MODULE = "a41d8c72-6e5f-4a9b-b2c3-8f1e5d7a9c04";
    private static final String BEH_HEADER = "c8d3f5a1-2b6e-4f7a-9d1c-5e8a3b6f2d47";
    private static final String BEH_MODULE = "e52a7b94-8c1d-4e6f-a3b9-7d2f5c8e1a60";
    private static final String SCRIPT_MODULE = "f63b8ca5-9d2e-4f7a-b4c0-8e3a6d9f2b71";

    private AddonGenerator() {}

    static File generate(Context ctx, Prefs prefs) throws Exception {
        JSONObject config = new JSONObject();
        for (String id : Modules.SCRIPT_IDS) config.put(id, prefs.module(id));
        String hudText = sanitize(prefs.getString("hud_text", "MoonClient"));

        byte[] resource = resourcePack(prefs, hudText);
        byte[] behavior = behaviorPack(ctx, config, cosmeticsJson(prefs));

        File out = new File(ShareProvider.shareDir(ctx), "MoonClient-Bedrock.mcaddon");
        try (ZipOutputStream zip = new ZipOutputStream(new FileOutputStream(out))) {
            put(zip, "MoonClient-Resources.mcpack", resource);
            put(zip, "MoonClient-Behavior.mcpack", behavior);
        }
        return out;
    }

    /** Cosméticos equipados (uno por tipo) que entran en el pack. */
    private static JSONObject cosmeticsJson(Prefs prefs) throws Exception {
        JSONObject all = new JSONObject();
        for (int t = 0; t < Cosmetics.TYPE_IDS.length; t++) {
            int index = Cosmetics.equipped(prefs, t);
            if (index < 0 || index >= Cosmetics.PER_TYPE) continue;
            JSONObject c = new JSONObject();
            c.put("name", Cosmetics.name(t, index));
            c.put("particle", Cosmetics.particle(t, index));
            c.put("sound", Cosmetics.sound(t, index));
            c.put("line", Cosmetics.memeLine(index));
            all.put(Cosmetics.TYPE_IDS[t], c);
        }
        return all;
    }

    private static String sanitize(String s) {
        if (s == null) return "MoonClient";
        String clean = s.replaceAll("[\\r\\n\"\\\\]", " ").trim();
        if (clean.length() > 32) clean = clean.substring(0, 32);
        return clean.isEmpty() ? "MoonClient" : clean;
    }

    private static byte[] resourcePack(Prefs prefs, String hudText) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bos)) {
            put(zip, "manifest.json", manifest(RES_HEADER, RES_MODULE,
                    "resources", "pack.name", "pack.description"));
            put(zip, "pack_icon.png", iconPng());
            put(zip, "texts/es_ES.lang", ("pack.name=MoonClient Bedrock\n"
                    + "pack.description=Módulos integrados gratuitos de MoonClient.\n")
                    .getBytes(StandardCharsets.UTF_8));
            put(zip, "texts/en_US.lang", ("pack.name=MoonClient Bedrock\n"
                    + "pack.description=Free integrated MoonClient modules.\n")
                    .getBytes(StandardCharsets.UTF_8));
            put(zip, "texts/languages.json",
                    "[\"es_ES\", \"en_US\"]\n".getBytes(StandardCharsets.UTF_8));
            if (prefs.module("label")) {
                put(zip, "ui/hud_screen.json", hudScreen(hudText)
                        .getBytes(StandardCharsets.UTF_8));
            }
            if (prefs.module("crosshair")) {
                put(zip, "textures/ui/crosshair.png", crosshairPng());
            }
        }
        return bos.toByteArray();
    }

    private static byte[] behaviorPack(Context ctx, JSONObject config, JSONObject cosmetics) throws Exception {
        String script;
        try (InputStream in = ctx.getAssets().open("moon/main.js");
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            script = out.toString("UTF-8");
        }
        script = script.replace("__MOON_CONFIG__", config.toString());
        script = script.replace("__MOON_COSMETICS__", cosmetics.toString());

        String manifest = "{\n"
                + "  \"format_version\": 2,\n"
                + "  \"header\": {\n"
                + "    \"name\": \"pack.name\",\n"
                + "    \"description\": \"pack.description\",\n"
                + "    \"uuid\": \"" + BEH_HEADER + "\",\n"
                + "    \"version\": [0, 3, 0],\n"
                + "    \"min_engine_version\": [1, 21, 0]\n"
                + "  },\n"
                + "  \"modules\": [\n"
                + "    { \"type\": \"data\", \"uuid\": \"" + BEH_MODULE
                + "\", \"version\": [0, 3, 0] },\n"
                + "    { \"type\": \"script\", \"language\": \"javascript\", \"uuid\": \""
                + SCRIPT_MODULE + "\", \"version\": [0, 3, 0],"
                + " \"entry\": \"scripts/main.js\" }\n"
                + "  ],\n"
                + "  \"dependencies\": [\n"
                + "    { \"module_name\": \"@minecraft/server\", \"version\": \"1.14.0\" },\n"
                + "    { \"uuid\": \"" + RES_HEADER + "\", \"version\": [0, 3, 0] }\n"
                + "  ],\n"
                + "  \"metadata\": { \"authors\": [\"SoyHckrcitoo\"], \"license\": \"MIT\" }\n"
                + "}\n";

        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bos)) {
            put(zip, "manifest.json", manifest.getBytes(StandardCharsets.UTF_8));
            put(zip, "pack_icon.png", iconPng());
            put(zip, "texts/es_ES.lang", ("pack.name=MoonClient Bedrock (módulos)\n"
                    + "pack.description=HUD y módulos integrados con la Script API oficial.\n")
                    .getBytes(StandardCharsets.UTF_8));
            put(zip, "texts/en_US.lang", ("pack.name=MoonClient Bedrock (modules)\n"
                    + "pack.description=Integrated HUD and modules via the official Script API.\n")
                    .getBytes(StandardCharsets.UTF_8));
            put(zip, "texts/languages.json",
                    "[\"es_ES\", \"en_US\"]\n".getBytes(StandardCharsets.UTF_8));
            put(zip, "scripts/main.js", script.getBytes(StandardCharsets.UTF_8));
        }
        return bos.toByteArray();
    }

    private static byte[] manifest(String header, String module, String type,
                                   String name, String description) {
        String json = "{\n"
                + "  \"format_version\": 2,\n"
                + "  \"header\": {\n"
                + "    \"name\": \"" + name + "\",\n"
                + "    \"description\": \"" + description + "\",\n"
                + "    \"uuid\": \"" + header + "\",\n"
                + "    \"version\": [0, 3, 0],\n"
                + "    \"min_engine_version\": [1, 21, 0]\n"
                + "  },\n"
                + "  \"modules\": [\n"
                + "    { \"type\": \"" + type + "\", \"uuid\": \"" + module
                + "\", \"version\": [0, 3, 0] }\n"
                + "  ],\n"
                + "  \"metadata\": { \"authors\": [\"SoyHckrcitoo\"], \"license\": \"MIT\" }\n"
                + "}\n";
        return json.getBytes(StandardCharsets.UTF_8);
    }

    /**
     * JSON UI: añade una etiqueta MoonClient al HUD del propio juego
     * (override de root_panel con modifications, vía oficial de resource
     * packs). Sin bindings inventados: texto fijo elegido por el usuario.
     */
    private static String hudScreen(String hudText) {
        String escaped = hudText.replace("\\", "\\\\").replace("\"", "\\\"");
        return "{\n"
                + "  \"namespace\": \"hud\",\n"
                + "  \"root_panel\": {\n"
                + "    \"modifications\": [\n"
                + "      {\n"
                + "        \"array_name\": \"controls\",\n"
                + "        \"operation\": \"insert_back\",\n"
                + "        \"value\": [\n"
                + "          { \"moonclient_label@hud.moonclient_label\": {} }\n"
                + "        ]\n"
                + "      }\n"
                + "    ]\n"
                + "  },\n"
                + "  \"moonclient_label\": {\n"
                + "    \"type\": \"label\",\n"
                + "    \"text\": \"§b🌙 " + escaped + "\",\n"
                + "    \"anchor_from\": \"top_left\",\n"
                + "    \"anchor_to\": \"top_left\",\n"
                + "    \"offset\": [6, 6],\n"
                + "    \"font_size\": \"normal\",\n"
                + "    \"color\": [0.55, 0.8, 1.0],\n"
                + "    \"shadow\": true,\n"
                + "    \"layer\": 10\n"
                + "  }\n"
                + "}\n";
    }

    private static byte[] iconPng() {
        Bitmap bmp = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFF05070D);
        c.drawRect(0, 0, 256, 256, p);
        p.setColor(0xFFE8F2FF);
        c.drawCircle(118, 128, 72, p);
        p.setColor(0xFF05070D);
        c.drawCircle(152, 108, 62, p);
        p.setColor(0xFF9D7BFF);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(9);
        c.drawArc(28, 84, 228, 196, 18, 144, false, p);
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xFF7CC4FF);
        c.drawCircle(206, 96, 11, p);
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        bmp.compress(Bitmap.CompressFormat.PNG, 100, bos);
        return bos.toByteArray();
    }

    /** Crosshair propio: sustituye la textura del juego vía resource pack. */
    private static byte[] crosshairPng() {
        Bitmap bmp = Bitmap.createBitmap(32, 32, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint();
        p.setColor(0xFF7CC4FF);
        // Brazos con hueco central, estilo cliente PvP.
        c.drawRect(15, 4, 17, 12, p);
        c.drawRect(15, 20, 17, 28, p);
        c.drawRect(4, 15, 12, 17, p);
        c.drawRect(20, 15, 28, 17, p);
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        bmp.compress(Bitmap.CompressFormat.PNG, 100, bos);
        return bos.toByteArray();
    }

    private static void put(ZipOutputStream zip, String name, byte[] data)
            throws Exception {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(data);
        zip.closeEntry();
    }
}
