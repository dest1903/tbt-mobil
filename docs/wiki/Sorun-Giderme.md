# Sorun giderme

[English](Troubleshooting.md)

## Kurulum

### "Uygulama yüklenmedi" ya da "paket çakışıyor"

Telefondaki sürüm farklı bir anahtarla imzalanmış. Eski uygulamayı kaldırıp yenisini kur. Kaldırınca telefondaki taslaklar ve sonra oku listesi silinir.

### iPhone'da uygulama açılmıyor

Ücretsiz Apple kimliğinin 7 günlük süresi dolmuş olabilir. AltStore ya da Sideloadly ile yenile. İlk açılışta sorun varsa [güven ve Geliştirici Modu adımlarını](Kurulum.md#iphone) denetle.

## Bildirimler

### Bildirimler geç geliyor ya da gelmiyor

Site telefona anlık bildirim göndermez. Telefon, uygulamayı arka planda arada bir çalıştırıp yenileri denetler. Bunun zamanına telefon karar verir: Android'de en sık 15 dakikada birdir, pil tasarrufunda ve iPhone'da daha seyrek olabilir.

1. **Profil > Telefon bildirimi** açık mı, bak.
2. Telefonun ayarlarında TBT Mobil bildirimlerine izin ver.
3. Android'de uygulamayı pil kısıtlamasının dışında tut.
4. Uygulamayı zorla durdurma; durdurursan yeniden açana kadar denetim çalışmaz.

## Bağlantı ve oturum

### "Bağlantı kurulamadı"

İnternetini ve tarayıcıda [tahribat.com](https://www.tahribat.com) adresinin açıldığını denetle. Site kapalıysa uygulama da veri alamaz.

### Site kısa bir ara istedi

Site, art arda çok istek gelince kısa süre yanıt vermez. Dışa aktarma, Reels ve soy ağacı bekleyip kendiliğinden sürer.

### "Oturum açılamadı"

Giriş sayfasında yeniden dene. Şifreni unuttuysan aynı sayfadaki şifre yenileme bağlantısını kullan.

### Bir bölüm boş ya da hatalı görünüyor

Bazı bölümler sitenin sayfasından okunur ve sitenin tasarımı değişince bozulabilir. Önce [son sürümü](https://github.com/dest1903/tbt-mobil/releases/latest) kur; düzelmezse aşağıdaki gibi bildir.

## Hata bildirme

[Yeni issue aç](https://github.com/dest1903/tbt-mobil/issues/new) ve şunları yaz:

- Uygulama sürümü (indirdiğin sürümün etiketi), telefon modeli ve işletim sistemi sürümü
- Hatayı yeniden oluşturan adımlar
- Ne beklediğin ve ne olduğu; varsa ekran görüntüsü

> [!IMPORTANT]
> Issue'lar herkese açıktır. Görüntülerde özel mesajları ve üye bilgilerini kapat. Güvenlik açığını issue ile değil, [Security](https://github.com/dest1903/tbt-mobil/security) sayfasından bildir.
