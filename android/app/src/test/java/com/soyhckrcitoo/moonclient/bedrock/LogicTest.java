package com.soyhckrcitoo.moonclient.bedrock;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.HashSet;
import java.util.Set;

public class LogicTest {
    @Test public void moderationBlocks() {
        assertNull(Moderation.check("galaxia morada con cuernos"));
        assertNotNull(Moderation.check("skin desnuda"));
        assertNotNull(Moderation.check("Pikachu de Pokemon"));
        assertNotNull(Moderation.check(""));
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
