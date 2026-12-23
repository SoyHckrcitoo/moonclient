package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Actualización dentro de la app: comprueba la última release de
 * GitHub, busca el APK de Bedrock más nuevo que el instalado y lo
 * descarga para que Android lo instale ENCIMA, sin desinstalar ni
 * perder datos. Eso solo funciona si todas las versiones se firman
 * con la misma clave: la clave debug de MoonClient es persistente
 * (ver docs/BEDROCK.md) y no debe cambiar nunca.
 */
final class Updater {
    static final String CURRENT = "0.4.0";
    private static final String LATEST_URL =
            "https://api.github.com/repos/SoyHckrcitoo/moonclient/releases/latest";
    private static final Pattern ASSET_RE = Pattern.compile(
            "\"name\"\\s*:\\s*\"(MoonClient-Bedrock-([0-9]+\\.[0-9]+\\.[0-9]+)\\.apk)\""
            + "[\\s\\S]*?\"browser_download_url\"\\s*:\\s*\"([^\"]+)\"");

    static final class Update {
        String version;
        String fileName;
        String downloadUrl;
    }

    interface Progress {
        void onProgress(int percent);
    }

    private Updater() {}

    /** Compara versiones x.y.z: >0 si a es más nueva que b. Puro. */
    static int compareVersions(String a, String b) {
        String[] pa = a.split("\\."), pb = b.split("\\.");
        for (int i = 0; i < 3; i++) {
            int va = i < pa.length ? parseInt(pa[i]) : 0;
            int vb = i < pb.length ? parseInt(pb[i]) : 0;
            if (va != vb) return va - vb;
        }
        return 0;
    }

    private static int parseInt(String s) {
        try { return Integer.parseInt(s.trim()); }
        catch (NumberFormatException e) { return 0; }
    }

    /** Extrae el APK Bedrock más nuevo del JSON de la release. Puro. */
    static Update parseLatest(String releaseJson, String current) {
        if (releaseJson == null) return null;
        Matcher m = ASSET_RE.matcher(releaseJson);
        Update best = null;
        while (m.find()) {
            String version = m.group(2);
            if (compareVersions(version, current) <= 0) continue;
            if (best != null && compareVersions(version, best.version) <= 0) {
                continue;
            }
            Update u = new Update();
            u.fileName = m.group(1);
            u.version = version;
            u.downloadUrl = m.group(3);
            best = u;
        }
        return best;
    }

    /** Busca actualización. Null si no hay o la red falla. Fuera del hilo UI. */
    static Update check() throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(LATEST_URL)
                .openConnection();
        c.setRequestProperty("User-Agent",
                "SoyHckrcitoo/MoonClient-Bedrock/" + CURRENT);
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        try {
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new Exception("GitHub respondió HTTP " + code);
            }
            try (InputStream in = c.getInputStream();
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > 1024 * 1024) {
                        throw new Exception("respuesta demasiado grande");
                    }
                }
                return parseLatest(out.toString(StandardCharsets.UTF_8.name()),
                        CURRENT);
            }
        } finally {
            c.disconnect();
        }
    }

    /** Descarga el APK a la carpeta compartible. Fuera del hilo UI. */
    static File download(Context ctx, Update u, Progress progress)
            throws Exception {
        File out = new File(ShareProvider.shareDir(ctx), u.fileName);
        HttpURLConnection c = (HttpURLConnection) new URL(u.downloadUrl)
                .openConnection();
        c.setRequestProperty("User-Agent",
                "SoyHckrcitoo/MoonClient-Bedrock/" + CURRENT);
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        c.setInstanceFollowRedirects(true);
        try {
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new Exception("descarga HTTP " + code);
            }
            long total = c.getContentLengthLong();
            long done = 0;
            int lastPct = -1;
            try (InputStream in = c.getInputStream();
                 FileOutputStream os = new FileOutputStream(out)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) {
                    os.write(buf, 0, n);
                    done += n;
                    if (done > 64L * 1024 * 1024) {
                        throw new Exception("APK demasiado grande");
                    }
                    if (progress != null && total > 0) {
                        int pct = (int) (done * 100 / total);
                        if (pct != lastPct) {
                            lastPct = pct;
                            progress.onProgress(pct);
                        }
                    }
                }
            }
            if (out.length() < 10000) throw new Exception("APK descargado vacío");
            return out;
        } finally {
            c.disconnect();
        }
    }
}
