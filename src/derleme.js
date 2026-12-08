// Kodu simülasyon için derler.
// Geliştirme sunucusunda (Başlat.cmd, npm run dev) kod bu bilgisayarda derlenir: POST /__derle.
// Yayındaki statik sitede (GitHub Pages) derleyici yoktur; hazır projeler önceden derlenip
// derlenmis/<anahtar>.json olarak gelir (scripts/onderle.mjs üretir).

export const YEREL_SUNUCU = import.meta.env.DEV;

export const YEREL_GEREKLI =
  'Canlı demoda yalnız hazır projelerin değiştirilmemiş kodu çalışır. Kendi kodunu derlemek için siteyi bilgisayarına kur (README › Başlatma).';

// Ön derleme dosyasının adı. scripts/onderle.mjs aynı hesabı Node'da yapar.
export async function derlemeAnahtari(kart, kod) {
  const veri = new TextEncoder().encode(`${kart}\n${kod}`);
  const ozet = await crypto.subtle.digest('SHA-256', veri);
  return [...new Uint8Array(ozet)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

// Sonuç: { tamam, hex?, wasm?, cikti, yerelGerekli? }
export async function kodDerle(kart, kod) {
  if (YEREL_SUNUCU) {
    try {
      const y = await fetch('/__derle', { method: 'POST', body: JSON.stringify({ kart, kod }) });
      return await y.json();
    } catch {
      return { tamam: false, cikti: 'Derleme sunucusuna ulaşılamadı. Siteyi Başlat.cmd ile açtığından emin ol.' };
    }
  }
  try {
    const anahtar = await derlemeAnahtari(kart, kod);
    const y = await fetch(`${import.meta.env.BASE_URL}derlenmis/${anahtar}.json`);
    if (y.ok) return await y.json();
  } catch {
    // ağ hatası: aşağıdaki açıklama gösterilir
  }
  return { tamam: false, yerelGerekli: true, cikti: YEREL_GEREKLI };
}
