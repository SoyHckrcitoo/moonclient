# Moon Cosmetics

Sistema de cosméticos de MoonClient. **Todo gratis**: sin pagos, suscripciones,
membresías, monedas virtuales, lootboxes ni publicidad obligatoria. Los
cosméticos especiales se desbloquean por eventos, logros o contribuciones,
nunca pagando.

> Nota histórica: la antigua creación de cosméticos por prompt con IA se
> retiró el 2026-12-23 por decisión del usuario. Ya no hay pestaña de
> estudio, ni ajustes de proveedor/clave de IA en el cliente Java.

## Catálogo: 35.000 cosméticos (2.500 por tipo)

14 tipos × 2.500 = **35.000**: auras, capas, alas, sombreros, máscaras,
mochilas, accesorios flotantes, mascotas, efectos, emotes, badges,
**animaciones de muerte**, **efectos de kill** y **memes** (frases
originales de MoonClient, sin imágenes ni personajes con copyright).

- Es un **catálogo virtual determinista**: cada item se genera desde
  (categoría, índice) combinando forma, paleta, patrón, material, rareza
  (Common → Exclusive) y nombre. No se guardan 35.000 archivos.
- Los 60 curados originales ocupan los primeros puestos de su tipo y
  conservan sus ids e iconos.
- Búsqueda por texto, filtro por tipo/rareza y **paginación** en la UI
  (48 por página) para no colgarla.
- Al **equipar** un item se pinta su textura PNG bajo demanda con el
  encoder propio y se escribe `config/moonclient-cosmetics.json` en la
  instancia (+ textura en `config/cosmetics/`).
- **Preview de cada cosmético**: miniatura estática por tarjeta y visor
  animado (hover/clic) con personaje voxel y el cosmético dibujado según
  su tipo y parámetros: aura orbitando, capa ondeando, alas batiendo,
  sombrero/máscara/mochila, mascota flotando, accesorio en órbita,
  efecto, emote con movimiento, badge, muerte con explosión y mensaje,
  kill con marcador y mensaje, meme con bocadillo y frase. Solo se anima
  el visor visible, se pausa oculto y respeta `prefers-reduced-motion`.
  Sin IA ni imágenes externas.
- Animaciones de muerte y efectos de kill llevan definición completa
  (partículas, sonido, mensaje, duración, cámara/marcador) para el mod en
  juego. Estado honesto: configuración lista, **render en partida
  pendiente** como el resto de cosméticos.
- Favoritos y presets siguen funcionando; lo gratis no necesita listarse
  en el inventario para estar desbloqueado.

## Galería local y editor manual

- Importar/exportar `.mooncosmetic` (JSON + textura base64 validada). Un
  importado nunca puede usar un id oficial ni rareza Exclusive.
- Editor manual de importados: color e intensidad regeneran la textura en
  local (`cosmetics:editOptions`). Sin IA.
- **Moderación no desactivable** de nombres/descripciones importados
  (sexual/desnudez, menores, odio/extremismo, gore extremo, acoso, marcas
  con derechos de terceros) + validación de textura. No es un clasificador
  visual; la galería pública necesitará moderación en servidor.

## Buscador de skins (Perfil): API oficial primero, NameMC secundario

NameMC devuelve 403 Cloudflare a peticiones directas (verificado el
2026-12-23), así que la vía principal es la **oficial de
Mojang/Minecraft Services**: nombre de jugador → UUID
(`api.minecraftservices.com/minecraft/profile/lookup/name/<nombre>`) →
sessionserver → textura oficial en `textures.minecraft.net`. Verificado
en vivo con SoyHckrcitoo: lookup, textura y PNG válido.

- **Vista previa local**: frente y espalda renderizados en canvas desde
  la textura descargada y validada; sin depender de render.namemc.com.
- **NameMC secundario**: enlace externo «Ver en NameMC», historial si
  responde y búsqueda por término solo si responde. Si da 403 no rompe
  nada ni muestra error feo: se usa la vía oficial y se dice en una
  línea. Por término sin respuesta de NameMC se ofrecen skins populares
  precargadas por username, resueltas por la vía oficial, sugiriendo
  buscar por nombre de jugador.
- **«Ponérmela directo»**: descarga la textura, la valida (PNG 64×64 o
  64×32) y la sube con la API oficial de Minecraft Services
  (`POST /minecraft/profile/skins`) usando el token de la cuenta Microsoft
  activa. Sin cuenta activa o sin Client ID aprobado por Mojang, error
  claro y opción de guardar el PNG.

## Actualizaciones dentro de la app

Estilo Discord/Lunar: con «Actualizar automáticamente» activado (por
defecto) comprueba al arrancar y cada 4 horas contra la última release
de GitHub (`SoyHckrcitoo/moonclient`) y, si hay versión nueva, descarga
el instalador Setup **en segundo plano** con indicador discreto en la
cabecera, verificando tamaño y SHA-256 (digest de la API de GitHub o
hash en las notas) antes de darla por buena; si no cuadra, se descarta.
Al terminar avisa «Actualización lista» con «Reiniciar y actualizar»
(instala en silencio NSIS `/S` **encima, sin desinstalar**, conservando
`%APPDATA%/MoonClient`, y relanza la app) y «Más tarde» (se aplica al
cerrar la app). Nunca actualiza a una versión igual o menor. En Ajustes:
interruptor, «Buscar actualizaciones», versión instalada, última
comprobación y estado. Error de red en automático: silencio; en manual
se muestra. Sin telemetría.

## Visibilidad y juego limpio

- Los cosméticos solo los ven otros jugadores con MoonClient sincronizado.
  Nunca se promete que los vea todo un servidor.
- Ningún cosmético da ventaja competitiva: son visuales. Efectos de
  kill/victoria solo donde el servidor lo permita.

## Pendiente de backend (diseño listo, sin desplegar)

Galería pública, amigos/social, sincronización multijugador, badges
especiales imposibles de falsificar y panel admin requieren servidor con
cuentas. No se simulan en local.

## Integración IPC

Canales `cosmetics:*` y `skins:*` registrados desde el proceso principal.
