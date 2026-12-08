import { useEffect, useId, useRef, useState } from 'react';
import { SAGLAYICILAR, ayarOku, hazirSaglayicilar } from '../yapay/saglayicilar.js';
import { projeKur } from '../yapay/kurucu.js';
import { projeKaydet } from '../proje.js';
import { bildir } from './Bildirim.jsx';

const ORNEKLER = [
  'Saksıdaki toprak kuruyunca su pompası 5 saniye çalışsın. ESP32 kullan.',
  'Kapı açılınca buzzer ötsün ve telefonuma Bluetooth ile mesaj gitsin.',
  'Odadaki sıcaklık ve nemi küçük bir ekranda göster, 28 dereceyi geçince fan çalışsın.',
];

/**
 * Fikri anlat, yapay zekâ projeyi kursun.
 * mevcut verilirse o projeyi değiştirir ve onBitti(yeniProje) çağrılır.
 * Verilmezse yeni proje kaydedilir ve proje sayfası açılır.
 */
export default function AnlatKutusu({ mevcut = null, onBitti }) {
  const kok = useId();
  const [ayar] = useState(ayarOku);
  const hazir = hazirSaglayicilar(ayar);
  const [saglayici, setSaglayici] = useState(hazir[0] || '');
  const [istek, setIstek] = useState('');
  const [is, setIs] = useState({ durum: 'bos', yazi: '', hata: '' });
  const iptalRef = useRef(null);

  useEffect(() => () => iptalRef.current?.abort(), []);

  if (!hazir.length) {
    return (
      <div className={mevcut ? 'anlat-kutusu' : 'kutu anlat-kutusu'}>
        {!mevcut && <h3>Yapay zekâya anlat</h3>}
        <p>Önce bir yapay zekâ servisinin anahtarını ekle: Claude, Gemini ya da GPT.</p>
        <a className="dugme" href="#/yapay-zeka">Anahtar ekle</a>
      </div>
    );
  }

  async function kur(e) {
    e.preventDefault();
    const metin = istek.trim();
    if (!metin) return;
    iptalRef.current?.abort();
    const iptal = new AbortController();
    iptalRef.current = iptal;
    setIs({ durum: 'calisiyor', yazi: 'Başlıyor…', hata: '' });
    try {
      const { anahtar, model } = ayar[saglayici];
      const sonuc = await projeKur({
        istek: metin, mevcut, saglayici, anahtar, model, sinyal: iptal.signal,
        durum: (yazi) => setIs((x) => ({ ...x, yazi })),
      });
      const proje = { ...sonuc.proje, notlar: [...(sonuc.proje.notlar || []), ...sonuc.kalanHatalar.map((h) => `Düzeltilemeyen sorun: ${h.split('\n')[0]}`)] };
      if (mevcut) {
        onBitti?.(proje);
        setIstek('');
        setIs({ durum: 'bos', yazi: '', hata: '' });
        bildir('Proje güncellendi');
        return;
      }
      projeKaydet(proje);
      bildir(sonuc.kalanHatalar.length ? 'Proje kuruldu; Kontrol adımına bak' : 'Proje kuruldu');
      window.location.hash = `#/proje/${encodeURIComponent(proje.id)}/fikir`;
    } catch (hata) {
      if (hata.name === 'AbortError' || iptal.signal.aborted) {
        setIs({ durum: 'bos', yazi: '', hata: '' });
        return;
      }
      setIs({ durum: 'hata', yazi: '', hata: hata.message || String(hata) });
    }
  }

  const calisiyor = is.durum === 'calisiyor';
  const model = ayar[saglayici]?.model;

  return (
    <form className={mevcut ? 'anlat-kutusu' : 'kutu anlat-kutusu'} onSubmit={kur} aria-busy={calisiyor}>
      {!mevcut && <h3>Yapay zekâya anlat</h3>}
      <label htmlFor={`${kok}-istek`}>{mevcut ? 'Ne değişsin?' : 'Ne yapmak istiyorsun?'}</label>
      <textarea
        id={`${kok}-istek`}
        rows={mevcut ? 3 : 4}
        value={istek}
        onChange={(e) => setIstek(e.target.value)}
        placeholder={mevcut ? 'ör. LED yerine buzzer kullan, süreyi 10 saniye yap.' : `ör. ${ORNEKLER[0]}`}
        disabled={calisiyor}
        autoFocus={!mevcut}
      />
      {!mevcut && !istek && (
        <div className="cipler" role="group" aria-label="Örnek fikirler">
          {ORNEKLER.map((o) => <button key={o} type="button" className="cip" onClick={() => setIstek(o)}>{o}</button>)}
        </div>
      )}
      <div className="satir arasi anlat-alt">
        <div className="satir">
          <label htmlFor={`${kok}-servis`} className="gizli">Yapay zekâ servisi</label>
          <select id={`${kok}-servis`} value={saglayici} onChange={(e) => setSaglayici(e.target.value)} disabled={calisiyor}>
            {hazir.map((id) => <option key={id} value={id}>{SAGLAYICILAR[id].ad} · {ayar[id].model}</option>)}
          </select>
          <a href="#/yapay-zeka" className="soluk-yazi">Ayarlar</a>
        </div>
        <div className="satir">
          {calisiyor && <button type="button" className="dugme ikincil" onClick={() => iptalRef.current?.abort()}>Vazgeç</button>}
          <button type="submit" className="dugme" disabled={calisiyor || !istek.trim()}>
            {calisiyor ? 'Kuruluyor…' : mevcut ? 'Değiştir' : 'Projeyi kur'}
          </button>
        </div>
      </div>
      <p role="status" className={calisiyor ? 'anlat-durum' : 'gizli'}>
        {calisiyor && <span className="dondurucu" aria-hidden="true" />}
        {is.yazi}
        {calisiyor && <span className="soluk-yazi"> {SAGLAYICILAR[saglayici].ad} ({model}) bir dakika kadar sürebilir.</span>}
      </p>
      {is.durum === 'hata' && <p className="kutu hata" role="alert">{is.hata}</p>}
    </form>
  );
}
