// CI derleme numarasını app.json'a yazar. Elle verilen versionCode'ların hep üstünde kalsın diye 100'den başlar.
const fs = require('fs');

const run = Number(process.env.GITHUB_RUN_NUMBER);
if (!Number.isInteger(run) || run < 1) throw new Error('GITHUB_RUN_NUMBER yok');

const config = JSON.parse(fs.readFileSync('app.json', 'utf8'));
config.expo.android.versionCode = 100 + run;
config.expo.ios.buildNumber = String(100 + run);
fs.writeFileSync('app.json', JSON.stringify(config, null, 2) + '\n');
console.log(`Derleme numarası: ${100 + run}`);
