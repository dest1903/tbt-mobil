# Geliştirme

[English](Development.md)

## Gerekenler

- Node.js 22.13+ ya da 24
- JDK 17
- Android SDK ile bir telefon ya da emülatör
- iOS için macOS ve Xcode

## Çalıştırma

```bash
npm ci
npx expo run:android
```

İlk komut paketleri kurar. İkincisi `android/` klasörünü üretir, uygulamayı derler ve telefona kurar. `android/` ve `ios/` klasörleri `app.json` dosyasından üretildiği için depoya eklenmez; yerel ayarı `app.json` içinde yap.

Sonraki çalıştırmalarda yerel kod değişmediyse `npx expo start` yeterlidir.

`npm run web` arayüzü tarayıcıda açar, ancak site başka adreslerden gelen isteklere izin vermediği için veri gelmez. Veri görmek için sayfayı ve siteyi aynı adresten sunan bir vekil sunucu gerekir. Giriş web'de çalışmaz.

## Denetim

```bash
npm run typecheck
```

Otomatik ekran testi yoktur. Değiştirdiğin ekranı telefonda ya da emülatörde aç. Telefonda saklanan bir verinin biçimini değiştirdiysen anahtar adındaki sürümü artır (`reels-seen-v1` → `reels-seen-v2`) ve uygulamayı eski sürümün üstüne kurarak dene.

## Yerel release APK

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

Çıktı: `android/app/build/outputs/apk/release/app-release.apk`. Bu dosya Expo'nun herkese açık deneme anahtarıyla imzalanır; dağıtma.
