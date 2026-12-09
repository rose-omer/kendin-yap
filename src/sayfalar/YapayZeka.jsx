import { useId, useState } from 'react';
import { SAGLAYICILAR, ayarOku, ayarYaz, modelleriGetir } from '../yapay/saglayicilar.js';
import { bildir } from '../bilesenler/Bildirim.jsx';

// Bir modeli listeden öner: kayıtlı model listede varsa o, yoksa önerilerden ilk bulunan, yoksa listenin ilki.
function modelSec(liste, kayitli, oneriler) {
  if (liste.includes(kayitli)) return kayitli;
  return oneriler.find((m) => liste.includes(m)) || liste[0] || kayitli;
}

function SaglayiciSatiri({ id, ayar, secili, onDegis, onSec }) {
  const s = SAGLAYICILAR[id];
  const kok = useId();
  const [goster, setGoster] = useState(false);
  const [deneme, setDeneme] = useState({ durum: 'yok', mesaj: '', modeller: [] });
  const kayitli = Boolean(ayar.anahtar);

  async function dene() {
    setDeneme({ durum: 'deniyor', mesaj: '', modeller: [] });
    try {
      const modeller = await modelleriGetir(id, ayar.anahtar.trim());
      const model = modelSec(modeller, ayar.model, s.oneriler);
      if (model !== ayar.model) onDegis({ model });
      setDeneme({ durum: 'tamam', mesaj: `Anahtar çalışıyor. ${modeller.length} model bulundu.`, modeller });
    } catch (e) {
      setDeneme({ durum: 'hata', mesaj: e.message, modeller: [] });
    }
  }

  const durumYazi = !kayitli ? 'Anahtar yok' : deneme.durum === 'tamam' ? 'Çalışıyor' : deneme.durum === 'hata' ? 'Sorun var' : 'Kayıtlı';
  const durumSinif = !kayitli ? '' : deneme.durum === 'tamam' ? 'sim' : deneme.durum === 'hata' ? 'hata' : 'yerel';
  const oneriListesi = deneme.modeller.length ? deneme.modeller : s.oneriler;

  return (
    <li className="saglayici">
      <div className="saglayici-ust">
        <h2 id={`${kok}-ad`}>{s.ad} <span className="soluk-yazi">{s.sirket}</span></h2>
        <span className={`rozet ${durumSinif}`}>{durumYazi}</span>
        <label className="saglayici-secim">
          <input type="radio" name="varsayilan-saglayici" checked={secili} disabled={!kayitli} onChange={onSec} />
          Varsayılan
        </label>
      </div>

      <div className="saglayici-alanlar">
        <div>
          <label htmlFor={`${kok}-anahtar`}>API anahtarı</label>
          <div className="satir">
            <input
              id={`${kok}-anahtar`}
              type={goster ? 'text' : 'password'}
              value={ayar.anahtar}
              onChange={(e) => { onDegis({ anahtar: e.target.value.trim() }); setDeneme({ durum: 'yok', mesaj: '', modeller: [] }); }}
              placeholder={s.anahtarOrnek}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="button" className="dugme ikincil" onClick={() => setGoster((g) => !g)} aria-pressed={goster}>
              {goster ? 'Gizle' : 'Göster'}
            </button>
          </div>
          <details className="anahtar-tarifi">
            <summary>Anahtarın yok mu? Nasıl alınır?</summary>
            <ol>
              <li>
                <a href={s.anahtarAdresi} target="_blank" rel="noreferrer">{s.anahtarAdresi.replace(/^https:\/\//, '')}</a>: {s.anahtarAdimlari[0]}
              </li>
              {s.anahtarAdimlari.slice(1).map((a) => <li key={a}>{a}</li>)}
            </ol>
            <p className="soluk-yazi">{s.anahtarNotu}</p>
          </details>
        </div>
        <div>
          <label htmlFor={`${kok}-model`}>Model</label>
          <input id={`${kok}-model`} list={`${kok}-modeller`} value={ayar.model} onChange={(e) => onDegis({ model: e.target.value.trim() })} spellCheck={false} />
          <datalist id={`${kok}-modeller`}>
            {oneriListesi.map((m) => <option key={m} value={m} />)}
          </datalist>
          <p className="soluk-yazi">"Anahtarı dene" bu anahtarla kullanabileceğin modelleri listeler.</p>
        </div>
      </div>

      <div className="satir">
        <button type="button" className="dugme" onClick={dene} disabled={!kayitli || deneme.durum === 'deniyor'}>
          {deneme.durum === 'deniyor' ? 'Deneniyor…' : 'Anahtarı dene'}
        </button>
        {kayitli && (
          <button type="button" className="dugme bag" onClick={() => { onDegis({ anahtar: '' }); setDeneme({ durum: 'yok', mesaj: '', modeller: [] }); bildir(`${s.ad} anahtarı silindi`); }}>
            Anahtarı sil
          </button>
        )}
      </div>
      <p role="status" className={deneme.durum === 'hata' ? 'kutu hata' : deneme.durum === 'tamam' ? 'kutu basari' : 'gizli'}>{deneme.mesaj}</p>
    </li>
  );
}

export default function YapayZeka() {
  const [ayar, setAyar] = useState(ayarOku);

  function kaydet(yeni) {
    // Varsayılan servisin anahtarı silindiyse anahtarı olan ilk servise geç.
    if (!yeni[yeni.secili]?.anahtar) {
      const ilk = Object.keys(SAGLAYICILAR).find((id) => yeni[id].anahtar);
      if (ilk) yeni = { ...yeni, secili: ilk };
    }
    setAyar(yeni);
    if (!ayarYaz(yeni)) bildir('Ayar kaydedilemedi: tarayıcı depolaması kapalı', 'hata');
  }

  return (
    <div className="sayfa dar-sayfa">
      <h1>Yapay zekâ</h1>
      <p className="buyuk-yazi">
        Bir servisin API anahtarını yapıştır. Sonra ana sayfada "Yapay zekâya anlat" ile fikrini yaz: parçaları, kabloları, kodu ve simülasyonu yapay zekâ kurar.
      </p>
      <div className="kutu bilgi">
        <strong>Anahtarın bu tarayıcıda kalır.</strong> Yalnız bu bilgisayarda saklanır ve istekler doğrudan seçtiğin servise gider.
        Başka bir sunucuya, dosyaya ya da depoya yazılmaz. Kullanım ücretini servis senin hesabından alır.
      </div>

      <ul className="saglayici-listesi">
        {Object.keys(SAGLAYICILAR).map((id) => (
          <SaglayiciSatiri
            key={id}
            id={id}
            ayar={ayar[id]}
            secili={ayar.secili === id}
            onSec={() => kaydet({ ...ayar, secili: id })}
            onDegis={(alan) => kaydet({ ...ayar, [id]: { ...ayar[id], ...alan } })}
          />
        ))}
      </ul>

      <p><a className="dugme" href="#/">Ana sayfaya dön ve fikrini anlat</a></p>
    </div>
  );
}
