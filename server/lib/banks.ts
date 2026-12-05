/** Fişin altındaki banka adını tek biçime getirir (raporlarda aynı banka tek satırda toplansın) */
// Katılım bankaları önce: "Ziraat Katılım" Ziraat Bankası sanılmasın
const BANKS: [string, RegExp][] = [
  ['Türkiye Finans', /T[ÜU]RK[İI]YE F[İI]NANS/],
  ['Vakıf Katılım', /VAKIF KATILIM/],
  ['Ziraat Katılım', /Z[İI]RAAT KATILIM/],
  ['Emlak Katılım', /EMLAK KATILIM/],
  ['Garanti BBVA', /GARANT[İI]|BBVA|BONUS ?CARD/],
  ['İş Bankası', /[İI][SŞ] ?BANK|T\.? ?[İI][SŞ] |^T[İI]B$|MAX[İI]MUM/],
  ['Ziraat Bankası', /Z[İI]RAAT|BANKKART/],
  ['Yapı Kredi', /YAPI ?KRED[İI]|^YKB$|WORLD ?CARD/],
  ['Akbank', /AKBANK|AXESS|W[İI]NGS/],
  ['QNB', /QNB|F[İI]NANSBANK|CARDF[İI]NANS/],
  ['Halkbank', /HALK ?BANK|PARAF/],
  ['VakıfBank', /VAKIF ?BANK|VAKIFLAR|^VB$/],
  ['Denizbank', /DEN[İI]Z ?BANK/],
  ['TEB', /\bTEB\b|TÜRK EKONOM[İI]|TURK EKONOM[İI]/],
  ['ING', /\bING\b/],
  ['Kuveyt Türk', /KUVEYT/],
  ['Albaraka', /ALBARAKA/],
  ['Şekerbank', /[SŞ]EKERBANK/],
  ['Odeabank', /ODEA/],
  ['Enpara', /ENPARA/],
  ['Fibabanka', /F[İI]BA/],
  ['HSBC', /HSBC/],
  ['Burgan Bank', /BURGAN/],
  ['Anadolubank', /ANADOLU ?BANK/],
  ['Papara', /PAPARA/],
];

export function normalizeBank(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.trim();
  if (!s) return null;
  // "yapi" → "YAPİ" olmasın: İ'yi I'ya indir (kalıplar ikisini de kabul eder)
  const up = s.toLocaleUpperCase('tr').replace(/İ/g, 'I');
  for (const [name, re] of BANKS) {
    if (re.test(up)) return name;
  }
  return s.slice(0, 80);
}
