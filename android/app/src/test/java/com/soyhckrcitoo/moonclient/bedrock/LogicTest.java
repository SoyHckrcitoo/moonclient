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
        assertFalse(NameMc.validSkinPng(null));
        assertFalse(NameMc.validSkinPng(new byte[10]));
        assertFalse(NameMc.validSkinPng("no soy un png de skin".getBytes()));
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
