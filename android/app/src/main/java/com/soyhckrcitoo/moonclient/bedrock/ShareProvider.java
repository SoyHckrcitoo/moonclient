package com.soyhckrcitoo.moonclient.bedrock;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Comparte archivos propios (packs .mcpack, skins PNG) con Minecraft u otras
 * apps sin exponer rutas. Solo sirve archivos dentro de filesDir/share.
 */
public class ShareProvider extends ContentProvider {
    static Uri uriFor(String fileName) {
        return Uri.parse("content://com.soyhckrcitoo.moonclient.bedrock.share/"
                + Uri.encode(fileName));
    }

    static File shareDir(android.content.Context c) {
        File d = new File(c.getFilesDir(), "share");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        String name = uri.getLastPathSegment();
        if (name == null || name.contains("/") || name.contains("..")) {
            throw new FileNotFoundException("nombre no válido");
        }
        File f = new File(shareDir(getContext()), name);
        if (!f.exists()) throw new FileNotFoundException(name);
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri uri) {
        String n = uri.getLastPathSegment();
        if (n != null && n.endsWith(".png")) return "image/png";
        if (n != null && n.endsWith(".apk")) return "application/vnd.android.package-archive";
        if (n != null && n.endsWith(".mcpack")) return "application/octet-stream";
        if (n != null && n.endsWith(".mcaddon")) return "application/octet-stream";
        if (n != null && n.endsWith(".mcworld")) return "application/octet-stream";
        return "application/octet-stream";
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
