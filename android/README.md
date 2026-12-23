# MoonClient Bedrock (Android)

App compañera legal de Minecraft Bedrock: exige el juego oficial de Google
Play, no lo incluye ni lo modifica. Documentación completa en
[`../docs/BEDROCK.md`](../docs/BEDROCK.md).

- Paquete `com.soyhckrcitoo.moonclient.bedrock`, v0.1.0, minSdk 26, targetSdk 34.
- UI nativa Java sin dependencias: APK de ~49 KB, rápida en teléfonos modestos.
- Compilar: `./gradlew assembleDebug` (primera vez: `gradle wrapper`).
  Alternativa sin red de Gradle: `./build-manual.sh` con el Android SDK.
