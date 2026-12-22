// docs/wiki sayfalarını wiki deposunun klonuna kopyalar: node docs/wiki-sync.js <wiki klonu>
// GitHub wiki, sayfa başlığını dosya adından alır ve bağlantılarda .md istemez. Bu yüzden Türkçe adlar burada
// verilir, sayfanın kendi başlığı ise iki kez görünmesin diye atılır.
const fs = require('fs');
const path = require('path');

const NAMES = { Kullanim: 'Kullanım', Gelistirme: 'Geliştirme', Yayinlama: 'Yayınlama' };
const target = process.argv[2];
if (!target || !fs.existsSync(path.join(target, '.git'))) {
  console.error('Kullanım: node docs/wiki-sync.js <wiki deposunun klonu>');
  process.exit(1);
}

const source = path.join(__dirname, 'wiki');
const nameOf = (page) => NAMES[page] ?? page;
const pages = fs.readdirSync(source).filter((f) => f.endsWith('.md'));
for (const file of pages) {
  const text = fs
    .readFileSync(path.join(source, file), 'utf8')
    .replace(/^# .+\r?\n+/, '')
    .replace(/\]\(([A-Za-z-]+)\.md(#[^)]*)?\)/g, (_, page, hash = '') => `](${encodeURI(nameOf(page))}${hash})`);
  fs.writeFileSync(path.join(target, `${nameOf(path.parse(file).name)}.md`), text);
}
console.log(`${pages.length} sayfa kopyalandı.`);
