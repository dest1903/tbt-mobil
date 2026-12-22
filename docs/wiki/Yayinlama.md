# Yayınlama

[English](Releasing.md)

## Akış

1. Değişiklikler `dev` dalında toplanır.
2. Yeni sürüm için `app.json` ve `package.json` içindeki `version` değerini birlikte artır.
3. `dev` dalından `master` dalına pull request aç. Tip denetimi çalışır ve deneme APK'sı derlenir; dosya, çalışmanın **Artifacts** bölümündedir.
4. Pull request birleşince APK yeniden derlenir ve **Releases** bölümüne `v<sürüm>-<derleme>` etiketiyle son sürüm olarak eklenir.

Yalnızca belge değişen birleştirmelerde yeni sürüm çıkmaz. Android derleme numarası (`versionCode`) CI tarafından verilir.

## İmza anahtarı

Android, bir güncellemeyi ancak eski sürümle aynı anahtarla imzalanmışsa kurar. Anahtar depoya eklenmez; **Settings > Secrets and variables > Actions** bölümünde tutulur:

| Ad | Değer |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Anahtar dosyasının base64 hali |
| `ANDROID_KEYSTORE_PASSWORD` | Anahtar dosyasının şifresi |
| `ANDROID_KEY_ALIAS` | Anahtar adı |
| `ANDROID_KEY_PASSWORD` | Anahtar şifresi |

Tanımlı değilse APK herkese açık deneme anahtarıyla imzalanır ve sürüm notunda bu yazar. Pull request derlemeleri incelenmemiş kod çalıştırdığı için her zaman deneme anahtarını kullanır.

Anahtarı kaybedersen kullanıcılar yeni sürümü ancak eskisini kaldırarak kurabilir; yedeğini al.

## iOS

**Actions > iOS IPA > Run workflow** ile elle başlatılır. İmzasız IPA üretir; AltStore ya da Sideloadly ile kişinin kendi Apple kimliğiyle yüklenir.

## Wiki

Wiki sayfalarının kaynağı `docs/wiki` klasörüdür. Sayfaları burada değiştir, sonra wiki deposuna kopyala.
