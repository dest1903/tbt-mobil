// expo prebuild'in ürettiği build.gradle'da release derlemesini gerçek anahtarla imzalatır.
// Şifreler dosyaya yazılmaz; Gradle onları derleme anında ortam değişkenlerinden okur.
const fs = require('fs');

const file = process.argv[2];
const source = fs.readFileSync(file, 'utf8');

const withConfig = source.replace(
  /signingConfigs\s*\{/,
  (start) => `${start}
        release {
            storeFile file('release.keystore')
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }`,
);
const result = withConfig.replace(
  /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
  '$1signingConfig signingConfigs.release',
);

// Şablon değişirse sessizce deneme anahtarıyla imzalanmış sürüm yayınlanmasın.
if (withConfig === source || result === withConfig) throw new Error('build.gradle beklenen biçimde değil; imza ayarlanamadı');
fs.writeFileSync(file, result);
