#!/usr/bin/env bash
# Builds mausam-widget.apk with the Android SDK's own tools. Needs ANDROID_HOME and Java.
set -euo pipefail
cd "$(dirname "$0")"
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
jar="$ANDROID_HOME/platforms/android-35/android.jar"
rm -rf out && mkdir -p out/gen out/classes res/drawable
cp ../icon-192.png res/drawable/icon.png
"$tools/aapt2" compile --dir res -o out/res.zip
"$tools/aapt2" link -o out/unsigned.apk -I "$jar" --manifest AndroidManifest.xml --java out/gen out/res.zip
javac --release 11 -classpath "$jar" -d out/classes $(find src out/gen -name '*.java')
"$tools/d8" --release --min-api 26 --lib "$jar" --output out $(find out/classes -name '*.class')
(cd out && zip -qj unsigned.apk classes.dex)
"$tools/zipalign" -f 4 out/unsigned.apk out/aligned.apk
# shortcut: a new key each build, so a newer widget must replace the old one by uninstalling first. Keep one key if updates become common.
keytool -genkeypair -keystore out/key.p12 -storetype PKCS12 -storepass android -keypass android -alias key -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Mausam"
"$tools/apksigner" sign --ks out/key.p12 --ks-pass pass:android --out mausam-widget.apk out/aligned.apk
"$tools/apksigner" verify mausam-widget.apk
ls -l mausam-widget.apk
