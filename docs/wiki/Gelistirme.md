# Geliştirme

[English](Development.md)

## Gerekenler

| Araç | Sürüm |
| --- | --- |
| Node.js | 22.13+ ya da 24 |
| JDK | 17 |
| Android SDK | Telefon ya da emülatörle birlikte |
| Xcode | Yalnızca iOS için, macOS'te |

Uygulama Expo SDK 58, React Native 0.88 ve TypeScript ile yazılmıştır.

## Çalıştırma

```bash
git clone https://github.com/dest1903/tbt-mobil.git
cd tbt-mobil
git switch dev
npm ci
npx expo run:android
```

Son komut `android/` klasörünü üretir, uygulamayı derler ve telefona kurar. Yerel kod değişmediyse sonraki çalıştırmalarda `npx expo start` yeterlidir. iOS için `npx expo run:ios` kullanılır.

> [!NOTE]
> `android/` ve `ios/` klasörleri `app.json` dosyasından üretilir ve depoya eklenmez. Yerel ayarı bu klasörlerde değil `app.json` içinde değiştir.

### Tarayıcıda

`npm run web` arayüzü açar, ancak site başka adreslerden gelen isteklere izin vermediği için veri gelmez. Veri için sayfayı ve siteyi aynı adresten sunan bir vekil sunucu gerekir. Giriş tarayıcıda çalışmaz.

## Denetim

```bash
npm run typecheck
```

Otomatik ekran testi yoktur. Göndermeden önce:

- [ ] `npm run typecheck` hatasız
- [ ] Değişen ekran telefonda ya da emülatörde açıldı
- [ ] Görünüm koyu ve açık temada denendi
- [ ] Saklanan verinin biçimi değiştiyse anahtarın sürümü artırıldı (`reels-seen-v1` → `reels-seen-v2`) ve eski sürümün üstüne kurularak denendi

## Yerel release APK

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

Çıktı: `android/app/build/outputs/apk/release/app-release.apk`

> [!WARNING]
> Bu dosya Expo'nun herkese açık deneme anahtarıyla imzalanır. Dağıtma; yayınlanan sürümün üstüne de kurulmaz.

## Katkı

Dalını `dev` üzerinden aç ve pull request'i `dev` dalına gönder. Kurallar: [Katkı rehberi](https://github.com/dest1903/tbt-mobil/blob/main/CONTRIBUTING.md).
