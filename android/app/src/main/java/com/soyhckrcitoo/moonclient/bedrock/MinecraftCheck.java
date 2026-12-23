package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;

/**
 * MoonClient Bedrock es una app compañera legal: exige el Minecraft Bedrock
 * oficial instalado desde Google Play. No incluye el juego, no lo modifica
 * y no se salta ninguna licencia. Si no está, solo ofrece su ficha oficial.
 */
final class MinecraftCheck {
    static final String PACKAGE = "com.mojang.minecraftpe";
    static final String PLAY_URL =
            "https://play.google.com/store/apps/details?id=" + PACKAGE;

    private MinecraftCheck() {}

    static final class Status {
        final boolean installed;
        final String versionName;
        Status(boolean i, String v) { installed = i; versionName = v; }
    }

    static Status status(Context c) {
        try {
            PackageInfo info = c.getPackageManager().getPackageInfo(PACKAGE, 0);
            return new Status(true, info.versionName == null ? "?" : info.versionName);
        } catch (PackageManager.NameNotFoundException e) {
            return new Status(false, null);
        }
    }

    /** Abre el juego oficial tal cual, sin tocarlo. */
    static boolean launch(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(PACKAGE);
        if (i == null) return false;
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
        return true;
    }

    static void openPlayStore(Context c) {
        try {
            c.startActivity(new Intent(Intent.ACTION_VIEW,
                    Uri.parse("market://details?id=" + PACKAGE)));
        } catch (Exception e) {
            c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(PLAY_URL)));
        }
    }

    /**
     * Enlace oficial de Bedrock para añadir un servidor externo.
     * Formato documentado por la comunidad/Mojang:
     * minecraft://addExternalServer=NOMBRE|DIRECCION:PUERTO
     */
    static Uri addServerUri(String name, String host, int port) {
        String safeName = name.replace("|", " ").trim();
        return Uri.parse("minecraft://addExternalServer="
                + Uri.encode(safeName) + "|" + host.trim() + ":" + port);
    }

    static boolean openAddServer(Context c, String name, String host, int port) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, addServerUri(name, host, port));
            i.setPackage(PACKAGE);
            c.startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
