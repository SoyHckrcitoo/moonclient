package com.soyhckrcitoo.moonclient.bedrock;

import java.text.Normalizer;
import java.util.Locale;

/**
 * Moderación básica no desactivable para descripciones de skins.
 * Bloquea contenido sexual, odio y marcas/personajes con copyright.
 */
final class Moderation {
    private static final String[] BLOCKED = {
        "desnudo", "desnuda", "nude", "naked", "porno", "porn", "sexual", "sexo",
        "erotico", "erotica", "fetiche", "fetish", "menor", "child", "kid",
        "nazi", "hitler", "odio", "racista", "terrorista",
        "disney", "marvel", "pokemon", "pikachu", "mickey", "spiderman",
        "batman", "superman", "naruto", "goku", "fortnite", "roblox",
        "lunar client", "badlion", "optifine"
    };

    private Moderation() {}

    static String normalize(String s) {
        String n = Normalizer.normalize(s.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        return n.replaceAll("\\p{M}", "");
    }

    /** Devuelve el motivo de bloqueo o null si la descripción pasa. */
    static String check(String prompt) {
        if (prompt == null || prompt.trim().length() < 3)
            return "Describe la skin con al menos unas palabras.";
        String n = " " + normalize(prompt) + " ";
        for (String w : BLOCKED) {
            if (n.contains(w)) {
                return "Descripción bloqueada por moderación («" + w
                        + "»). MoonClient no genera contenido sexual, de odio ni personajes con copyright.";
            }
        }
        return null;
    }
}
