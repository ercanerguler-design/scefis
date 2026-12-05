import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

/**
 * Fiş / fatura / banka slibi fotoğrafını yapay zekâ (Claude) ile okur.
 * Telefonun OCR'ı anında ön doldurma yapar; bu okuma sunucuda arka planda çalışır ve
 * fişin düzeninden bağımsız olarak tüm alanları bir insan gibi okur.
 *
 * Ortam değişkenleri:
 *   ANTHROPIC_API_KEY  — yoksa okuma atlanır (ai_status = skipped)
 *   AI_MOCK=1          — yalnızca test: fotoğrafın içine gömülü "AIMOCK{...}" JSON'unu sonuç sayar
 */

export const AI_MODEL = 'claude-opus-5-5';

const num = z.number().nullable();
const str = z.string().nullable();

export const AiReceiptSchema = z.object({
  doc_kind: z.enum(['receipt', 'invoice', 'slip', 'other']).describe(
    'receipt: yazar kasa (ÖKC) fişi veya akaryakıt fişi; invoice: fatura / e-Arşiv / e-Fatura; slip: yalnızca banka POS slibi; other: fiş değil',
  ),
  vendor_name: str.describe('Satıcı işletmenin unvanı (fişin üstündeki ad)'),
  vendor_tax_number: str.describe('Satıcının VKN (10 hane) veya TCKN (11 hane); yalnızca rakam'),
  receipt_number: str.describe('Fiş no / belge no / fatura no (ör. 0045, GIB2026000000123)'),
  date: str.describe('Belge tarihi, YYYY-MM-DD'),
  time: str.describe('Belge saati, HH:MM (24 saat)'),
  total: num.describe('Ödenecek genel toplam (KDV dahil), TL'),
  tax_total: num.describe('Toplam KDV tutarı, TL (TOPKDV / Hesaplanan KDV toplamı)'),
  payment_method: z.enum(['cash', 'card', 'mixed', 'unknown']),
  bank_name: str.describe('Fişin ALT kısmındaki POS / banka bölümünde yazan bankanın adı (ör. Garanti BBVA, İş Bankası, Ziraat Bankası, Yapı Kredi, Akbank, QNB, Halkbank, VakıfBank, Denizbank, TEB, ING, Kuveyt Türk)'),
  card_last4: str.describe('Kart numarasının görünen son 4 hanesi'),
  approval_code: str.describe('Provizyon / onay kodu (slipte ONAY KODU, PROV NO)'),
  is_fuel: z.boolean().describe('Akaryakıt / LPG / AdBlue satışı mı'),
  fuel_type: z.enum(['Motorin', 'Benzin', 'LPG', 'AdBlue', 'Diğer']).nullable(),
  liters: num.describe('Akaryakıt miktarı, litre'),
  unit_price: num.describe('Litre birim fiyatı, TL'),
  vehicle_plate: str.describe('Türk plakası, boşluklu biçimde: "06 ABC 123"'),
  confidence: z.enum(['high', 'medium', 'low']).describe('Genel okuma güveni; fotoğraf bulanık/kesik ise low'),
  unreadable: z.array(z.string()).describe('Fotoğrafta olduğu halde okunamayan alanların adları'),
  note: str.describe('Kısa Türkçe not: ör. "fişin alt kısmı kesik", "iki ayrı fiş var"'),
});
export type AiReceipt = z.infer<typeof AiReceiptSchema>;

const SYSTEM = `Sen Türkiye'deki muhasebe belgelerini okuyan titiz bir uzmansın. Sana bir fotoğraf gelecek:
yazar kasa (ÖKC) fişi, akaryakıt istasyonu fişi, banka POS slibi, fatura / e-Arşiv faturası ya da bunların bir arada olduğu bir kâğıt.

Kurallar:
- Yalnızca fotoğrafta gerçekten yazanı yaz. Göremediğin, kesik ya da okunamayan alan için null ver ve adını "unreadable" listesine ekle. Asla tahmin etme, uydurma.
- Tutarlar: Türk biçimi "1.250,50" = 1250.50. Fişlerde tutarlar çoğu zaman "*" ile başlar ("*2.486,00"). Sayıları nokta ondalıklı JSON sayısı olarak ver.
- Genel toplam: "GENEL TOPLAM", "TOPLAM", "ÖDENECEK TUTAR", "VERGİLER DAHİL TOPLAM TUTAR" satırındaki KDV dahil tutardır. ARA TOPLAM, MATRAH, İNDİRİM, KDV, PARA ÜSTÜ ya da nakit olarak verilen para genel toplam değildir. Nakit ödemede verilen para ve para üstü yazıyorsa genel toplam = verilen − para üstü.
- KDV: "TOPKDV", "TOPLAM KDV", "HESAPLANAN KDV". Birden fazla oran (%1, %10, %20) varsa KDV tutarlarının toplamını ver.
- Akaryakıt: "MOTORİN", "EURODIESEL", "V/MAX DIESEL", "ULTRA FORCE", "EVO DİZEL", "OPTIMUM DİZEL", "PRIMO" → Motorin; "KURŞUNSUZ 95", "BENZİN", "V/MAX KURŞUNSUZ" → Benzin; "LPG", "OTOGAZ", "AUTOGAS" → LPG. Litre ve birim fiyat çoğu zaman "45,200 LT X 55,000" biçimindedir. Litre × birim fiyat genel toplamı tutmalı; tutmuyorsa rakamları fotoğraftan tekrar kontrol et.
- Plaka: Türk plakası il kodu (01–81) + 1–3 harf + 2–4 rakam ("06 ABC 123", "34 A 1234"). "PLAKA", "ARAÇ", "PLK" etiketinin yanında olur. Etiket yoksa ve fişte açıkça bir plaka basılıysa onu ver; telefon numarası, fiş no, VKN gibi sayıları plaka sanma.
- Fişin altındaki banka bilgisi (ÇOK ÖNEMLİ): Türkiye'de yazar kasa ve akaryakıt fişlerinin üst kısmında işyeri (satıcı) bilgileri, ALT kısmında ise kartla ödendiyse POS / banka bölümü basılıdır. Bu bölümde bankanın adı (ör. "GARANTİ BBVA", "T. İŞ BANKASI", "ZİRAAT BANKASI", "YAPI KREDİ", "AKBANK", "QNB", "HALKBANK", "VAKIFBANK", "DENİZBANK", "TEB", "ING", "KUVEYT TÜRK", "ALBARAKA", "ŞEKERBANK", "ODEABANK", "ENPARA"), maskelenmiş kart no ("**** **** **** 1234", "5440 **** **** 1234"), "ONAY KODU" / "PROV. NO" / "AUTH", "TERMİNAL NO", "İŞYERİ NO", "BATCH", "STAN" bulunur. Fişin altını mutlaka satır satır oku: banka adını bank_name'e, kartın son 4 hanesini card_last4'e, onay/provizyon kodunu approval_code'a yaz ve payment_method = card ver. Banka adını logodan/kısaltmadan tanıyabiliyorsan resmi adıyla yaz ("TİB" → "İş Bankası", "YKB" → "Yapı Kredi", "VB" → "VakıfBank"). Banka adı yazmıyorsa null ver, tahmin etme. Üstteki işyeri unvanını banka adıyla karıştırma.
- Belge türü: Üstte işyeri bilgisi + ürün satırları + altta banka bölümü olan kâğıt doc_kind "receipt"tir. Yalnızca banka POS slibi (ürün satırı yok, sadece SATIŞ tutarı ve kart bilgisi) ise "slip"tir; tutarı "total"a yazılır.
- Ödeme: KREDİ KARTI / BANKA KARTI / POS / kart bilgisi → card; NAKİT → cash; ikisi birden → mixed.
- Tarih: Türk biçimi gün.ay.yıl ("05.11.26" = 2026-11-05). Saat ile tarihi karıştırma.
- Fatura: satıcı unvanı ve VKN faturayı kesen firmanınkidir (alıcınınki değil). Fatura no "GIB2026..." veya "ABC2026..." biçimindedir. Genel toplam "Ödenecek Tutar" satırıdır.
- Bir fotoğrafta birden fazla ayrı fiş varsa en net olanı oku ve "note" alanına yaz.`;

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 55_000 }));

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY) || process.env.AI_MOCK === '1';
}

/** Test: fotoğraf baytlarının içine gömülü sonucu döndürür */
function mockRead(image: Buffer): AiReceipt {
  const s = image.toString('latin1');
  const i = s.indexOf('AIMOCK');
  if (i < 0) throw new Error('AI_MOCK: fotoğrafta AIMOCK işareti yok');
  const end = s.indexOf('ENDMOCK', i);
  const json = Buffer.from(s.slice(i + 6, end), 'latin1').toString('utf8');
  if (json === 'ERROR') throw new Error('AI_MOCK: yapay hata');
  return AiReceiptSchema.parse(JSON.parse(json));
}

export async function readWithAi(image: Buffer, mediaType: 'image/jpeg' | 'image/png'): Promise<AiReceipt> {
  if (process.env.AI_MOCK === '1') return mockRead(image);
  const res = await anthropic().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'high', format: betaZodOutputFormat(AiReceiptSchema) },
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: image.toString('base64') } },
          { type: 'text', text: 'Bu belgeyi oku ve alanları doldur.' },
        ],
      },
    ],
  });
  if (res.stop_reason === 'refusal') throw new Error('Yapay zekâ bu belgeyi okumayı reddetti');
  if (res.stop_reason === 'max_tokens') throw new Error('Yapay zekâ yanıtı yarıda kesildi');
  if (!res.parsed_output) throw new Error('Yapay zekâ yanıtı okunamadı');
  return res.parsed_output;
}
