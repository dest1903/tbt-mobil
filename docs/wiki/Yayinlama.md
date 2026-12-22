# Yayınlama

[English](Releasing.md)

```mermaid
flowchart LR
  C["dev dalına commit"] --> P["dev → main<br>pull request"]
  P --> T["Tip denetimi"]
  T --> O["Onay ve birleştirme"]
  O --> A["Android APK"]
  O --> I["iOS IPA, imzasız"]
  A --> R["Releases<br>son sürüm"]
  I --> R
```

| Olay | Sonuç |
| --- | --- |
| `dev` dalına commit | Hiçbir şey çalışmaz |
| `dev` → `main` pull request'i | Yalnızca tip denetimi |
| `main` dalına birleşme | APK ve IPA derlenir, yeni sürüm yayınlanır |
| Yalnızca belge değişen birleşme | Yeni sürüm çıkmaz |

## Yeni sürüm çıkarma

1. Değişiklikleri `dev` dalında topla ve `npm run typecheck` ile denetle.
2. `app.json` ve `package.json` içindeki `version` değerini birlikte artır.
3. `dev` dalından `main` dalına pull request aç. Pull request açıkken gönderilen yeni commit'ler denetimi yeniden başlatmaz.
4. Kod sahiplerinden birinin onayıyla birleştir. `main` dalına doğrudan gönderim kapalıdır.
5. Yaklaşık 20 dakika sonra sürüm, `v<sürüm>-<derleme>` etiketiyle [Releases](https://github.com/dest1903/tbt-mobil/releases) sayfasında görünür.
6. APK'yı bir telefonda eski sürümün üstüne kurarak dene.

Android derleme numarasını (`versionCode`) otomatik derleme verir; elle değiştirme.

## İmza anahtarı

Android, bir güncellemeyi ancak eski sürümle aynı anahtarla imzalanmışsa kurar. Anahtar depoya eklenmez; **Settings > Secrets and variables > Actions** bölümünde tutulur:

| Ad | Değer |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Anahtar dosyasının base64 hali |
| `ANDROID_KEYSTORE_PASSWORD` | Anahtar dosyasının şifresi |
| `ANDROID_KEY_ALIAS` | Anahtar adı |
| `ANDROID_KEY_PASSWORD` | Anahtar şifresi |

Tanımlı değilse APK herkese açık deneme anahtarıyla imzalanır ve sürüm notunda bu yazar.

> [!CAUTION]
> Anahtar kaybolursa kullanıcılar yeni sürümü ancak eskisini kaldırarak kurabilir. Depo dışında, güvenli bir yerde yedeğini tut.

## iOS

IPA imzasızdır; kullanıcılar [kendi Apple kimliğiyle](Kurulum.md#iphone) yükler. App Store ya da TestFlight için ücretli Apple geliştirici hesabı ve imzalama ayarı gerekir.

iOS derlemesi başarısız olursa sürüm yalnızca APK ile çıkar. GitHub'da boş macOS makinesi olmadığında bu olabilir; çalışmanın sayfasında **Re-run failed jobs** seçilince IPA aynı sürüme eklenir.

## Wiki

Sayfaların kaynağı depodaki `docs/wiki` klasörüdür. Değişikliği orada yap, wiki'de doğrudan düzenleme. Sonra kopyala:

```bash
git clone https://github.com/dest1903/tbt-mobil.wiki.git ../tbt-mobil.wiki
node docs/wiki-sync.js ../tbt-mobil.wiki
```

Ardından wiki klonunda commit atıp gönder.
