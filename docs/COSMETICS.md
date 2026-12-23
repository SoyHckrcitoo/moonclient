# Moon Cosmetics + Moon AI Studio

Sistema de cosméticos de MoonClient. **Todo gratis**: sin pagos, suscripciones,
membresías, monedas virtuales, lootboxes ni publicidad obligatoria. Los
cosméticos especiales se desbloquean por eventos, logros o contribuciones,
nunca pagando.

## Qué funciona hoy (launcher)

- **Catálogo propio de 60 cosméticos** (`cosmetics/catalog.json` +
  `cosmetics/textures/<id>.png`, regenerables con
  `node cosmetics/generate-assets.cjs`): 10 auras, 6 capas (2 animadas),
  4 alas, 4 sombreros, 3 máscaras, 3 mochilas, 3 accesorios flotantes,
  3 mascotas, 6 efectos (caminar/saltar/aterrizar/victoria/aparición),
  8 emotes con keyframes y 10 badges (Founder, Developer, Beta Tester,
  Early Supporter, Legend, Champion, Moon Explorer, Community Member,
  Event Winner, Special Contributor). Rarezas Common → Exclusive, cada una
  con su color. Cada item lleva definición utilizable: partículas vanilla,
  textura procedural con semilla, modelo de cuboides, keyframes de emote o
  badge. Iconos SVG generados por código, sin assets de terceros.
- **Inventario persistente** en `<dataDir>/cosmetics-inventory.json`
  (escritura atómica): desbloqueados, equipados por hueco, favoritos,
  conjuntos/presets, historial y badges asignados. Equipar escribe también
  `<instancia>/config/moonclient-cosmetics.json` (+ textura en
  `config/cosmetics/`) para que el cliente en juego lo lea.
- **Moon AI Studio** (`cosmetics:aiGenerate` / `cosmetics:aiEdit`):
  - Motor `local-procedural` (por defecto, gratis y sin red): generador
    determinista por semilla del prompt que interpreta tipo, tema y colores
    en español e inglés y produce una **textura PNG real** (capa/alas
    64×32, modelos/badge/emote 64×64, aura/partículas 32×32) con encoder
    PNG propio, más la definición JSON del tipo (modelo, partículas,
    animación, keyframes). Es generación procedural, **no un modelo de
    IA**, y la UI debe etiquetarlo así.
  - Motor `external-ai` (opcional): si el usuario pone su clave en Ajustes
    (`settings.aiApiKey`, opcionalmente `aiBaseUrl`/`aiModel`, proveedor
    compatible con OpenAI Images), se llama de verdad, se decodifica el PNG
    devuelto, se redimensiona a la textura del tipo y se valida. Si falla,
    error claro sin fingir resultado. Sin clave no hay IA externa: generar
    imágenes con IA cuesta cómputo y no se promete ilimitado y gratis sin
    infraestructura propia que lo pague.
  - Editor: color, intensidad, escala, rotación, posición, velocidad,
    transparencia, material e iluminación regeneran textura/definición y
    suben la versión del cosmético.
- **Moderación no desactivable** (no existe ajuste que la apague): filtro de
  prompt ES/EN previo (sexual/desnudez/fetiches, menores, odio/extremismo,
  violencia gráfica extrema, acoso dirigido, marcas y personajes con
  derechos de terceros) con mensaje explicativo, y validación posterior de
  textura (formato PNG, dimensiones exactas, tamaño, contenido no vacío).
  Lo mismo se aplica al importar. Límite honesto: no es un clasificador
  visual con IA; una imagen externa inapropiada con prompt inocente no se
  detecta localmente. La galería pública necesitará moderación en servidor
  antes de publicar.
- **Compartir**: exportar/importar `.mooncosmetic` (JSON + textura base64
  validada). Un importado nunca puede usar un id oficial ni rareza
  Exclusive: los badges del equipo no se falsifican desde un archivo.
- **Galería local**: creaciones propias e importados, con búsqueda,
  categoría y favoritos.

## Visibilidad y juego limpio

- Los cosméticos solo los ven otros jugadores con MoonClient sincronizado.
  Nunca se promete que los vea todo un servidor ni se obliga a nadie a
  instalar MoonClient, y no se modifican reglas de servidores externos.
- Ningún cosmético da ventaja competitiva: son visuales. Efectos de
  victoria/eliminación solo donde el servidor lo permita.
- El render en juego (auras, emotes, modelos sobre el jugador) lo hace el
  mod/cliente en juego leyendo `config/moonclient-cosmetics.json`; esa
  parte no está en este módulo del launcher.

## Pendiente de backend (diseño listo, sin desplegar)

Galería pública, perfiles públicos, amigos/estado online, sincronización
multijugador, asignación de badges especiales y panel administrativo
requieren un servidor con cuentas. No se simulan en local. Diseño mínimo
para desplegar con una cuenta del usuario (p. ej. Cloudflare Workers + D1/R2
o Supabase, niveles gratuitos):

- Auth: el launcher ya autentica con Microsoft/Minecraft; el backend emite
  un JWT propio tras verificar el perfil de Minecraft (uuid + nombre).
- Tablas: `users(uuid, name, created_at)`, `cosmetics(id, owner_uuid,
  name, type, definition_json, texture_key, status[pending|approved|rejected],
  created_at)`, `favorites(uuid, cosmetic_id)`, `ratings(uuid, cosmetic_id,
  stars)`, `reports(id, cosmetic_id, reporter_uuid, reason, status)`,
  `badges(uuid, badge_id, granted_by, granted_at)`,
  `equipped(uuid, slot, cosmetic_id)`, `friends(uuid, friend_uuid, status)`,
  `admins(uuid, role)`.
- Publicar exige pasar moderación (texto + revisión) antes de ser visible;
  reportes y panel admin solo con rol de administrador en servidor. Los
  badges especiales solo se escriben desde el servidor.
- Sincronización: el cliente pide `GET /equipped?uuids=…` de los jugadores
  cercanos y descarga texturas aprobadas con caché y hash verificado.
- Coste: niveles gratuitos tienen límites; si la comunidad crece habrá que
  decidir infraestructura sin pasar a cobrar a los usuarios por cosméticos.

## Integración IPC

Canales `cosmetics:*` en `docs/IPC-CONTRACT.md`. El core registra el módulo
con `registerCosmetics({handle, getSettings, getInstance, instanceDir,
dataDir, emit})` igual que Moon Library.
