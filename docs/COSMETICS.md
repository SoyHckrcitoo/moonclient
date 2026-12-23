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

## Buscador de skins NameMC (Perfil)

- Buscar por **usuario** (perfil público de NameMC y sus skins) o por
  **término** (etiquetas públicas de NameMC), con vista previa renderizada
  y enlace/atribución a NameMC. Caché y ritmo de peticiones razonable;
  si NameMC bloquea, error honesto con enlace a su web.
- Si NameMC no devuelve skins de un usuario, fallback a la API pública de
  perfiles de Mojang para su skin actual, diciéndolo en la UI.
- **«Ponérmela directo»**: descarga la textura, la valida (PNG 64×64 o
  64×32) y la sube con la API oficial de Minecraft Services
  (`POST /minecraft/profile/skins`) usando el token de la cuenta Microsoft
  activa. Sin cuenta activa o sin Client ID aprobado por Mojang, error
  claro y opción de guardar el PNG.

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
