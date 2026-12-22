<p align="center"><img src="assets/icon.png" width="112" alt="TBT Mobil amblemi"></p>

# TBT Mobil

**Türkçe** · [English](README.en.md)

<p align="center">
  <a href="https://github.com/dest1903/tbt-mobil/wiki"><img src="https://img.shields.io/badge/Wiki%3A%20kullan%C4%B1m%20ve%20belgeler-4C6E93?style=for-the-badge&amp;logo=gitbook&amp;logoColor=white" alt="Wiki: kullanım ve belgeler"></a>
</p>
<p align="center">
  <a href="https://github.com/dest1903/tbt-mobil/releases/latest/download/TBT-Mobil.apk"><img src="https://img.shields.io/github/v/release/dest1903/tbt-mobil?style=for-the-badge&amp;label=Android%20APK%20indir&amp;logo=android&amp;color=3DDC84" alt="Android APK indir"></a>
  <a href="https://github.com/dest1903/tbt-mobil/releases/latest/download/TBT-Mobil.ipa"><img src="https://img.shields.io/github/v/release/dest1903/tbt-mobil?style=for-the-badge&amp;label=iOS%20IPA%20indir&amp;logo=apple&amp;color=555555" alt="iOS IPA indir"></a>
  <br><sub>Bağlantılar her zaman son sürümü indirir. iOS paketi imzasızdır.</sub>
</p>

[tahribat.com](https://www.tahribat.com) forumunu telefonda okumak, yazmak ve üyelerle mesajlaşmak için açık kaynaklı mobil uygulama. React Native ve Expo ile yazıldı.

| Akış | Forumlar | Açık tema | Profil |
| --- | --- | --- | --- |
| ![Akış ekranı](docs/images/akis.png) | ![Forum bölümleri](docs/images/forumlar.png) | ![Açık temada forum bölümleri](docs/images/forumlar-acik.png) | ![Profil ve ayarlar](docs/images/profil.png) |

<sub>Görüntülerdeki üye adları gizlenmiştir.</sub>

## İndir

Son sürümün APK dosyası **Releases** bölümündedir. `TBT-Mobil.apk` dosyasını Android telefona (Android 7 ve üstü) indirip aç. Telefon sorarsa tarayıcıya "bilinmeyen uygulama yükleme" izni ver.

iPhone için aynı yerdeki `TBT-Mobil.ipa` imzasızdır; [AltStore ya da Sideloadly ile](docs/wiki/Kullanim.md#iphone) kendi Apple kimliğinle yüklenir.

## Neler yapabilir

- **Akış ve forumlar:** aktif konular, bölümler, yazılar, forumda ve konu içinde arama
- **Yazma:** yanıt, alıntı, yeni konu, resim ekleme, biçim araçları, `@üye` önerisi ve kendiliğinden saklanan taslaklar
- **Reels:** konulardaki görsel ve videolar, yeniden eskiye dikey akışta
- **Mesajlaşma:** özel mesajlar kişi başına tek sohbette; hepsi düz metin olarak dışa aktarılabilir
- **Bildirim:** yeni mesaj ve yanıtlar için telefon bildirimi
- **Üyeler:** profil, online üyeler, madalyalar ve kefillerden oluşan soy ağacı
- **Kolaylıklar:** kaldığın yerden devam, sonra oku, favoriler, takip edilen konular
- **Görünüm ve güvenlik:** koyu, loş ve açık tema; parmak izi, yüz ya da ekran kilidiyle uygulama kilidi

## Gizlilik

- Giriş, sitenin kendi sayfasında yapılır. Uygulama şifreni okumaz ve saklamaz.
- Uygulamanın kendi sunucusu yoktur; istatistik ya da reklam kodu içermez.
- Taslaklar, okuma yeri ve ayarlar yalnızca telefonda tutulur.
- Konulardaki YouTube videoları YouTube'dan, Reels'teki x.com gönderileri `api.fxtwitter.com` adresinden yüklenir. Mesajlara eklenmiş resimler de bulundukları siteden gelir.

## Geliştirme

[Node.js](https://nodejs.org) 22.13+ ya da 24, JDK 17 ve Android SDK gerekir.

```bash
npm ci
npx expo run:android
```

Göndermeden önce tip denetimini çalıştır:

```bash
npm run typecheck
```

Ayrıntılar: [Geliştirme](docs/wiki/Gelistirme.md) · [Mimari](docs/wiki/Mimari.md)

## Dallar ve otomatik derleme

| Olay | Sonuç |
| --- | --- |
| `dev` dalına commit | Hiçbir şey çalışmaz |
| `dev` → `main` pull request'i açılması | Yalnızca tip denetimi |
| Pull request'in birleşmesi | APK ve imzasız IPA derlenir, **Releases** bölümüne son sürüm olarak eklenir |

Ayrıntılar: [Yayınlama](docs/wiki/Yayinlama.md)

## Belgeler ve katkı

- [Belgeler](docs/wiki/Home.md)
- [Katkı rehberi](CONTRIBUTING.md)
- [Güvenlik açığı bildirme](SECURITY.md)

## Lisans

Kaynak kod [MIT lisansı](LICENSE) ile sunulur. Tahribat adı, amblemi ve forum içeriği bu lisansın kapsamında değildir; hakları sahiplerine aittir.
