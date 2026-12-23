# MoonClient Bedrock móvil v0.4.0

Módulos **integrados en el juego, como en Java**, por las vías oficiales de
Bedrock. Nada de ventana externa flotando encima: el HUD vive dentro de
Minecraft. Todo gratis: sin pagos, suscripciones, monedas ni anuncios.

## Cómo funciona (arquitectura integrada)

La app genera un **`.mcaddon`** con tus módulos elegidos y se lo pasa a
Minecraft oficial para importarlo:

- **Behavior pack con Script API oficial** (`@minecraft/server` 1.14.0,
  `scripts/main.js`): HUD en la actionbar del juego actualizado 2 veces
  por segundo, comandos `!moon` en el chat, contadores y waypoints
  guardados con dynamic properties del propio mundo.
- **Resource pack con JSON UI** (`ui/hud_screen.json`, override de
  `root_panel` con `modifications`): etiqueta MoonClient en la esquina
  del HUD, y textura de crosshair propia
  (`textures/ui/crosshair.png`).

Activación: en Minecraft, crea o edita un mundo → **packs de
comportamiento** y **packs de recursos** → activa MoonClient en ambos.
Entra al mundo y el HUD ya está dentro; `!moon` en el chat lista comandos
y `!moon toggle <módulo>` enciende/apaga módulos sin salir del juego.

### Dónde funciona y dónde no

| Sitio | ¿Módulos? |
|---|---|
| Tus mundos (un jugador / Realms donde puedas poner packs) | ✅ Sí, con el pack activado |
| Servidores | Solo si **el servidor** instala el pack. Ningún cliente legal puede meter módulos en un servidor ajeno sin modificar el juego |
| Sin activar el pack | No: es un pack normal, no inyecta nada |

## Legalidad

- **Exige el Minecraft Bedrock oficial** (`com.mojang.minecraftpe`)
  instalado desde Google Play. Si no está, la app solo muestra el botón
  a su ficha oficial y no se puede jugar desde MoonClient.
- **No incluye el juego**, no redistribuye Minecraft, no modifica su
  APK, **no inyecta código** y no se salta ninguna licencia ni compra.
- Sin ventana sobre otras apps ni servicio en primer plano. Permisos:
  **INTERNET** (buscar skins por la vía oficial y comprobar
  actualizaciones) y **REQUEST_INSTALL_PACKAGES** (instalar la
  actualización encima sin desinstalar; Android pide además tu
  permiso en Ajustes la primera vez, explicado en la app). Detecta
  si Minecraft está instalado y comparte archivos con él cuando tú
  lo pides.
- No afiliado a Mojang ni Microsoft.

## La app

Secciones: **Inicio, Módulos, Packs, Cosméticos, Ajustes**. Interfaz
oscura casi negra azulada, tarjetas glass, acento azul lunar/violeta,
cabecera con el icono de la app, navegación inferior fija y botón
principal siempre visible.

| Sección | Real |
|---|---|
| Inicio | Estado real de Minecraft instalado + versión, botón JUGAR fijo (abre el juego oficial) o Ir a Google Play, y cómo activar el pack |
| Módulos | Toggles de cada módulo integrado, texto de la etiqueta HUD, matriz honesta de imposibles y botón «Generar e instalar pack» |
| Packs | Generar tu `.mcaddon` con tus ajustes e importar `.mcpack/.mcaddon/.mcworld` tuyos |
| Cosméticos | Buscador de skins con «Ponérmela directo» y catálogo de 35.000 cosméticos gratis (2.500 por tipo) con memes, animaciones de muerte/kill y **vista previa animada** al tocar cada cosmético |
| Ajustes | Actualizaciones dentro de la app, restablecer módulos e información legal |

## Buscador de skins (vía oficial, NameMC como enlace)

NameMC devuelve **403 Cloudflare** a peticiones directas (verificado
el 2026-12-23), así que la búsqueda ya no depende de él: vía
principal **oficial de Mojang** — `api.minecraftservices.com`
lookup por nombre → `sessionserver.mojang.com` perfil → textura
oficial de `textures.minecraft.net` — con vista previa dibujada en
la app recortando el frente del personaje de la propia textura.
Término sin usuario: skins populares precargadas por username
resueltas por la misma vía. NameMC queda como botón «Ver en NameMC»
y fuente secundaria solo si algún día responde; si da 403, la app
sigue funcionando por la vía oficial y lo dice en una línea.
«Ponérmela directo» descarga el PNG validado (firma PNG y
64×64/64×32) y se lo pasa a Minecraft oficial para equiparla como
skin clásica en el vestidor (Perfil → Editar personaje → skins
clásicas): Bedrock no permite a otra app equiparla sin pasar por el
juego, y la app lo dice tal cual. NameMC no está afiliado a Mojang
ni Microsoft.

## Vista previa de cosméticos

Tocar cualquier cosmético abre su **vista previa animada** en la
app: personaje de bloques dibujado con Canvas propio y el cosmético
animado según tipo y color (aura orbitando, capa ondeando, alas
batiendo, sombrero, máscara, mochila, accesorio y mascota
flotantes, efecto en anillos, emote bailando, badge, muerte
cayéndose con explosión y frase, kill con espadazo y dummy, meme
con bocadillo), con botón **Equipar** desde el propio preview. La
lista lleva miniatura con la forma y color de cada cosmético. Todo
se pinta al momento, sin assets: el APK no se infla. Es orientativa:
en el juego se ve con partículas/sonidos/mensajes de la Script API.

## Actualizaciones dentro de la app

Al abrir (y con botón en Ajustes) la app comprueba la última
release de GitHub (`api.github.com/repos/SoyHckrcitoo/moonclient/
releases/latest`), busca el `MoonClient-Bedrock-*.apk` más nuevo
que el instalado y muestra aviso dentro de la app con «Actualizar
ahora» y «Más tarde». Actualizar descarga el APK y lanza el
instalador de Android para instalar **encima, sin desinstalar ni
perder datos**. Sin forzar: error de red silencioso al abrir, solo
avisa en búsqueda manual.

**Firma:** todas las versiones desde v0.3 se firman con la misma
clave debug persistente (certificado SHA-256
`a861260217b0dc858dbeb1320daa0319a046329001ce26fce0cbd677315f364c`).
La clave vive fuera de `build/` y **fuera del repo público** (nunca
en el ZIP de código): `~/workspace/tools/moonclient-signing/` con
respaldo en `hidden_files/moonclient-debug.keystore` del goal.
`android/build-manual.sh` apunta ahí. Si la clave cambiara, Android
obligaría a desinstalar: no debe cambiar nunca. (v0.1/v0.2 firmaban
con otra clave que se perdió al regenerarse en `build/`: de v0.2 a
v0.3 tocó reinstalar; desde v0.3 en adelante, nunca más.)

## Cosméticos: 2.500 por tipo

35.000 cosméticos gratis: auras, capas, alas, sombreros, máscaras,
mochilas, accesorios flotantes, mascotas, efectos, emotes, badges,
animaciones de muerte, efectos de kill y memes — 2.500 de cada tipo,
generados de forma determinista combinando 50 estilos × 50 temas
(nombres originales en español con humor meme, sin personajes ni
imágenes con copyright), sin inflar el APK. Búsqueda, filtro por tipo
y paginación en la app; se equipa uno por tipo y entra en el
`.mcaddon` generado.

Dentro del juego (mundos con el pack activado): auras/mascotas/
accesorios orbitan con partículas, capas/alas/mochilas son estelas de
partículas al moverte, sombrero/máscara partículas en la cabeza/cara,
`!moon emote|meme|efecto` lanza mensaje + partículas + sonido, la
animación de muerte explota en partículas con sonido y mensaje al
morir, el efecto de kill hace lo mismo sobre la víctima al matar, y
el badge firma tus mensajes de MoonClient. Honesto: en Bedrock son
partículas/sonidos/mensajes de la Script API, no modelos 3D pegados
al personaje, y en servidores ajenos solo se ven si el servidor
instala el pack.

## Módulos integrados reales

Todos funcionan dentro del juego con el pack activado en el mundo:

| Módulo | Vía | Qué hace de verdad |
|---|---|---|
| Coordenadas XYZ | Script API | Posición real en la actionbar |
| Dirección / brújula | Script API | Rumbo cardinal desde tu rotación |
| Velocidad | Script API | m/s reales desde tu velocidad |
| Reloj del mundo | Script API | Día y hora del mundo |
| Vida y nivel | Script API | Corazones y nivel de experiencia |
| Armor HUD | Script API | Armadura equipada (`minecraft:equippable`) |
| Potion Effects HUD | Script API | Efectos con nivel y segundos |
| Ítem en mano | Script API | Ítem seleccionado y cantidad |
| Kills / muertes | Script API | Contadores persistentes + avisos |
| Waypoints | Script API | `!moon wp set/list/del`; HUD con distancia y rumbo al más cercano |
| Golpes por segundo | Script API | Impactos reales (`entityHitEntity`). No son clics: Bedrock no expone clics |
| Fullbright | Script API | Visión nocturna renovada por script |
| Etiqueta MoonClient | JSON UI | Tu texto fijo en la esquina del HUD |
| Crosshair personalizado | Resource pack | Mira propia estilo PvP |
| Buscador de skins | App + Mojang oficial | Buscar por usuario, vista previa dibujada en la app y «Ponérmela directo» al vestidor; NameMC como enlace (403 directo) |
| Cosméticos 2.500/tipo | Script API | Partículas, sonidos y mensajes; muerte/kill/memes incluidos |

## Imposibles sin modificar el juego (no se fingen)

| Módulo Java | Por qué no |
|---|---|
| FPS del juego | La Script API no expone los FPS |
| Keystrokes | Sin WASD en móvil y el juego no expone teclas/toques al pack |
| Toggle Sprint/Sneak | El movimiento lo controla el cliente cerrado |
| Freelook / Zoom | La cámara es interna; la Script API no la mueve |
| Auto GG / Auto Text | Un pack no escribe en el chat como si fueras tú |
| Módulos en servidores ajenos | Solo funcionan los packs que instala el servidor |

## Archivos

- `android/` — app (genera el addon en `AddonGenerator.java` desde la
  plantilla `android/app/src/main/assets/moon/main.js`).
- `bedrock/build-pack.py` — genera `bedrock/MoonClient-Bedrock.mcaddon`
  de serie (todos los módulos activos) y deja las fuentes en
  `bedrock/addon/{resource,behavior}/`.
- `bedrock/modules.json` — matriz de módulos en JSON, misma que la app.
- Manifests `format_version` 2, UUIDs fijos, `min_engine_version`
  1.21.0. El behavior pack depende del resource pack y de
  `@minecraft/server` 1.14.0.
