package com.soyhckrcitoo.moonclient.bedrock;

import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class LogicTest {
    @Test public void serverValidation() {
        assertNull(Servers.validate("MoontopiaSMP", "MoontopiaSMP.aternos.me", "19132"));
        assertNotNull(Servers.validate("", "host.com", "19132"));
        assertNotNull(Servers.validate("X", "host con espacios.com", "19132"));
        assertNotNull(Servers.validate("X", "host.com", "99999"));
        assertNotNull(Servers.validate("X", "host.com", "abc"));
    }

    @Test public void moderationBlocks() {
        assertNull(Moderation.check("galaxia morada con cuernos"));
        assertNotNull(Moderation.check("skin desnuda"));
        assertNotNull(Moderation.check("Pikachu de Pokemon"));
        assertNotNull(Moderation.check(""));
    }

    @Test public void modulesHonestStates() {
        boolean hasImplemented = false, hasImpossible = false;
        for (Modules.Module m : Modules.ALL) {
            if (m.state.equals("Implementado")) hasImplemented = true;
            if (m.state.startsWith("No posible")) {
                hasImpossible = true;
                assertTrue("lo imposible no debe ser activable", !m.toggleable);
            }
        }
        assertTrue(hasImplemented && hasImpossible);
    }
}
