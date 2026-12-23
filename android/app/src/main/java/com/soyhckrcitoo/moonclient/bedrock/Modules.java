package com.soyhckrcitoo.moonclient.bedrock;

/**
 * Mapeo honesto de módulos MoonClient Java -> Bedrock móvil.
 * Bedrock es cerrado: sin inyección ni modificar el juego, solo son reales
 * el overlay externo, los packs y lo que el propio juego permite.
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

    static final Module[] ALL = {
        // Overlay externo real (permiso de Android, encima del juego)
        new Module("clock", "Reloj", "Overlay", "Implementado",
                "Hora real en el overlay flotante.", true),
        new Module("stopwatch", "Cronómetro", "Overlay", "Implementado",
                "Toca el overlay para arrancar/parar; doble toque reinicia.", true),
        new Module("cps", "Contador CPS táctil", "Overlay", "Implementado",
                "Cuenta tus toques en la zona del overlay, no clics del juego.", true),
        new Module("texthud", "Texto HUD", "Overlay", "Implementado",
                "Tu texto fijo en el overlay (ej. MoontopiaSMP).", true),
        new Module("battery", "Batería", "Overlay", "Implementado",
                "Nivel real de batería del teléfono.", true),
        new Module("refreshrate", "Tasa de refresco", "Overlay", "Implementado",
                "Hz de tu pantalla. No son los FPS del juego y no se finge que lo sean.", true),
        new Module("crosshair", "Crosshair overlay", "Overlay", "Implementado",
                "Mira dibujada encima, en el centro. Apaga la del juego en sus ajustes si se duplica.", true),
        // Packs propios
        new Module("moonpack", "Pack MoonClient", "Packs", "Implementado",
                "Resource pack propio .mcpack con texturas y textos MoonClient.", false),
        new Module("skins", "Skins y cosméticos", "Packs", "Implementado",
                "Generador de skins PNG; se equipa en el vestidor del juego.", false),
        // Imposibles sin tocar el interior del juego: se dice claro
        new Module("fps", "FPS del juego", "Java", "No posible en Bedrock",
                "Bedrock no expone sus FPS a apps externas y no inyectamos código.", false),
        new Module("coords", "Coordenadas", "Java", "No posible en Bedrock",
                "La posición del mundo vive dentro del juego cerrado. Activa «Mostrar coordenadas» en los ajustes del mundo.", false),
        new Module("armorhud", "Armor HUD", "Java", "No posible en Bedrock",
                "Leer tu inventario/armadura exigiría modificar el juego.", false),
        new Module("potions", "Potion Effects HUD", "Java", "No posible en Bedrock",
                "Igual que Armor HUD: datos internos no accesibles legalmente.", false),
        new Module("keystrokes", "Keystrokes", "Java", "No posible en Bedrock",
                "En móvil no hay WASD; el equivalente táctil es el contador CPS del overlay.", false),
        new Module("togglesprint", "Toggle Sprint/Sneak", "Java", "No posible en Bedrock",
                "Cambiar el movimiento interno sería modificar el juego. Bedrock ya trae sprint con doble toque.", false),
        new Module("freelook", "Freelook / Zoom", "Java", "No posible en Bedrock",
                "La cámara es interna del juego cerrado.", false),
        new Module("waypoints", "Waypoints", "Java", "Pendiente",
                "Solo como lista de coordenadas guardadas por ti (v0.2), sin dibujar en el mundo.", false),
        new Module("fullbright", "Fullbright / Time / Weather", "Java", "No posible en Bedrock",
                "Gamma y hora del mundo son internos. Un pack puede aclarar texturas concretas.", false),
        new Module("autogg", "Auto GG / Auto Text", "Java", "No posible en Bedrock",
                "Escribir en el chat por ti exigiría automatizar el juego; no se hace.", false),
    };

    private Modules() {}
}
