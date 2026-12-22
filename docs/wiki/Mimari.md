# Mimari

[English](Architecture.md)

Uygulamanın kendi sunucusu yoktur; doğrudan tahribat.com ile konuşur.

```mermaid
flowchart LR
  subgraph Telefon
    E["Ekranlar<br>src/screens"] --> O["Oturum<br>session.tsx"]
    E --> A["İstekler<br>api.ts"]
    O --> A
    B["Arka plan denetimi<br>alerts.ts"] --> A
    E --> Y["Telefondaki kayıt<br>local.ts, people.ts"]
    G["Giriş sayfası<br>WebView"]
  end
  A -->|"JSON ve HTML"| S["tahribat.com"]
  G -->|"oturum çerezi"| S
```

## Dosyalar

| Dosya | Görevi |
| --- | --- |
| `App.tsx` | Sekmeler ve ekranlar arası gezinme |
| `src/api.ts` | Siteye giden istekler, HTML okuma, tarih çevirme |
| `src/session.tsx` | Oturum, online üyeler, yetki bilgisi |
| `src/alerts.ts` | Arka plan denetimi ve telefon bildirimi |
| `src/local.ts` | Taslak, okuma yeri, sonra oku, izlenen Reels |
| `src/people.ts` | Konuların son yazanı; sıralı istek kuyruğu |
| `src/reelFeed.ts` | Reels sıralaması ve kaldığı yerden devam |
| `src/Html.tsx` | Forum HTML'ini React Native bileşenlerine çevirme |
| `src/rich.tsx` | Yazı biçimleri, araç çubuğu, üye önerisi |
| `src/lock.tsx`, `src/theme.tsx` | Uygulama kilidi, temalar |
| `src/ui.tsx`, `src/cards.tsx` | Ortak bileşenler ve liste önbelleği |
| `src/screens/` | Ekranlar |

## Siteyle iletişim

### Okuma

JSON ucu olan bölümler `/api/...` adreslerinden, olmayanlar sayfanın HTML'inden okunur. Sitenin sayfa yapısı değişirse `api.ts` içindeki `parse...` işlevleri güncellenmelidir.

### Yazma

Site her yazma isteğinde CSRF belirteci ister. Belirteç yalnızca bellekte tutulur.

```mermaid
sequenceDiagram
  participant U as Uygulama
  participant S as tahribat.com
  U->>S: Ana sayfayı iste
  S-->>U: HTML içinde CSRF belirteci
  U->>S: Yazma isteği ve X-CSRF-TOKEN
  alt Belirteç geçerli
    S-->>U: Başarılı
  else 400 yanıtı
    U->>S: Yeni belirteç al, bir kez daha dene
    S-->>U: Sonuç
  end
```

### Giriş

Sitenin giriş sayfası WebView'de açılır. Oturum çerezi API istekleriyle paylaşılır; şifre uygulama koduna uğramaz.

### Hız sınırı

Site art arda çok isteğe 429 döner. Toplu okuyan bölümler istekleri sırayla, aralarında yaklaşık 300-350 ms bırakarak gönderir; 429 gelince bekleyip sürer.

### Yenileme aralıkları

| Veri | Aralık |
| --- | --- |
| Açık sohbet | 10 saniye |
| Sohbet listesi | 30 saniye |
| Online üyeler | 45 saniye |
| Bildirim denetimi | Uygulama açıkken 60 saniye, kapalıyken en az 15 dakika |

## Güvenlik

- **İçerik:** forum HTML'i güvenilmez kabul edilir. `Html.tsx` onu düz bir blok listesine indirger, betikleri atar ve dışarıda yalnızca `http`, `https` ve `mailto` bağlantılarını açar.
- **Yetki:** yönetim düğmelerinin gizlenmesi yalnızca kolaylıktır. Asıl denetimi her istekte site yapar.
- **Kayıt:** telefondaki veriler AsyncStorage'dadır ve şifrelenmez; oraya gizli bilgi yazma.
