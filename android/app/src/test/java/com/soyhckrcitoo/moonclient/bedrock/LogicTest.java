package com.soyhckrcitoo.moonclient.bedrock;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.HashSet;
import java.util.Set;

public class LogicTest {
    @Test public void cosmetics2500PerTypeUniqueNames() {
        assertEquals(14, Cosmetics.TYPE_IDS.length);
        assertEquals(2500, Cosmetics.PER_TYPE);
        for (int t = 0; t < Cosmetics.TYPE_IDS.length; t++) {
            Set<String> names = new HashSet<>();
            for (int i = 0; i < Cosmetics.PER_TYPE; i++) {
                assertTrue("nombre duplicado en " + Cosmetics.TYPE_IDS[t],
                        names.add(Cosmetics.name(t, i)));
            }
            assertEquals(2500, names.size());
        }
    }

    @Test public void cosmeticsSearchAndRarity() {
        assertTrue(Cosmetics.matches(0, 0, ""));
        assertTrue(Cosmetics.matches(13, 5, "meme"));
        assertFalse(Cosmetics.matches(0, 0, "zzz-no-existe"));
        assertEquals("Common", Cosmetics.rarity(0));
        assertEquals("Exclusive", Cosmetics.rarity(99));
    }

    @Test public void skinPngValidationRejectsGarbage() {
        assertFalse(Skins.validSkinPng(null));
        assertFalse(Skins.validSkinPng(new byte[10]));
        assertFalse(Skins.validSkinPng("no soy un png de skin".getBytes()));
        // PNG mínimo con IHDR 64x64: válido; 32x32: no es skin.
        assertTrue(Skins.validSkinPng(fakePng(64, 64)));
        assertTrue(Skins.validSkinPng(fakePng(64, 32)));
        assertFalse(Skins.validSkinPng(fakePng(32, 32)));
    }

    private static byte[] fakePng(int w, int h) {
        byte[] d = new byte[24];
        int[] sig = {0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        for (int i = 0; i < sig.length; i++) d[i] = (byte) sig[i];
        d[16] = (byte) (w >>> 24); d[17] = (byte) (w >>> 16);
        d[18] = (byte) (w >>> 8); d[19] = (byte) w;
        d[20] = (byte) (h >>> 24); d[21] = (byte) (h >>> 16);
        d[22] = (byte) (h >>> 8); d[23] = (byte) h;
        return d;
    }

    @Test public void officialSkinChainParsing() {
        // Respuestas reales verificadas el 2026-12-23 (recortadas).
        String lookup = "{ \"id\" : \"1e3ab7c9764749699f3aeb0d7f22e4e3\","
                + " \"name\" : \"SoyHckrcitoo\" }";
        assertEquals("1e3ab7c9764749699f3aeb0d7f22e4e3",
                Skins.extractId(lookup));
        String texturesJson = "{\"textures\":{\"SKIN\":{\"url\":"
                + "\"http://textures.minecraft.net/texture/4b35b5e20c0b63cdaa13d63170d8f8a70a8a8a8a\"}}";
        String b64 = java.util.Base64.getEncoder().encodeToString(
                texturesJson.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        String profile = "{\"properties\":[{\"name\":\"textures\","
                + "\"value\":\"" + b64 + "\"}]}";
        assertEquals(texturesJson, Skins.extractTexturesJson(profile));
        assertEquals("https://textures.minecraft.net/texture/"
                        + "4b35b5e20c0b63cdaa13d63170d8f8a70a8a8a8a",
                Skins.extractSkinUrl(Skins.extractTexturesJson(profile)));
        assertTrue(Skins.isUsername("SoyHckrcitoo"));
        assertFalse(Skins.isUsername("no es usuario!"));
    }

    @Test public void updaterParsingAndVersions() {
        assertTrue(Updater.compareVersions("0.4.0", "0.3.0") > 0);
        assertTrue(Updater.compareVersions("0.4.0", "0.4.0") == 0);
        assertTrue(Updater.compareVersions("0.3.9", "0.4.0") < 0);
        String release = "{\"assets\":["
                + "{\"name\":\"MoonClient-Bedrock-0.4.0.apk\","
                + "\"browser_download_url\":\"https://example.test/0.4.0.apk\"},"
                + "{\"name\":\"MoonClient-Bedrock-0.5.1.apk\","
                + "\"browser_download_url\":\"https://example.test/0.5.1.apk\"},"
                + "{\"name\":\"MoonClient-Setup-0.1.0.exe\","
                + "\"browser_download_url\":\"https://example.test/setup.exe\"}]}";
        Updater.Update u = Updater.parseLatest(release, "0.4.0");
        assertEquals("0.5.1", u.version);
        assertEquals("https://example.test/0.5.1.apk", u.downloadUrl);
        assertEquals(null, Updater.parseLatest(release, "0.5.1"));
    }

    @Test public void modulesHonestStates() {
        boolean hasIntegrated = false, hasImpossible = false;
        Set<String> ids = new HashSet<>();
        for (Modules.Module m : Modules.ALL) {
            assertTrue("id duplicado: " + m.id, ids.add(m.id));
            if (m.state.equals("Integrado")) hasIntegrated = true;
            if (m.state.equals("No posible")) {
                hasImpossible = true;
                assertTrue("lo imposible no debe ser activable", !m.toggleable);
            }
        }
        assertTrue(hasIntegrated && hasImpossible);
    }

    @Test public void scriptIdsExistAsToggleableModules() {
        Set<String> toggleable = new HashSet<>();
        for (Modules.Module m : Modules.ALL) {
            if (m.toggleable) toggleable.add(m.id);
        }
        for (String id : Modules.SCRIPT_IDS) {
            assertTrue("falta módulo de script: " + id, toggleable.contains(id));
        }
        assertEquals(12, Modules.SCRIPT_IDS.length);
    }
}
