// Hazır projeleri önceden derler; canlı demo (GitHub Pages) derleyicisiz çalışsın diye.
// Çıktı: public/derlenmis/<anahtar>.json  ({ tamam, hex | wasm, cikti })
// Anahtar: sha256("<kart>\n<kod>") ilk 16 hane; src/derleme.js aynı hesabı tarayıcıda yapar.
// Kullanım: node scripts/onderle.mjs             derler (araclar/ klasöründe arduino-cli ve Zig kurulu olmalı)
//           node scripts/onderle.mjs --denetle   yalnız her projenin çıktısı var mı bakar (CI; derleyici gerekmez)
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { derleyici } from '../sunucu/derle.js';

const kok = fileURLToPath(new URL('..', import.meta.url));
const hedef = join(kok, 'public', 'derlenmis');
const SIM_KARTLARI = new Set(['wokwi-esp32-devkit-v1', 'wokwi-arduino-uno', 'wokwi-arduino-nano']);

const yalnizDenetle = process.argv.includes('--denetle');
const derle = yalnizDenetle ? null : derleyici(kok);
await mkdir(hedef, { recursive: true });

const dosyalar = [];
for (const klasor of ['src/sablonlar', 'projeler']) {
  for (const d of await readdir(join(kok, klasor))) if (d.endsWith('.json')) dosyalar.push(join(kok, klasor, d));
}

const gerekli = new Set();
let hata = 0;
for (const dosya of dosyalar) {
  const proje = JSON.parse(await readFile(dosya, 'utf8'));
  const kart = proje.parts.find((p) => SIM_KARTLARI.has(p.type))?.type;
  if (!kart) continue;
  const kod = proje.kod?.icerik || '';
  const anahtar = createHash('sha256').update(`${kart}\n${kod}`).digest('hex').slice(0, 16);
  gerekli.add(`${anahtar}.json`);
  if (yalnizDenetle) {
    if (!existsSync(join(hedef, `${anahtar}.json`))) {
      hata += 1;
      console.log(`EKSİK ${proje.id}: önceden derlenmiş çıktı yok. "node scripts/onderle.mjs" çalıştır ve public/derlenmis'i commit et.`);
    }
    continue;
  }
  const sonuc = await derle(kart, kod);
  if (!sonuc.tamam) {
    hata += 1;
    console.log(`HATA  ${proje.id}\n${sonuc.cikti}`);
    continue;
  }
  const { tamam, hex, wasm } = sonuc;
  await writeFile(join(hedef, `${anahtar}.json`), JSON.stringify({ tamam, hex, wasm, cikti: 'Önceden derlendi.' }));
  console.log(`tamam ${proje.id}`);
}

// Artık hiçbir projeye ait olmayan eski çıktıları sil.
if (!yalnizDenetle) for (const d of await readdir(hedef)) if (!gerekli.has(d)) await rm(join(hedef, d));

console.log(`\n${gerekli.size} proje, ${hata} hata.`);
process.exit(hata ? 1 : 0);
