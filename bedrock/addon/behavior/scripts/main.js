// MoonClient Bedrock — módulos integrados con la Script API oficial.
// Funciona en mundos donde este behavior pack esté activado (y en
// servidores solo si el servidor lo instala). Sin inyección: es un pack.
import { world, system, EquipmentSlot } from "@minecraft/server";

const CONFIG = {"coords": true, "direction": true, "speed": true, "worldclock": true, "vitals": true, "armorhud": true, "potions": true, "helditem": true, "counters": true, "waypoints": true, "hits": true, "fullbright": true};
// Cosméticos equipados en la app (uno por tipo, de 2.500 por tipo).
const COSMETICS = {"aura": {"name": "Aura Lunar sin Contexto", "particle": "minecraft:endrod", "sound": "random.levelup", "line": "esto es cine"}, "muerte": {"name": "Muerte Galaxia sin Contexto", "particle": "minecraft:totem_particle", "sound": "random.explode", "line": "modo tieso activado"}, "kill": {"name": "Kill Neón sin Contexto", "particle": "minecraft:crit_particle", "sound": "random.levelup", "line": "esto se celebra"}, "meme": {"name": "Meme Lunar sin Contexto", "particle": "minecraft:heart_particle", "sound": "random.pop", "line": "esto no estaba en el guion"}, "emote": {"name": "Emote Lunar sin Contexto", "particle": "minecraft:enchantment_table_particle", "sound": "note.pling", "line": "confía en el proceso"}, "badge": {"name": "Badge Lunar sin Contexto", "particle": "minecraft:endrod", "sound": "random.orb", "line": "respeto máximo"}};

const TOGGLES = ["coords", "direction", "speed", "worldclock", "vitals",
  "armorhud", "potions", "helditem", "counters", "waypoints", "hits",
  "fullbright"];

function playerConfig(player) {
  let saved = {};
  try {
    const raw = player.getDynamicProperty("moon:config");
    if (typeof raw === "string" && raw) saved = JSON.parse(raw);
  } catch (e) { saved = {}; }
  const cfg = {};
  for (const key of TOGGLES) {
    cfg[key] = key in saved ? !!saved[key] : !!CONFIG[key];
  }
  return cfg;
}

function saveConfig(player, cfg) {
  try { player.setDynamicProperty("moon:config", JSON.stringify(cfg)); } catch (e) {}
}

function getNumber(player, key) {
  try {
    const v = player.getDynamicProperty(key);
    return typeof v === "number" ? v : 0;
  } catch (e) { return 0; }
}

function addNumber(player, key, delta) {
  const v = getNumber(player, key) + delta;
  try { player.setDynamicProperty(key, v); } catch (e) {}
  return v;
}

function getWaypoints(player) {
  try {
    const raw = player.getDynamicProperty("moon:waypoints");
    if (typeof raw === "string" && raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
}

function saveWaypoints(player, list) {
  try { player.setDynamicProperty("moon:waypoints", JSON.stringify(list)); } catch (e) {}
}

function cardinal(yaw) {
  const dirs = ["S", "SO", "O", "NO", "N", "NE", "E", "SE"];
  const idx = Math.round((((yaw % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function shortId(typeId) {
  if (!typeId) return "—";
  return typeId.replace("minecraft:", "").replace(/_/g, " ");
}

function clockText() {
  const t = world.getTimeOfDay(); // 0 = amanecer, 6000 = mediodía
  const hours = Math.floor(((t + 6000) % 24000) / 1000);
  const minutes = Math.floor((((t + 6000) % 24000) % 1000) / 1000 * 60);
  const hh = hours < 10 ? "0" + hours : "" + hours;
  const mm = minutes < 10 ? "0" + minutes : "" + minutes;
  let day = 0;
  try { day = world.getDay(); } catch (e) {}
  return "Día " + day + " · " + hh + ":" + mm;
}

const hitTimes = new Map(); // nombre -> [timestamps ms]

function hitsPerSecond(player) {
  const now = Date.now();
  const list = (hitTimes.get(player.name) || []).filter((t) => now - t < 1000);
  hitTimes.set(player.name, list);
  return list.length;
}

function armorText(player) {
  try {
    const eq = player.getComponent("minecraft:equippable");
    if (!eq) return "";
    const slots = [EquipmentSlot.Head, EquipmentSlot.Chest,
      EquipmentSlot.Legs, EquipmentSlot.Feet];
    const parts = [];
    for (const slot of slots) {
      const item = eq.getEquipment(slot);
      if (item) parts.push(shortId(item.typeId));
    }
    return parts.length ? "🛡 " + parts.join(" · ") : "";
  } catch (e) { return ""; }
}

function effectsText(player) {
  try {
    const effects = player.getEffects();
    if (!effects || !effects.length) return "";
    return "✨ " + effects.map((e) =>
      shortId(e.typeId) + " " + (e.amplifier + 1) +
      " (" + Math.ceil(e.duration / 20) + "s)").join(" · ");
  } catch (e) { return ""; }
}

function waypointText(player) {
  const list = getWaypoints(player);
  if (!list.length) return "";
  const p = player.location;
  let best = null;
  for (const wp of list) {
    if (wp.dimension !== player.dimension.id) continue;
    const dx = wp.x - p.x, dz = wp.z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (!best || dist < best.dist) best = { wp: wp, dist: dist, dx: dx, dz: dz };
  }
  if (!best) return "";
  // Rumbo hacia el waypoint con la misma convención que cardinal().
  const yawTo = Math.atan2(-best.dx, best.dz) * 180 / Math.PI;
  return "📍 " + best.wp.name + " " + Math.round(best.dist) + "m " + cardinal(yawTo);
}

function hudLine(player) {
  const cfg = playerConfig(player);
  const parts = [];
  const loc = player.location;
  if (cfg.coords) {
    parts.push("XYZ " + Math.floor(loc.x) + " " + Math.floor(loc.y) + " " + Math.floor(loc.z));
  }
  if (cfg.direction) {
    try { parts.push("🧭 " + cardinal(player.getRotation().y)); } catch (e) {}
  }
  if (cfg.speed) {
    try {
      const v = player.getVelocity();
      const speed = Math.sqrt(v.x * v.x + v.z * v.z) * 20;
      parts.push(speed.toFixed(1) + " m/s");
    } catch (e) {}
  }
  if (cfg.worldclock) parts.push("🕐 " + clockText());
  if (cfg.vitals) {
    try {
      const health = player.getComponent("minecraft:health");
      const hp = health ? Math.ceil(health.currentValue) : "?";
      parts.push("❤ " + hp + " · Nv " + player.level);
    } catch (e) {}
  }
  if (cfg.helditem) {
    try {
      const inv = player.getComponent("minecraft:inventory");
      const item = inv && inv.container
        ? inv.container.getItem(player.selectedSlotIndex) : undefined;
      if (item) parts.push("✋ " + shortId(item.typeId) +
        (item.amount > 1 ? " x" + item.amount : ""));
    } catch (e) {}
  }
  if (cfg.counters) {
    parts.push("⚔ " + getNumber(player, "moon:kills") +
      " · ☠ " + getNumber(player, "moon:deaths"));
  }
  if (cfg.hits) parts.push(hitsPerSecond(player) + " golpes/s");
  if (cfg.waypoints) {
    const wp = waypointText(player);
    if (wp) parts.push(wp);
  }
  const lines = [];
  if (parts.length) lines.push(parts.join("  §8|§r  "));
  if (cfg.armorhud) {
    const a = armorText(player);
    if (a) lines.push(a);
  }
  if (cfg.potions) {
    const fx = effectsText(player);
    if (fx) lines.push(fx);
  }
  return lines.join("\n");
}

// HUD integrado en la actionbar, actualizado 2 veces por segundo.
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    try {
      const cfg = playerConfig(player);
      if (cfg.fullbright) {
        // Visión nocturna renovada: fullbright real dentro del mundo.
        player.addEffect("night_vision", 400,
          { amplifier: 0, showParticles: false });
      }
      const text = hudLine(player);
      if (text) player.onScreenDisplay.setActionBar("§b" + text);
    } catch (e) {}
  }
}, 10);

world.afterEvents.playerSpawn.subscribe((event) => {
  if (!event.initialSpawn) return;
  try {
    event.player.sendMessage(
      "§b🌙 MoonClient§r activo en este mundo. Escribe §e!moon§r para ver comandos.");
  } catch (e) {}
});

world.afterEvents.entityDie.subscribe((event) => {
  try {
    const dead = event.deadEntity;
    if (dead && dead.typeId === "minecraft:player") {
      const deaths = addNumber(dead, "moon:deaths", 1);
      dead.sendMessage("§7☠ Muertes: " + deaths);
      playDeathCosmetic(dead);
    }
    const killer = event.damageSource && event.damageSource.damagingEntity;
    if (killer && killer.typeId === "minecraft:player" &&
        (!dead || dead.id !== killer.id)) {
      const kills = addNumber(killer, "moon:kills", 1);
      killer.sendMessage("§7⚔ Kills: " + kills);
      playKillCosmetic(killer, dead);
    }
  } catch (e) {}
});

world.afterEvents.entityHitEntity.subscribe((event) => {
  try {
    const attacker = event.damagingEntity;
    if (attacker && attacker.typeId === "minecraft:player") {
      const list = hitTimes.get(attacker.name) || [];
      list.push(Date.now());
      hitTimes.set(attacker.name, list);
    }
  } catch (e) {}
});

function helpText() {
  return [
    "§b🌙 MoonClient§r — comandos:",
    "§e!moon toggle <módulo>§r activa/apaga: " + TOGGLES.join(", "),
    "§e!moon wp set <nombre>§r guarda waypoint aquí",
    "§e!moon wp list§r lista tus waypoints",
    "§e!moon wp del <nombre>§r borra un waypoint",
    "§e!moon emote§r / §e!moon meme§r / §e!moon efecto§r cosméticos equipados",
    "§e!moon cos§r lista tus cosméticos equipados",
    "§e!moon reset§r reinicia kills/muertes"
  ].join("\n");
}

world.beforeEvents.chatSend.subscribe((event) => {
  const message = event.message.trim();
  if (!message.toLowerCase().startsWith("!moon")) return;
  event.cancel = true;
  const player = event.sender;
  const args = message.split(/\s+/).slice(1);
  const sub = (args[0] || "help").toLowerCase();

  // Los cambios de estado van en el siguiente tick (beforeEvents es de solo lectura).
  system.run(() => {
    try {
      if (sub === "toggle" && args[1]) {
        const key = args[1].toLowerCase();
        if (TOGGLES.indexOf(key) === -1) {
          player.sendMessage("§cMódulo desconocido. Válidos: " + TOGGLES.join(", "));
          return;
        }
        const cfg = playerConfig(player);
        cfg[key] = !cfg[key];
        saveConfig(player, cfg);
        if (key === "fullbright" && !cfg[key]) {
          try { player.removeEffect("night_vision"); } catch (e) {}
        }
        player.sendMessage("§b🌙 " + key + "§r: " + (cfg[key] ? "§aON" : "§cOFF"));
      } else if (sub === "wp" && args[1] === "set" && args[2]) {
        const name = args.slice(2).join(" ").slice(0, 24);
        const list = getWaypoints(player).filter((w) => w.name !== name);
        if (list.length >= 20) {
          player.sendMessage("§cMáximo 20 waypoints. Borra uno con !moon wp del <nombre>.");
          return;
        }
        const loc = player.location;
        list.push({ name: name, x: Math.floor(loc.x), y: Math.floor(loc.y),
          z: Math.floor(loc.z), dimension: player.dimension.id });
        saveWaypoints(player, list);
        player.sendMessage("§b📍 Waypoint «" + name + "»§r guardado en " +
          Math.floor(loc.x) + " " + Math.floor(loc.y) + " " + Math.floor(loc.z));
      } else if (sub === "wp" && args[1] === "list") {
        const list = getWaypoints(player);
        player.sendMessage(list.length
          ? "§b📍 Waypoints§r:\n" + list.map((w) =>
              "· " + w.name + " (" + w.x + " " + w.y + " " + w.z + ")").join("\n")
          : "Sin waypoints. Guarda uno con §e!moon wp set <nombre>§r.");
      } else if (sub === "wp" && args[1] === "del" && args[2]) {
        const name = args.slice(2).join(" ");
        const before = getWaypoints(player);
        const list = before.filter((w) => w.name !== name);
        saveWaypoints(player, list);
        player.sendMessage(list.length < before.length
          ? "§b📍 «" + name + "»§r borrado." : "§cNo existe «" + name + "».");
      } else if (sub === "emote" || sub === "meme" || sub === "efecto") {
        playActionCosmetic(player, sub);
      } else if (sub === "cos") {
        const names = Object.keys(COSMETICS).map((k) => "· " + k + ": " + COSMETICS[k].name);
        player.sendMessage(names.length
          ? "§b🌙 Cosméticos equipados§r:\n" + names.join("\n")
          : "Sin cosméticos equipados. Elígelos en la app MoonClient y genera el pack.");
      } else if (sub === "reset") {
        try {
          player.setDynamicProperty("moon:kills", 0);
          player.setDynamicProperty("moon:deaths", 0);
        } catch (e) {}
        player.sendMessage("§b🌙§r Contadores reiniciados.");
      } else {
        player.sendMessage(helpText());
      }
    } catch (e) {}
  });
});

// ---------- Cosméticos equipados (2.500 por tipo en la app) ----------
// En Bedrock se materializan con partículas/sonidos/mensajes de la
// Script API dentro de mundos con el pack activado. Capas/alas/etc.
// son estelas de partículas, no modelos 3D: se dice tal cual.
function burst(entity, particle, count, radius, height) {
  try {
    const loc = entity.location;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      entity.dimension.spawnParticle(particle, {
        x: loc.x + Math.cos(a) * radius,
        y: loc.y + height,
        z: loc.z + Math.sin(a) * radius
      });
    }
  } catch (e) {}
}

function playSound(player, sound) {
  try { player.playSound(sound); } catch (e) {}
}

function badgePrefix() {
  return COSMETICS.badge ? "§d[" + COSMETICS.badge.name + "]§r " : "";
}

function playDeathCosmetic(player) {
  const c = COSMETICS.muerte;
  if (c) {
    burst(player, c.particle, 24, 1.2, 1.0);
    burst(player, c.particle, 16, 0.6, 1.8);
    playSound(player, c.sound);
    try {
      world.sendMessage(badgePrefix() + "§7☠ " + player.name +
        " ha caído: " + c.name + "§r");
    } catch (e) {}
  }
  const meme = COSMETICS.meme;
  if (meme) {
    try { player.sendMessage("§e😂 " + meme.line); } catch (e) {}
  }
}

function playKillCosmetic(killer, victim) {
  const c = COSMETICS.kill;
  if (c) {
    if (victim) burst(victim, c.particle, 20, 1.0, 1.0);
    burst(killer, c.particle, 12, 0.8, 1.6);
    playSound(killer, c.sound);
    try {
      killer.sendMessage(badgePrefix() + "§c⚔ " + c.name + "§r");
    } catch (e) {}
  }
  const meme = COSMETICS.meme;
  if (meme) {
    try {
      world.sendMessage(badgePrefix() + "§e😂 " + killer.name + ": " + meme.line);
    } catch (e) {}
  }
}

function playActionCosmetic(player, kind) {
  const c = COSMETICS[kind];
  if (!c) {
    player.sendMessage("§cNo tienes " + kind + " equipado. Elígelo en la app MoonClient.");
    return;
  }
  burst(player, c.particle, 18, 1.0, 1.4);
  playSound(player, c.sound);
  try {
    if (kind === "meme") {
      world.sendMessage(badgePrefix() + "§e😂 " + player.name + ": " + c.line);
    } else {
      world.sendMessage(badgePrefix() + "§b✨ " + player.name + " usa " + c.name);
    }
  } catch (e) {}
}

// Auras y compañía: partículas periódicas alrededor del jugador.
let cosTick = 0;
system.runInterval(() => {
  cosTick++;
  for (const player of world.getAllPlayers()) {
    try {
      const loc = player.location;
      const a = (cosTick % 20) / 20 * Math.PI * 2;
      const orbit = (c, radius, height, phase) => {
        if (!c) return;
        player.dimension.spawnParticle(c.particle, {
          x: loc.x + Math.cos(a + phase) * radius,
          y: loc.y + height,
          z: loc.z + Math.sin(a + phase) * radius
        });
      };
      orbit(COSMETICS.aura, 1.1, 0.4, 0);
      orbit(COSMETICS.aura, 1.1, 1.2, Math.PI);
      orbit(COSMETICS.mascota, 1.6, 0.7, 1.5);
      orbit(COSMETICS.accesorio, 0.9, 2.1, 3.0);
      if (COSMETICS.sombrero) orbit(COSMETICS.sombrero, 0.45, 2.05, 0.8);
      if (COSMETICS.mascara) {
        const rot = player.getRotation().y * Math.PI / 180;
        player.dimension.spawnParticle(COSMETICS.mascara.particle, {
          x: loc.x - Math.sin(rot) * 0.45,
          y: loc.y + 1.62,
          z: loc.z + Math.cos(rot) * 0.45
        });
      }
      // Estelas traseras: capa, alas y mochila.
      const vel = player.getVelocity();
      const moving = Math.abs(vel.x) + Math.abs(vel.z) > 0.02;
      if (moving) {
        const rot = player.getRotation().y * Math.PI / 180;
        const backX = Math.sin(rot), backZ = -Math.cos(rot);
        const trail = (c, side, height) => {
          if (!c) return;
          player.dimension.spawnParticle(c.particle, {
            x: loc.x + backX * 0.5 + Math.cos(rot) * side,
            y: loc.y + height,
            z: loc.z + backZ * 0.5 + Math.sin(rot) * side
          });
        };
        trail(COSMETICS.capa, 0, 1.2);
        trail(COSMETICS.alas, 0.7, 1.5);
        trail(COSMETICS.alas, -0.7, 1.5);
        trail(COSMETICS.mochila, 0, 1.45);
      }
    } catch (e) {}
  }
}, 4);
