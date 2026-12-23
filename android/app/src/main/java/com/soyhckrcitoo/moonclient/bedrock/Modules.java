package com.soyhckrcitoo.moonclient.bedrock;

/**
 * Módulos MoonClient integrados en Bedrock, como en Java pero por las vías
 * oficiales del juego: behavior pack con Script API (@minecraft/server) y
 * resource pack con JSON UI/texturas. Sin ventana externa, sin inyección.
 *
 * Dónde funcionan: en tus mundos con el pack activado. En servidores solo
 * si el servidor instala el pack; ningún cliente puede meter módulos en un
 * servidor ajeno sin modificar el juego, y eso no se hace ni se finge.
 */
final class Modules {
    static final class Module {
        final String id, name, category, state, note;
        final boolean toggleable;
        Module(String id, String name, String cat, String state, String note, boolean t) {
            this.id = id; this.name = name; this.category = cat;
            this.state = state; this.note = note; this.toggleable = t;
        }
    }

    /** Módulos que viajan en la configuración del script generado. */
    static final String[] SCRIPT_IDS = {
        "coords", "direction", "speed", "worldclock", "vitals", "armorhud",
        "potions", "helditem", "counters", "waypoints", "hits", "fullbright"
    };

    private static final String HUD = "HUD integrado (Script API)";
    private static final String RP = "Resource pack (JSON UI)";
    private static final String NO = "No posible sin modificar el juego";

    static final Module[] ALL = {
        new Module("coords", "Coordenadas XYZ", HUD, "Integrado",
                "Posición real en la actionbar del juego, como el HUD de Java.", true),
        new Module("direction", "Dirección / brújula", HUD, "Integrado",
                "Rumbo cardinal (N, NE, E…) desde tu rotación real.", true),
        new Module("speed", "Velocidad", HUD, "Integrado",
                "Metros por segundo reales desde tu velocidad en el mundo.", true),
        new Module("worldclock", "Reloj del mundo", HUD, "Integrado",
                "Día y hora del mundo (amanecer, mediodía, noche).", true),
        new Module("vitals", "Vida y nivel", HUD, "Integrado",
                "Corazones actuales y nivel de experiencia en el HUD.", true),
        new Module("armorhud", "Armor HUD", HUD, "Integrado",
                "Piezas de armadura equipadas, leídas por la Script API oficial.", true),
        new Module("potions", "Potion Effects HUD", HUD, "Integrado",
                "Efectos activos con nivel y segundos restantes.", true),
        new Module("helditem", "Ítem en mano", HUD, "Integrado",
                "Nombre y cantidad de lo que llevas seleccionado.", true),
        new Module("counters", "Kills / muertes", HUD, "Integrado",
                "Contadores persistentes por jugador en el mundo, con aviso al morir/matar.", true),
        new Module("waypoints", "Waypoints", HUD, "Integrado",
                "!moon wp set <nombre> en el chat; el HUD muestra distancia y rumbo al más cercano.", true),
        new Module("hits", "Golpes por segundo", HUD, "Integrado",
                "Impactos reales registrados por el juego. No son clics: Bedrock no expone clics.", true),
        new Module("fullbright", "Fullbright", HUD, "Integrado",
                "Visión nocturna renovada por script: se ve todo claro en tu mundo.", true),
        new Module("label", "Etiqueta MoonClient", RP, "Integrado",
                "Tu texto fijo en la esquina del HUD del juego (JSON UI oficial).", true),
        new Module("crosshair", "Crosshair personalizado", RP, "Integrado",
                "Mira propia estilo PvP sustituyendo la textura del juego.", true),
        new Module("skins", "Buscador de skins NameMC", RP, "Integrado",
                "Busca skins en NameMC y póntela directo: se importa a Minecraft y se equipa en el vestidor.", false),
        new Module("cosmetics", "Cosméticos 2.500 por tipo", HUD, "Integrado",
                "35.000 gratis con memes y animaciones de muerte/kill; equipar y generar el pack.", false),
        new Module("fps", "FPS del juego", NO, "No posible",
                "La Script API no expone los FPS y no inyectamos código.", false),
        new Module("keystrokes", "Keystrokes", NO, "No posible",
                "En móvil no hay WASD y el juego no expone las teclas/toques al pack.", false),
        new Module("togglesprint", "Toggle Sprint/Sneak", NO, "No posible",
                "El movimiento lo controla el cliente cerrado; un pack no puede fijarlo. Bedrock ya trae sprint con doble toque.", false),
        new Module("freelook", "Freelook / Zoom", NO, "No posible",
                "La cámara es interna del juego; la Script API no la mueve.", false),
        new Module("autogg", "Auto GG / Auto Text", NO, "No posible",
                "Un pack no puede escribir en el chat como si fueras tú.", false),
        new Module("servermods", "Módulos en servidores ajenos", NO, "No posible",
                "En un servidor solo funcionan los packs que instala el servidor. Ningún cliente legal mete HUD en servidores ajenos.", false),
    };

    private Modules() {}
}
