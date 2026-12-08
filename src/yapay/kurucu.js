// Anlatımdan proje kurar: yapay zekâ proje dosyasını yazar, site denetler, sorun varsa geri gönderir.
// Döngü: yaz → JSON'u ayıkla → parça, pin, bağlantı denetimi → (yerelde) derleme → en çok 2 düzeltme turu.
import kurallar from './kurallar.md?raw';
import rehber from '../../docs/parca-rehberi.md?raw';
import { sor } from './saglayicilar.js';
import { denetle } from '../denetim.js';
import { KARTLAR, parcaAdi, parcaOlcu } from '../veri/katalog.js';
import { kimlikUret, pinVeri } from '../proje.js';
import { kodDerle, YEREL_SUNUCU } from '../derleme.js';
import { SIM_KARTLARI } from '../simulasyon/simulasyon.js';

const SISTEM = `${kurallar}\n\n---\n\n${rehber}`;
const DUZELTME_TURU = 2;

// Yanıttan JSON nesnesini çıkar: kod çiti ya da çevresindeki yazı olsa da.
export function jsonAyikla(metin) {
  const citli = /```(?:json)?\s*([\s\S]*?)```/.exec(metin);
  const govde = citli ? citli[1] : metin;
  const bas = govde.indexOf('{');
  const son = govde.lastIndexOf('}');
  if (bas < 0 || son <= bas) throw new Error('yanıtta JSON nesnesi yok');
  return JSON.parse(govde.slice(bas, son + 1));
}

// Eksik alanları tamamla, kimliği ve kaynak bilgisini koy.
function duzenle(ham, { mevcut, saglayici, model, istek }) {
  const proje = {
    surum: 1,
    ...ham,
    id: mevcut?.id || kimlikUret(ham.baslik),
    parts: Array.isArray(ham.parts) ? ham.parts : [],
    connections: Array.isArray(ham.connections) ? ham.connections : [],
    gereksinimler: Array.isArray(ham.gereksinimler) ? ham.gereksinimler : [],
    montaj: Array.isArray(ham.montaj) ? ham.montaj : [],
    testler: Array.isArray(ham.testler) ? ham.testler : [],
    notlar: Array.isArray(ham.notlar) ? ham.notlar : [],
  };
  proje.kod = { dosya: `${proje.id}.ino`, kutuphaneler: [], icerik: '', ...(ham.kod || {}) };
  for (const p of proje.parts) p.attrs = p.attrs || {};
  const onceki = mevcut?.yapay?.istekler || [];
  proje.yapay = { saglayici, model, istekler: [...onceki, istek] };
  delete proje.kaynak;
  return proje;
}

// Parçaların kaplama kutusu; döndürülmüş parçada en ve boy yer değiştirir.
function kutu(p) {
  const o = parcaOlcu(p, pinVeri);
  const yan = p.rotate === 90 || p.rotate === 270;
  return { x: Number(p.left) || 0, y: Number(p.top) || 0, w: yan ? o.h : o.w, h: yan ? o.w : o.h };
}

// Sitenin denetimine ek: yapay zekânın sık yaptığı yapı hataları.
function sorunlariBul(proje) {
  const hatalar = [];
  const uyarilar = [];
  for (const alan of ['baslik', 'ozet']) if (!proje[alan]) hatalar.push(`"${alan}" alanı boş.`);
  const ids = proje.parts.map((p) => p.id);
  const tekrar = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  if (tekrar.length) hatalar.push(`Aynı parça kimliği birden çok kez var: ${tekrar.join(', ')}.`);
  const bilinmeyen = proje.parts.filter((p) => !p.id || !p.type || !parcaOlcu(p, pinVeri));
  for (const p of bilinmeyen) hatalar.push(`"${p.id}" parçasının türü (${p.type}) rehberde yok. Rehberdeki türlerden birini ya da ky-modul kullan.`);
  const kart = proje.parts.find((p) => KARTLAR[p.type]);
  if (!kart) hatalar.push('Projede kart yok. wokwi-esp32-devkit-v1, wokwi-arduino-uno ya da wokwi-arduino-nano ekle.');
  else if (!SIM_KARTLARI.includes(kart.type)) hatalar.push(`${kart.type} simülasyonda çalışmaz. ESP32 DevKit V1, Arduino Uno ya da Nano kullan.`);
  if (!proje.kod.icerik.trim()) hatalar.push('kod.icerik boş.');
  if (hatalar.length) return { hatalar, uyarilar };

  for (const s of denetle(proje, pinVeri)) {
    const satir = `${s.baslik}: ${s.mesaj}`;
    if (s.seviye === 'hata') hatalar.push(satir);
    else if (s.seviye === 'uyari') uyarilar.push(satir);
  }

  const kutular = proje.parts.map((p) => ({ p, k: kutu(p) }));
  for (let i = 0; i < kutular.length; i++) {
    for (let j = i + 1; j < kutular.length; j++) {
      const a = kutular[i].k;
      const b = kutular[j].k;
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
        uyarilar.push(`${parcaAdi(kutular[i].p)} (${kutular[i].p.id}) ile ${parcaAdi(kutular[j].p)} (${kutular[j].p.id}) şemada üst üste biniyor. left/top değerlerini değiştir.`);
      }
    }
  }
  return { hatalar, uyarilar };
}

function ilkMesaj(istek, mevcut) {
  if (!mevcut) return `Proje isteği:\n${istek}`;
  // eslint-disable-next-line no-unused-vars
  const { yapay, kaynak, ...sade } = mevcut;
  return `Var olan proje:\n\`\`\`json\n${JSON.stringify(sade)}\n\`\`\`\n\nİstenen değişiklik:\n${istek}`;
}

/**
 * @param {object} o
 * @param {string} o.istek       Kullanıcının anlatımı
 * @param {object} [o.mevcut]    Değiştirilecek proje (yoksa yeni proje)
 * @param {string} o.saglayici   claude | gemini | openai
 * @param {string} o.anahtar
 * @param {string} o.model
 * @param {(yazi: string) => void} [o.durum]  İlerleme yazısı
 * @param {AbortSignal} [o.sinyal]
 * @returns {Promise<{ proje: object, uyarilar: string[], kalanHatalar: string[] }>}
 */
export async function projeKur({ istek, mevcut, saglayici, anahtar, model, durum = () => {}, sinyal }) {
  const mesajlar = [{ rol: 'user', metin: ilkMesaj(istek, mevcut) }];
  let sonProje = null;
  let son = { hatalar: [], uyarilar: [] };

  for (let tur = 0; tur <= DUZELTME_TURU; tur++) {
    durum(tur === 0 ? 'Yapay zekâ parçaları seçiyor, kabloları planlıyor ve kodu yazıyor…' : `Sorunlar düzeltiliyor (${tur}/${DUZELTME_TURU})…`);
    const yanit = await sor({ saglayici, anahtar, model, sistem: SISTEM, mesajlar, sinyal });

    let proje = null;
    try {
      proje = duzenle(jsonAyikla(yanit), { mevcut, saglayici, model, istek });
      son = sorunlariBul(proje);
    } catch (e) {
      son = { hatalar: [`Yanıt geçerli bir proje JSON'u değil (${e.message}).`], uyarilar: [] };
    }

    if (proje && !son.hatalar.length && YEREL_SUNUCU) {
      durum('Kod derleniyor…');
      const kart = proje.parts.find((p) => KARTLAR[p.type]);
      const derleme = await kodDerle(kart.type, proje.kod.icerik);
      if (!derleme.tamam) son.hatalar.push(`Kod derlenmedi. Derleyici çıktısı:\n${String(derleme.cikti).slice(0, 4000)}`);
    }
    if (proje) sonProje = proje;
    // Uyarılar yalnız ilk turda düzeltmeye gönderilir; sonra kabul edilir.
    const gonderilecek = tur === 0 ? [...son.hatalar, ...son.uyarilar] : son.hatalar;
    if (!gonderilecek.length || tur === DUZELTME_TURU) break;

    mesajlar.push(
      { rol: 'assistant', metin: yanit },
      { rol: 'user', metin: `Sitenin denetimi şu sorunları buldu:\n${gonderilecek.map((s) => `- ${s}`).join('\n')}\n\nHepsini düzelt. Projenin tamamını yine yalnız JSON olarak ver.` },
    );
  }

  if (!sonProje) throw new Error(son.hatalar[0] || 'Yapay zekâ proje üretemedi.');
  return { proje: sonProje, uyarilar: son.uyarilar, kalanHatalar: son.hatalar };
}
