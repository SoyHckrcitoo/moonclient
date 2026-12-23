#!/usr/bin/env bash
# Compilación manual con herramientas oficiales del Android SDK
# (aapt2 + javac + d8 + zipalign + apksigner). Útil si Gradle no puede
# descargar el plugin por red/proxy. El proyecto Gradle sigue siendo la
# vía normal: ./gradlew assembleDebug
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-$HOME/workspace/tools/android-sdk}"
JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
OUT="app/build/outputs/apk/debug"
WORK="app/build/manual"
mkdir -p "$OUT" "$WORK/gen" "$WORK/classes" "$WORK/dex"

"$BT/aapt2" compile --dir app/src/main/res -o "$WORK/res.zip"
sed 's#<manifest #<manifest package="com.soyhckrcitoo.moonclient.bedrock" #' app/src/main/AndroidManifest.xml > "$WORK/AndroidManifest.xml"
"$BT/aapt2" link -o "$WORK/unsigned.apk" -I "$ANDROID_JAR" \
  --manifest "$WORK/AndroidManifest.xml" \
  --java "$WORK/gen" \
  -A app/src/main/assets \
  --min-sdk-version 26 --target-sdk-version 34 \
  --version-code 4 --version-name 0.4.0 \
  "$WORK/res.zip"

find app/src/main/java "$WORK/gen" -name '*.java' > "$WORK/sources.txt"
"$JAVA_HOME/bin/javac" -source 17 -target 17 -encoding UTF-8 \
  -cp "$ANDROID_JAR" -d "$WORK/classes" @"$WORK/sources.txt"

"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$WORK/dex" \
  $(find "$WORK/classes" -name '*.class')

cd "$WORK"
zip -q unsigned.apk -j dex/classes.dex
cd - >/dev/null
"$BT/zipalign" -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"

# FIRMA PERSISTENTE: siempre la misma clave que v0.3 (digest
# a8612602...). Si cambia, Android obliga a desinstalar para
# actualizar. La clave vive FUERA de build/ y fuera del repo
# público (nunca en el ZIP de código): respaldo en
# ~/workspace/tools/moonclient-signing/ y en hidden_files del goal.
KEYSTORE="${MOONCLIENT_KEYSTORE:-$HOME/workspace/tools/moonclient-signing/debug.keystore}"
mkdir -p "$(dirname "$KEYSTORE")"
if [ ! -f "$KEYSTORE" ]; then
  echo "AVISO: no existe la clave persistente; se genera una nueva y" >&2
  echo "las actualizaciones encima dejarán de funcionar." >&2
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEYSTORE" \
    -storepass android -keypass android -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=MoonClient,C=ES" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android \
  --key-pass pass:android --out "$OUT/app-debug.apk" "$WORK/aligned.apk"
echo "APK: $OUT/app-debug.apk"
