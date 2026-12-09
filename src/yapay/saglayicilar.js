// Yapay zekâ servisleri: Claude, Gemini, GPT.
// İstekler tarayıcıdan doğrudan servise gider. Anahtar yalnız bu tarayıcıda saklanır (localStorage: ky.yapay);
// depoya, dosyaya ya da başka bir sunucuya gitmez.
import Anthropic from '@anthropic-ai/sdk';

export const SAGLAYICILAR = {
  claude: {
    ad: 'Claude',
    sirket: 'Anthropic',
    anahtarAdresi: 'https://console.anthropic.com/settings/keys',
    anahtarOrnek: 'sk-ant-…',
    anahtarAdimlari: ["Anthropic Console'a gir (Google ya da e-postayla).","Settings → API Keys → Create Key düğmesine bas.","sk-ant- ile başlayan anahtarı kopyala ve buraya yapıştır."],
    anahtarNotu: "Ücretli: kullanmadan önce Console'da kredi yüklemek gerekir.",
    varsayilanModel: 'claude-opus-5-5',
    oneriler: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
  },
  gemini: {
    ad: 'Gemini',
    sirket: 'Google',
    anahtarAdresi: 'https://aistudio.google.com/api-keys',
    anahtarOrnek: 'AQ.… ya da AIza…',
    anahtarAdimlari: ["Google AI Studio'yu aç, Google hesabınla giriş yap.","Create API key (API anahtarı oluştur) düğmesine bas.","AQ. ya da AIza ile başlayan anahtarı kopyala ve buraya yapıştır."],
    anahtarNotu: "Ücretsiz katmanı var; ödeme bilgisi gerekmez. En kolay seçenek bu.",
    // Lite bir turu ~6 sn'de bitirir; flash sık sık "çok yoğun" (503) döner.
    varsayilanModel: 'gemini-flash-lite-latest',
    oneriler: ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-pro-latest'],
  },
  openai: {
    ad: 'GPT',
    sirket: 'OpenAI',
    anahtarAdresi: 'https://platform.openai.com/api-keys',
    anahtarOrnek: 'sk-…',
    anahtarAdimlari: ["OpenAI Platform'a gir.","API keys → Create new secret key düğmesine bas.","sk- ile başlayan anahtarı kopyala ve buraya yapıştır (bir daha gösterilmez)."],
    anahtarNotu: "Ücretli: kullanmadan önce hesaba kredi yüklemek gerekir.",
    varsayilanModel: 'gpt-5',
    oneriler: ['gpt-5', 'gpt-5-mini'],
  },
};

// ---------- Ayarlar ----------
const ANAHTAR = 'ky.yapay';

export function ayarOku() {
  let kayit = {};
  try {
    kayit = JSON.parse(localStorage.getItem(ANAHTAR)) || {};
  } catch {
    kayit = {};
  }
  const ayar = { secili: kayit.secili || 'claude' };
  for (const [id, s] of Object.entries(SAGLAYICILAR)) {
    ayar[id] = { anahtar: kayit[id]?.anahtar || '', model: kayit[id]?.model || s.varsayilanModel };
  }
  return ayar;
}

export function ayarYaz(ayar) {
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(ayar));
    return true;
  } catch {
    return false;
  }
}

// Anahtarı girilmiş servisler; seçili olan başta.
export function hazirSaglayicilar(ayar = ayarOku()) {
  const hazir = Object.keys(SAGLAYICILAR).filter((id) => ayar[id].anahtar);
  return hazir.sort((a, b) => (a === ayar.secili ? -1 : b === ayar.secili ? 1 : 0));
}

// ---------- Hata ----------
export class YapayHata extends Error {
  constructor(mesaj, durum) {
    super(mesaj);
    this.durum = durum;
  }
}

function durumHatasi(ad, durum, ayrinti) {
  // Gemini geçersiz anahtarda 400 döner.
  const anahtarSorunu = durum === 400 && /api key/i.test(ayrinti || '');
  if (durum === 400 && !anahtarSorunu) return new YapayHata(`${ad} isteği kabul etmedi: ${String(ayrinti || 'geçersiz istek').replace(/\.$/, '')}. Model adını kontrol et.`);
  if (durum === 401 || durum === 403 || anahtarSorunu) return new YapayHata(`${ad} anahtarı geçersiz ya da yetkisiz. Yapay zekâ ayarlarından anahtarı kontrol et.`);
  if (durum === 404) return new YapayHata(`${ad} bu modeli bulamadı. Ayarlardan başka model seç.`);
  if (durum === 503) return new YapayHata(`${ad} şu an çok yoğun. Biraz sonra yeniden dene ya da başka model seç.`, 503);
  if (durum === 429) return new YapayHata(`${ad} kotası doldu ya da çok hızlı istek gitti. Biraz bekle ya da başka servis seç.`);
  return new YapayHata(`${ad} hata verdi (HTTP ${durum})${ayrinti ? `: ${ayrinti}` : ''}.`);
}

async function jsonIstek(ad, adres, secenekler) {
  let yanit;
  try {
    yanit = await fetch(adres, secenekler);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new YapayHata(`${ad} servisine ulaşılamadı. İnternet bağlantını kontrol et.`);
  }
  const veri = await yanit.json().catch(() => ({}));
  if (!yanit.ok) throw durumHatasi(ad, yanit.status, veri?.error?.message);
  return veri;
}

// ---------- Claude ----------
// Thinking sürekli açık modellerde düşünme derinliğini effort ayarlar.
const EFFORT_MODELLERI = /^claude-(opus-5|sonnet-5|haiku-5|fable-5|mythos-5)/;
// Güvenlik sınıflandırıcısı isteği reddederse sunucu tarafında yedek modele geçen modeller.
const YEDEKLI_MODELLER = /^claude-(opus-5-5|opus-5$|sonnet-5-5|fable-5-[12])/;

function claudeIstemci(anahtar) {
  // Kullanıcının kendi anahtarı, kendi tarayıcısında: anahtar başka yere gitmez.
  return new Anthropic({ apiKey: anahtar, dangerouslyAllowBrowser: true, maxRetries: 1 });
}

function claudeHatasi(e) {
  if (e instanceof Anthropic.APIUserAbortError) return e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return durumHatasi('Claude', 401);
  if (e instanceof Anthropic.NotFoundError) return durumHatasi('Claude', 404);
  if (e instanceof Anthropic.RateLimitError) return durumHatasi('Claude', 429);
  if (e instanceof Anthropic.BadRequestError) return durumHatasi('Claude', 400, e.error?.error?.message || e.message);
  if (e instanceof Anthropic.APIConnectionError) return new YapayHata('Claude servisine ulaşılamadı. İnternet bağlantını kontrol et.');
  if (e instanceof Anthropic.APIError) return durumHatasi('Claude', e.status ?? 0, e.message);
  return e;
}

async function claudeSor({ anahtar, model, sistem, mesajlar, sinyal }) {
  const istemci = claudeIstemci(anahtar);
  const istek = {
    model,
    max_tokens: 32000,
    // Uzun ve değişmeyen sistem metni (kurallar + parça rehberi) önbelleğe alınır; düzeltme turları ucuzlar.
    system: [{ type: 'text', text: sistem, cache_control: { type: 'ephemeral' } }],
    messages: mesajlar.map((m) => ({ role: m.rol, content: m.metin })),
    ...(EFFORT_MODELLERI.test(model) ? { output_config: { effort: 'medium' } } : {}),
    ...(YEDEKLI_MODELLER.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
  };
  let mesaj;
  try {
    mesaj = await istemci.beta.messages.stream(istek, { signal: sinyal }).finalMessage();
  } catch (e) {
    throw claudeHatasi(e);
  }
  if (mesaj.stop_reason === 'refusal') throw new YapayHata('Claude bu isteği yanıtlamadı. İsteği farklı anlat.');
  if (mesaj.stop_reason === 'max_tokens') throw new YapayHata('Yanıt çok uzun olduğu için yarıda kesildi. Projeyi daha kısa anlat.');
  return mesaj.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

async function claudeModelleri(anahtar) {
  try {
    const liste = [];
    for await (const m of claudeIstemci(anahtar).models.list({ limit: 100 })) liste.push(m.id);
    return liste;
  } catch (e) {
    throw claudeHatasi(e);
  }
}

// ---------- Gemini ----------
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

// Seçilen model çok yoğunsa (503) istek bir kez hızlı lite modelle yinelenir.
const GEMINI_YEDEK = 'gemini-flash-lite-latest';

async function geminiSor(o) {
  try {
    return await geminiTekSor(o);
  } catch (e) {
    if (e?.durum !== 503 || o.model === GEMINI_YEDEK) throw e;
    return geminiTekSor({ ...o, model: GEMINI_YEDEK });
  }
}

async function geminiTekSor({ anahtar, model, sistem, mesajlar, sinyal }) {
  const veri = await jsonIstek('Gemini', `${GEMINI}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    signal: sinyal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': anahtar },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sistem }] },
      contents: mesajlar.map((m) => ({ role: m.rol === 'assistant' ? 'model' : 'user', parts: [{ text: m.metin }] })),
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32768 },
    }),
  });
  const aday = veri.candidates?.[0];
  if (!aday) throw new YapayHata(`Gemini yanıt vermedi${veri.promptFeedback?.blockReason ? ` (${veri.promptFeedback.blockReason})` : ''}. İsteği farklı anlat.`);
  if (aday.finishReason === 'MAX_TOKENS') throw new YapayHata('Yanıt çok uzun olduğu için yarıda kesildi. Projeyi daha kısa anlat.');
  return (aday.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
}

async function geminiModelleri(anahtar) {
  const veri = await jsonIstek('Gemini', `${GEMINI}/models?pageSize=1000`, { headers: { 'x-goog-api-key': anahtar } });
  return (veri.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && /^models\/gemini-/.test(m.name))
    .map((m) => m.name.replace(/^models\//, ''));
}

// ---------- OpenAI ----------
const OPENAI = 'https://api.openai.com/v1';

async function openaiSor({ anahtar, model, sistem, mesajlar, sinyal }) {
  const veri = await jsonIstek('OpenAI', `${OPENAI}/chat/completions`, {
    method: 'POST',
    signal: sinyal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anahtar}` },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: sistem }, ...mesajlar.map((m) => ({ role: m.rol, content: m.metin }))],
      response_format: { type: 'json_object' },
    }),
  });
  const secim = veri.choices?.[0];
  if (secim?.finish_reason === 'length') throw new YapayHata('Yanıt çok uzun olduğu için yarıda kesildi. Projeyi daha kısa anlat.');
  if (secim?.message?.refusal) throw new YapayHata('GPT bu isteği yanıtlamadı. İsteği farklı anlat.');
  return secim?.message?.content || '';
}

async function openaiModelleri(anahtar) {
  const veri = await jsonIstek('OpenAI', `${OPENAI}/models`, { headers: { Authorization: `Bearer ${anahtar}` } });
  return (veri.data || [])
    .map((m) => m.id)
    .filter((id) => /^(gpt-|o\d)/.test(id) && !/audio|realtime|image|tts|transcribe|search|embedding|instruct/.test(id))
    .sort()
    .reverse();
}

// ---------- Ortak giriş ----------
const SOR = { claude: claudeSor, gemini: geminiSor, openai: openaiSor };
const MODELLER = { claude: claudeModelleri, gemini: geminiModelleri, openai: openaiModelleri };

// mesajlar: [{ rol: 'user' | 'assistant', metin }]. Yanıtın metnini döndürür.
export function sor({ saglayici, ...gerisi }) {
  return SOR[saglayici](gerisi);
}

// Anahtarı dener ve kullanılabilir modelleri döndürür.
export function modelleriGetir(saglayici, anahtar) {
  return MODELLER[saglayici](anahtar);
}
