# MoonClient

**Your Minecraft. Your Universe.**

Cliente y launcher premium de Minecraft Java para Windows, con identidad y código propios de SoyHckrcitoo. Todo gratis: sin pagos, sin cosméticos de pago, sin saltarse la autenticación ni las licencias oficiales.

## Qué funciona de verdad (núcleo, v0.2.1)

- **Launcher Electron real** (main/preload aislados, renderer sin Node) con instalador NSIS (carpeta a elegir, accesos directos, desinstalador que conserva tus datos) y versión portable.
- **Versiones oficiales**: manifiesto de Mojang (piston-meta), descarga del cliente, librerías con `rules` por SO/arquitectura, natives, assets y config de logging, todo con **SHA1 verificado**, progreso real por eventos, concurrencia limitada y reintentos. Reparar = re-verificar hashes y re-descargar lo dañado.
- **Loaders**: Fabric y Quilt vía su meta API oficial (profile JSON); Forge y NeoForge descargando su **installer oficial** de su Maven y ejecutándolo con Java (`--installClient`). Si falla, error real con el log del installer.
- **Java**: detecta los instalados (PATH, `JAVA_HOME`, rutas típicas de Windows, runtimes de Mojang) ejecutando `-version`; si falta el Java exacto de la versión, descarga el **runtime oficial de Mojang** (launchermeta) verificando hashes.
- **Lanzamiento real**: classpath y argumentos JVM/juego con los placeholders oficiales, RAM y argumentos JVM configurables, resolución/pantalla completa, modos de rendimiento, logs a archivo y en pantalla, parar el juego. **Sin cuenta Microsoft activa no lanza: no hay modo offline.**
- **Perfiles/instancias aislados**: Vanilla, PvP, Survival, Hypixel, SkyBlock, Modded, Performance y Personalizado, cada uno con su carpeta (mods, config, saves), CRUD, duplicar y copias de seguridad zip con restauración.
- **Módulos MoonClient**: configuración en `<instancia>/config/moonclient.json` (45+ módulos con posición/escala/color), editable desde el launcher y desde el juego.
- **Noticias oficiales** de Minecraft con caché, y **actualizaciones automáticas estilo Discord/Lunar**: comprueba al abrir y cada 4 h, descarga la nueva versión en segundo plano verificando tamaño y SHA-256, avisa «Actualización lista» y se instala en silencio encima al reiniciar o al cerrar, sin descargar instaladores a mano ni perder datos. El instalador se lanza vía PowerShell `Start-Process` (ShellExecute, con `Unblock-File` previo) y fallback `shell.openPath`; si el arranque falla (p. ej. EACCES por SmartScreen/antivirus), la app sigue abierta con error visible, botón de reintento y «Abrir carpeta de la actualización» — nunca un crash sin capturar (arreglo 0.2.1 tras el EACCES real al actualizar 0.1.0 → 0.2.0).
- Moon Library (Modrinth + CurseForge) y Moon Cosmetics + buscador de skins NameMC se cargan como módulos dinámicos; si no están en la build, la UI lo dice en vez de fingir.

## Bloqueos externos reales (no son bugs)

1. **Login Microsoft**: el flujo completo está implementado (device code → Xbox Live → XSTS → Minecraft Services → propiedad del juego y perfil), pero exige un **Client ID de Azure propio aprobado por Mojang**:
   1. portal.azure.com → Microsoft Entra ID → Registros de aplicaciones → nueva, cuentas personales, flujos de cliente público activados.
   2. Pega el Application (client) ID en Ajustes → Cuenta (o variable `MOONCLIENT_MS_CLIENT_ID`).
   3. Pide la aprobación en https://aka.ms/mce-reviewappid y espera el correo de Mojang. Hasta entonces Minecraft devuelve 403 «Invalid app registration» y MoonClient te lo explica así.
   Nunca se usa el Client ID de otro launcher.
2. **CurseForge**: exige tu API key gratuita de console.curseforge.com, pegada en Ajustes (se guarda cifrada y nunca se manda a la interfaz). Modrinth funciona sin clave.
3. **SmartScreen**: el instalador no está firmado con certificado de pago, así que Windows puede avisar la primera vez («Más información» → «Ejecutar de todas formas»).

Los tokens de Microsoft y las claves se guardan cifrados con `safeStorage` del sistema cuando está disponible (Windows sí); nunca van a la interfaz ni a los logs.

## Compilar

```bash
npm install
npm test          # lógica pura + humo real contra Mojang/Fabric/noticias
npm start         # desarrollo (necesita la UI en src/renderer)
npm run build:win # instalador NSIS + portable en dist/ (NSIS requiere Windows o Wine; en GitHub Actions se compila solo)
```

Requiere `build/icon.ico` (icono de la app) para empaquetar en Windows.

## Arquitectura

Ver `docs/ARCHITECTURE.md` y el contrato IPC en `docs/IPC-CONTRACT.md`. El estado honesto de cada función (implementada / en desarrollo / pendiente) está en `docs/FEATURE-MATRIX.md`.
