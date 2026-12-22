# Katkı rehberi

[English below](#contributing)

1. Hata ya da öneri için önce bir issue aç. Büyük değişikliklerde koda başlamadan konuşmak iki tarafın da zamanını korur.
2. Dalını `dev` üzerinden aç ve pull request'i `dev` dalına gönder. `master` yalnızca yayınlanan sürümleri tutar.
3. `npm run typecheck` hatasız geçmeli.
4. Değişikliği gerçek telefonda ya da emülatörde dene. Kayıtlı veri biçimi değiştiyse eski sürümün üstüne kurarak da dene.
5. Pull request'te neyin değiştiğini ve nasıl denediğini yaz; ekran değiştiyse görüntü ekle.

## Kurallar

- Şifre, token, imza anahtarı, oturum çerezi ya da kişisel veri gönderme. Ekran görüntülerinde özel mesajları ve üye bilgilerini kapat.
- Arayüz metinleri ve kod yorumları Türkçedir. Yorum, kodun ne yaptığını değil neden öyle yapıldığını anlatır.
- Siteye yük bindirme: istekleri art arda değil sırayla gönder ve 429 yanıtında bekle.
- Forum içeriği güvenilmezdir; HTML içindeki betikler çalıştırılmaz.

---

# Contributing

1. Open an issue first for bugs and ideas. Discussing large changes before coding saves time for everyone.
2. Branch from `dev` and open your pull request against `dev`. `master` only holds released versions.
3. `npm run typecheck` must pass.
4. Try the change on a real phone or an emulator. If you changed a stored data format, also test by installing over the previous version.
5. Describe what changed and how you tested it. Include a screenshot for visual changes.

## Rules

- Never commit passwords, tokens, signing keys, session cookies or personal data. Hide private messages and member details in screenshots.
- Interface text and code comments are in Turkish. Comments explain why, not what.
- Be gentle with the site: send requests one after another and wait when you receive a 429.
- Forum content is untrusted; scripts inside its HTML are never executed.
