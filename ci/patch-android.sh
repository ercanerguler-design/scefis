#!/usr/bin/env bash
# `flutter create` ile üretilen Android dosyalarına SCE Fiş ayarlarını uygular.
# mobile/ klasöründen çalıştırılır.
set -euo pipefail

M=android/app/src/main/AndroidManifest.xml

# İzinler: internet (API) + kamera (fiş fotoğrafı ve QR)
if ! grep -q 'android.permission.INTERNET' "$M"; then
  sed -i 's#<application#<uses-permission android:name="android.permission.INTERNET"/>\n    <uses-permission android:name="android.permission.CAMERA"/>\n    <application#' "$M"
fi

# Uygulama adı
sed -i 's#android:label="[^"]*"#android:label="SCE Fiş"#' "$M"

# Excel indirme bağlantısını tarayıcıda açabilmek için (Android 11+ paket görünürlüğü)
HTTPS_INTENT='<intent>\n            <action android:name="android.intent.action.VIEW"/>\n            <data android:scheme="https"/>\n        </intent>'
if grep -q '<queries>' "$M"; then
  sed -i "s#<queries>#<queries>\n        ${HTTPS_INTENT}#" "$M"
else
  sed -i "s#</manifest>#    <queries>\n        ${HTTPS_INTENT}\n    </queries>\n</manifest>#" "$M"
fi

# ML Kit için R8 kuralları
cp ../ci/proguard-rules.pro android/app/proguard-rules.pro

# En düşük Android sürümü: 7.0 (API 24)
for G in android/app/build.gradle.kts android/app/build.gradle; do
  [ -f "$G" ] || continue
  sed -i -E 's/minSdk(Version)? *=? *flutter\.minSdkVersion/minSdk = maxOf(flutter.minSdkVersion, 24)/' "$G"
  if [[ "$G" == *.gradle ]]; then
    sed -i 's/maxOf(flutter.minSdkVersion, 24)/Math.max(flutter.minSdkVersion, 24)/' "$G"
  fi
done

# Uygulama simgesi: SCE logosu (ci/icons/mipmap-*)
ICONS="$(dirname "$0")/icons"
for d in "$ICONS"/mipmap-*; do
  cp "$d"/ic_launcher*.png "android/app/src/main/res/$(basename "$d")/"
done
if ! grep -q 'android:roundIcon' "$M"; then
  sed -i 's#android:icon="@mipmap/ic_launcher"#android:icon="@mipmap/ic_launcher"\n        android:roundIcon="@mipmap/ic_launcher_round"#' "$M"
fi

echo "---- AndroidManifest.xml ----"
cat "$M"
echo "---- minSdk ----"
grep -h "minSdk" android/app/build.gradle* || true
