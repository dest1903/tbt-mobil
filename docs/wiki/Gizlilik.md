# Gizlilik ve güvenlik

[English](Privacy.md)

**Kısaca:** uygulamanın kendi sunucusu yoktur, reklam ve istatistik kodu içermez, şifreni görmez.

## Hesabın

Giriş, sitenin kendi sayfasında yapılır. Uygulama şifreni okumaz ve saklamaz; yalnızca sitenin verdiği oturum çerezini kullanır. **Çıkış yap** sitedeki oturumu kapatır.

## Telefonda tutulanlar

| Veri | Neden |
| --- | --- |
| Taslaklar | Yarım kalan yazı kaybolmasın |
| Okuma yerleri, sonra oku listesi | Kaldığın yerden sürebil |
| İzlenen Reels gönderileri ve okunan konular | Aynı gönderi yeniden gelmesin |
| Son görülen listeler, üye adları, kefillik bilgisi | Hızlı açılış ve siteye daha az istek |
| Tema, bildirim ve kilit seçimi | Ayarların kalsın |

Bu veriler şifrelenmez ve geliştiricilere gönderilmez. **Çıkış yapınca silinmezler**; silmek için uygulamayı kaldır ya da Android'de uygulama verilerini temizle.

> [!NOTE]
> Telefonunun yedeklemesi açıksa bu veriler, diğer uygulamalarınki gibi Google ya da Apple hesabındaki yedeğe girebilir.

## Uygulamanın bağlandığı yerler

| Adres | Ne zaman |
| --- | --- |
| `www.tahribat.com` | Her zaman; forumun tamamı |
| `www.youtube.com`, `img.youtube.com` | Konuda ya da Reels'te YouTube videosu varsa |
| `api.fxtwitter.com` | Reels'te x.com gönderisi varsa |
| Mesajlardaki resimlerin siteleri | Üyelerin başka yerden eklediği resimler görüntülenirken |

Bu siteler, tarayıcıda olduğu gibi IP adresini görebilir.

## İzinler

| İzin | Kullanım |
| --- | --- |
| İnternet | Siteye bağlanma |
| Bildirim | Yeni mesaj ve yanıtları gösterme; istersen kapatırsın |
| Parmak izi, yüz | Uygulama kilidi; doğrulamayı telefon yapar, uygulama yalnızca sonucu öğrenir |
| Fotoğraflar | Yalnızca seçtiğin resimleri ekleme |

Android sürümü kamera, mikrofon, konum ve rehber izni istemez.

## Forum içeriği

Mesajlar güvenilmez içerik sayılır: betikler çalıştırılmaz. Dış bağlantılar tarayıcında açılır.

## Güvenlik açığı bildirme

Açığı herkese açık issue ile paylaşma. [Security](https://github.com/dest1903/tbt-mobil/security) sayfasındaki **Report a vulnerability** düğmesini kullan.
