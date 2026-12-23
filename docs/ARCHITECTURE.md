# MoonClient — Arquitectura (Fase 1, 2026-12-23)

Your Minecraft. Your Universe. Cliente + launcher premium de Minecraft Java para Windows 10/11, código e identidad propios. Nada de saltarse autenticación/licencias, nada simulado: lo que no funciona se marca en `docs/FEATURE-MATRIX.md`.

## Stack elegido y por qué
- **Electron 33 + Node (main) + JS vanilla (renderer)**: instalador NSIS de Windows compilable y verificable desde la nube de Muse (ya probado en Muse Windows / UMBRA). Tauri/Rust sería más ligero pero su build de Windows no se puede compilar ni verificar aquí; queda como migración futura documentada, no como promesa.
- **Mod en juego: Fabric 1.21.4 / Java 21** (`mods/moonclient-fabric/`), módulos propios tipo Lunar. La configuración vive en `<instancia>/config/moonclient.json` y la edita tanto el launcher como la pantalla en juego (RShift).
- Sin frameworks de UI: arranque rápido y menos RAM en PCs modestos. Modo Low-End reduce animaciones/efectos.

## Carpetas
- `src/main/main.cjs` — ventana, IPC, ciclo de vida. Sin lógica de negocio.
- `src/main/services/` — un módulo por responsabilidad:
  - `store.cjs` ajustes/perfiles/instancias (JSON atómico en userData)
  - `auth.cjs` Microsoft (device code) → Xbox Live → XSTS → Minecraft Services; refresh; propiedad del juego; tokens cifrados con `safeStorage`
  - `versions.cjs` manifiesto oficial Mojang, JSON de versión, loaders Fabric/Quilt (meta API) y Forge/NeoForge (installer oficial)
  - `download.cjs` descargas con progreso real, SHA1/SHA512, reintentos, concurrencia limitada
  - `java.cjs` detección de Java instalado + descarga del runtime oficial de Mojang por versión
  - `launch.cjs` classpath, natives, argumentos JVM/juego, proceso, logs, reparación (re-verificar hashes)
  - `library/modrinth.cjs`, `library/curseforge.cjs`, `library/mods.cjs`, `library/modpacks.cjs` — Moon Library unificada, dependencias, .mrpack y modpacks CurseForge (manifest.json)
  - `news.cjs` novedades oficiales de Minecraft (launchercontent) con caché
  - `updater.cjs` electron-updater contra GitHub Releases de SoyHckrcitoo/moonclient (inactivo hasta que exista el repo; lo dice en la UI, no finge)
- `src/renderer/` — UI premium oscura, glass sobrio (sin degradados chillones ni aspecto plantilla IA), acentos azul lunar/morado, animaciones suaves estilo Apple, cabecera y barra inferior fijas con PLAY siempre visible, zona central con scroll.
- `tests/` — tests Node de lógica pura + humo de APIs públicas (Modrinth, manifiesto Mojang, meta Fabric).
- `build/` — icono/logo. `package.json` — electron-builder NSIS + portable.

## Datos (Windows: %APPDATA%/MoonClient)
`settings.json`, `accounts.json` (cifrado), `instances/<id>/` (mods, config, saves… aislados por perfil), `shared/` (libraries, assets, versions, runtimes Java compartidos), `logs/`.

## Bloqueos externos reales (no son bugs)
1. **Login Microsoft**: exige un Client ID de Azure propio aprobado por Mojang (https://aka.ms/mce-reviewappid). Sin eso, Minecraft Services devuelve 403 "Invalid app registration". Nunca usar el Client ID de otro launcher. El campo está en Ajustes → Cuenta; el flujo completo está implementado y probado hasta donde permite no tener ID.
2. **CurseForge**: exige API key propia (console.curseforge.com) pegada en Ajustes → Moon Library. Modrinth funciona sin clave.
3. Instalador sin firmar (sin certificado de pago): SmartScreen puede avisar. Se dice claro.

## Seguridad
Hashes verificados en cada descarga; nunca ejecutar archivos desconocidos (solo Java del runtime oficial y el installer oficial de Forge/NeoForge descargado de su Maven); claves/tokens nunca en el repo ni en logs; User-Agent propio en Modrinth/CurseForge; respetar autores: si CurseForge marca un archivo como no descargable por terceros, se abre su web en vez de forzarlo.
