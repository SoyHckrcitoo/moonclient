# MoonClient Bedrock (Android)

Módulos integrados en Minecraft Bedrock como en Java, por las vías
oficiales del juego: behavior pack con Script API y resource pack con
JSON UI, generados desde la app según tus toggles. Sin ventana externa.
Exige el Minecraft oficial de Google Play; no lo incluye ni lo modifica.
Documentación completa en [`../docs/BEDROCK.md`](../docs/BEDROCK.md).

- Paquete `com.soyhckrcitoo.moonclient.bedrock`, v0.2.0, minSdk 26, targetSdk 34.
- Secciones: Inicio, Módulos, Packs, Cosméticos, Ajustes.
- UI nativa Java sin dependencias, rápida en teléfonos modestos.
- Compilar: `./gradlew assembleDebug` (primera vez: `gradle wrapper`).
  Alternativa sin red de Gradle: `./build-manual.sh` con el Android SDK.
