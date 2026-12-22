# Mimari

[English](Architecture.md)

Uygulamanın kendi sunucusu yoktur; doğrudan tahribat.com ile konuşur.

## Dosyalar

| Dosya | Görevi |
| --- | --- |
| `App.tsx` | Sekmeler ve ekranlar arası gezinme |
| `src/api.ts` | Siteye giden bütün istekler, HTML okuma, tarih çevirme |
| `src/session.tsx` | Oturum, online üyeler, yetki bilgisi |
| `src/alerts.ts` | Arka plan denetimi ve telefon bildirimi |
| `src/local.ts` | Telefonda saklananlar: taslak, okuma yeri, sonra oku, izlenen Reels |
| `src/people.ts` | Konuların son yazanı; sıralı istek kuyruğu |
| `src/reelFeed.ts` | Reels sıralaması ve kaldığı yerden devam |
| `src/Html.tsx` | Forum HTML'ini React Native bileşenlerine çevirme |
| `src/rich.tsx` | Yazı biçimleri, araç çubuğu, üye önerisi |
| `src/lock.tsx`, `src/theme.tsx` | Uygulama kilidi, temalar |
| `src/ui.tsx`, `src/cards.tsx` | Ortak bileşenler |
| `src/screens/` | Ekranlar |

## Siteyle iletişim

- **Okuma:** JSON ucu olan bölümler `/api/...` adreslerinden, olmayanlar sayfanın HTML'inden okunur. Sitenin sayfa yapısı değişirse `api.ts` içindeki `parse...` işlevleri güncellenmelidir.
- **Yazma:** site her yazma isteğinde CSRF belirteci ister. Belirteç ana sayfadan okunur, yalnızca bellekte tutulur ve 400 yanıtında bir kez yenilenir.
- **Giriş:** sitenin giriş sayfası WebView'de açılır. Oturum çerezi API istekleriyle paylaşılır.
- **Hız sınırı:** site art arda çok isteğe 429 döner. Toplu okuyan bölümler istekleri sırayla gönderir ve bekler.
- **Yetki:** yönetim düğmeleri yalnızca kolaylık için gizlenir. Asıl denetimi her istekte site yapar.

## Güvenlik

Forum içeriği güvenilmez kabul edilir. `Html.tsx` içeriği düz bir blok listesine indirger, betikleri işlemez ve yalnızca bilinen bağlantı türlerini dışarıda açar.
