# MoonClient — Matriz de funcionalidades (Fase 1, 2026-12-23)

Estados honestos: **Implementada** = código presente y probado en lo comprobable aquí · **En desarrollo** = parcial o sin prueba en Windows/cuenta real · **Pendiente** = diseñado, sin implementar · **Bloqueada externa** = depende de aprobación/cuenta de terceros.

## Launcher
| Función | Estado | Nota |
|---|---|---|
| Cuenta Microsoft (device code → Xbox → XSTS → Minecraft) | Bloqueada externa | Código completo; falta Client ID Azure propio aprobado por Mojang |
| Comprobar Minecraft comprado | Implementada | Entitlements; sin juego = error, sin bypass |
| Versiones oficiales antiguas/modernas | Implementada | Manifiesto Mojang, hashes SHA1, progreso real |
| Fabric / Quilt | Implementada | Meta API oficial |
| Forge / NeoForge | En desarrollo | Installer oficial; sin ejecutar en Windows real aún |
| Java detección + runtime oficial | Implementada | Sin prueba de descarga en Windows |
| RAM, JVM, resolución, carpeta, perfiles aislados | Implementada | 8 plantillas + CRUD + duplicar + backups |
| Reparar instalación | Implementada | Re-verifica hashes |
| Actualización automática | En desarrollo | electron-updater contra GitHub Releases; se activa con la release |
| Instalador NSIS + portable | En desarrollo | Portable compilado; NSIS se compila en GitHub Actions (Windows) |
| Noticias Minecraft | Implementada | Fuente oficial con caché |

## Moon Library
| Función | Estado | Nota |
|---|---|---|
| Modrinth buscar/instalar/dependencias/actualizar | Implementada | Probado en real (Sodium, Iris) |
| CurseForge buscar/instalar/dependencias | Bloqueada externa | Código completo; falta API key propia del usuario |
| Modpacks .mrpack importar/exportar | Implementada | Hashes y overrides seguros |
| Modpacks CurseForge importar | Bloqueada externa | Necesita la misma API key |
| Shaders/resource packs/datapacks | Implementada | Datapacks quedan en la instancia para copiar al mundo |
| Colecciones/listas | Pendiente | Favoritos sí en Cosméticos; colecciones de mods no |

## Módulos en juego (tipo Lunar)
Configuración completa en el launcher (44 módulos: HUD, armor, pociones, coordenadas, FPS/CPS/ping, keystrokes, crosshair, dirección, scoreboard, boss bar, efectos, memoria, reloj, cronómetro, texto, toggle sprint/sneak, zoom, waypoints, fullbright, time/weather changer, auto text/GG, partículas, hit color, etc.) guardada en `config/moonclient.json` por instancia: **Implementada (configuración)**.
Render y comportamiento dentro de Minecraft: **Pendiente** — requiere el mod cliente en juego; la UI lo marca «Sin verificar» y no se promete que un módulo funcione en partida hasta que exista y se pruebe. Freelook, motion blur, item physics, 1.7 visuals, combo/reach display, scrollable tooltips, menu blur, hitbox, saturation, playtime: **Pendiente** en esa misma fase.

## Moon Cosmetics + Moon AI Studio (todo gratis)
| Función | Estado | Nota |
|---|---|---|
| Catálogo 60 cosméticos, rarezas, favoritos, presets, inventario | Implementada | Auras, capas, alas, sombreros, máscaras, mochilas, mascotas, efectos, emotes, badges |
| Visor 3D en el launcher | Implementada | Vista previa orientativa en canvas |
| AI Studio generación local | Implementada | Procedural determinista, texturas PNG reales; se etiqueta como procedural, no IA |
| AI Studio proveedor IA externo | En desarrollo | Con clave propia del usuario; sin clave no se finge |
| Moderación de prompts e imports | Implementada | No desactivable; validación de textura, sin clasificador visual |
| Exportar/importar .mooncosmetic | Implementada | Anti-falsificación de badges/rareza |
| Render de cosméticos en partida y sincronización entre usuarios | Pendiente | Requiere mod en juego + backend |
| Galería pública, amigos, social, panel admin, badges especiales | Pendiente | Diseño en COSMETICS.md; requiere servidor con cuentas |
| Pagos/suscripciones/monedas | No compatible | Por diseño: MoonClient es gratis siempre |
