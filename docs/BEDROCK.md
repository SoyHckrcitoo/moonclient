# MoonClient Bedrock móvil v0.1.0

Versión pequeña para teléfono, solo Minecraft Bedrock, que mejorará poco a poco.
Todo gratis: sin pagos, suscripciones, monedas ni anuncios.

## Legalidad (cómo está hecho y por qué)

- **Exige el Minecraft Bedrock oficial** (`com.mojang.minecraftpe`) instalado
  desde Google Play. Si no está, MoonClient solo muestra el botón a su ficha
  oficial y no se puede jugar desde MoonClient.
- **No incluye el juego**, no redistribuye Minecraft, no modifica su APK,
  **no inyecta código** y no se salta ninguna licencia ni compra.
- Lo que sí hace, por vías oficiales de Android/Bedrock:
  - abrir el juego oficial tal cual;
  - enlace `minecraft://addExternalServer=NOMBRE|DIRECCION:PUERTO` para añadir
    servidores (si una versión no lo acepta, se copia la dirección);
  - overlay flotante con permiso `SYSTEM_ALERT_WINDOW` concedido por el usuario;
  - compartir packs `.mcpack/.mcaddon/.mcworld` y skins PNG para que el propio
    juego los importe.
- No afiliado a Mojang ni Microsoft.

## Qué funciona en v0.1.0

| Sección | Real |
|---|---|
| Inicio | Estado real de Minecraft instalado + versión, botón JUGAR (abre el juego oficial) o Ir a Google Play |
| Servidores | MoontopiaSMP Bedrock `MoontopiaSMP.aternos.me:19132` + CRUD de servidores propios, copiar y añadir a Minecraft |
| Módulos | Overlay flotante real arrastrable con reloj, cronómetro, CPS táctil, texto HUD, batería, Hz de pantalla y crosshair; toggles persistentes |
| Packs | Pack propio MoonClient incluido + importar `.mcpack/.mcaddon/.mcworld` compartiéndolos a Minecraft |
| Cosméticos | Catálogo Moon Cosmetics (60, mismos nombres/rareza) + generador procedural de skins 64×64 desde descripción, con moderación, vista previa y compartir PNG |
| Ajustes | Posición/permiso del overlay, info legal y enlaces |

Equipar la skin: en Minecraft, Perfil → Editar personaje → skins clásicas →
importar el PNG guardado/compartido desde MoonClient. Es manual porque Bedrock
no permite a otra app equiparla por ti.

## Matriz «mismos mods» Java → Bedrock

Bedrock es cerrado. Sin inyección ni modificar el juego, esto es lo honesto
(también en `bedrock/modules.json` y en la pantalla Módulos de la app):

| Módulo Java | Estado en Bedrock | Equivalente legal |
|---|---|---|
| Clock / Stopwatch / Text HUD | ✅ Implementado | Overlay externo |
| CPS Counter | ✅ Implementado | CPS táctil en el overlay (no clics del juego) |
| Crosshair | ✅ Implementado | Mira dibujada en overlay centrado |
| Memory/Batería | ✅ Implementado | Batería real + Hz de pantalla (nunca «FPS del juego») |
| Packs de texturas | ✅ Implementado | `.mcpack` propio e importación |
| Skins/cosméticos | ✅ Implementado | Generador de skins + catálogo; equipar en el vestidor |
| FPS del juego | ❌ No posible | Bedrock no expone sus FPS; no se inyecta |
| Coordinates | ❌ No posible | Activa «Mostrar coordenadas» en ajustes del mundo |
| Armor HUD / Potion Effects | ❌ No posible | Exigiría leer inventario/efectos internos |
| Keystrokes | ❌ No posible | En móvil no hay WASD; equivalente: CPS táctil |
| Toggle Sprint/Sneak | ❌ No posible | Movimiento interno; Bedrock ya trae sprint con doble toque |
| Freelook / Zoom | ❌ No posible | Cámara interna del juego cerrado |
| Fullbright / Time / Weather | ❌ No posible | Internos; un pack puede aclarar texturas concretas |
| Auto GG / Auto Text | ❌ No posible | Automatizar el chat sería automatizar el juego |
| Waypoints | 🕐 Pendiente | Lista de coordenadas guardadas por ti (v0.2), sin dibujar en el mundo |
| Auras/emotes en partida | ❌ No posible | Solo como skin/pack; dentro del juego cerrado no |

## Instalar el APK

1. Descarga `MoonClient-Bedrock-0.1.0.apk` (49 KB).
2. Ábrelo en el teléfono y permite «instalar apps desconocidas» para tu
   navegador/archivos cuando Android lo pida. Es un APK debug firmado con
   clave de desarrollo, no está en Google Play: Play Protect puede avisar.
3. Requisitos: Android 8.0+ (API 26) y Minecraft Bedrock oficial de Google Play.
4. Al encender el overlay, Android pedirá el permiso de mostrar encima de
   otras apps. Solo se pide en ese momento.

SHA-256 del APK entregado:
`cfc96d2151fc7c030eb515c59b76e5ea0f30d4f50161d0e9133b2f54b1c6c743`

Verificado con `aapt dump badging` (paquete
`com.soyhckrcitoo.moonclient.bedrock`, versionName 0.1.0, minSdk 26,
targetSdk 34) y `apksigner verify`. Tests unitarios de lógica: 3/3 en verde.
Sin probar en un teléfono real todavía: overlay, enlace de servidor e
importación de packs dependen de la versión de Minecraft/Android del usuario.

## Compilar

Proyecto Gradle estándar en `android/` (AGP 8.5.2, compileSdk 34, Java 17,
sin dependencias de UI):

```bash
cd android
./gradlew assembleDebug   # genera el wrapper la primera vez con: gradle wrapper
```

En la VM de Muse el daemon de Gradle no arranca (no conecta con su proceso
local) y la descarga del plugin se atasca en el proxy, así que el APK
entregado se compiló con las herramientas oficiales del SDK
(`android/build-manual.sh`: aapt2 + javac + d8 + zipalign + apksigner),
mismo código y recursos. El pack se regenera con
`python3 bedrock/build-pack.py`.

## Roadmap (poco a poco)

- **v0.2**: waypoints como lista de coordenadas guardadas, más texturas en el
  pack (UI oscura), presets de overlay, skins guardadas con historial.
- **v0.3**: behavior pack propio con funciones que Bedrock sí permite
  (comandos/recetas del mundo propio), colecciones de servidores, temas.
- **v0.4**: sincronizar cosméticos/presets con MoonClient Java cuando exista
  backend; galería de skins compartidas con moderación en servidor.
- Nunca: inyección, modificar el juego, FPS/coordenadas fingidos ni ventajas
  dentro de servidores ajenos.
