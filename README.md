# SCE FİŞ — Tara. Topla. Raporla.

**SCE INNOVATION** dijital fiş toplama platformu. Personel fişi telefonla tarar; uygulama fişi cihazda anında okur (OCR + e-Arşiv QR), sunucuda **yapay zekâ (Claude)** fotoğrafı yeniden okuyup eksik/yanlış alanları düzeltir ve şüpheli fişleri işaretler. Yönetici tüm şubelerin fişlerini web panelinden onaylar ve tek Excel dosyasında (muhasebe sayfası dahil) indirir.

**1.4.0 ile gelenler**
- **Yapay zekâ okuması:** fiş, fatura ve banka slibi; eksik tutar, plaka, yakıt türü, fişin altındaki **banka adı / kart son 4 hane / onay kodu**. Personelin elle düzelttiği alan değiştirilmez, fark yöneticiye uyarı olur.
- **Şüpheli fiş uyarıları:** yapay zekâ–kayıt farkı, litre × fiyat tutarsızlığı, aynı plakaya 6 saatte ikinci dolum, yüksek litre, litre fiyatı sapması, KDV/tarih hataları. Panelde "Şüpheli" filtresi; yüksek önemli uyarılı fiş "Kontrol bekliyor"a düşer.
- **Araçlar** sayfası (plaka bazında yakıt) ve **Muhasebe / Araç Özeti / Banka Slipleri / Şüpheli Fişler** Excel sayfaları.
- **Günlük özet e-postası** (Vercel Cron, her akşam 20:00) şirket yöneticisine.
- Gerçek SCE logosu (web, favicon, uygulama, simge, kılavuz).

📘 **Kullanım kılavuzu (PDF):** [docs/SCE-FIS-Kullanim-Kilavuzu.pdf](docs/SCE-FIS-Kullanim-Kilavuzu.pdf)

```
┌───────────────────────┐  HTTPS/JSON  ┌──────────────────────────────┐  SQL  ┌───────────────┐
│ Android uygulaması    │ ───────────▶ │ Next.js (Vercel)             │ ────▶ │ Neon Postgres │
│ Flutter · APK         │              │ • Tanıtım sitesi + APK indir │       │ fişler + foto │
│ ML Kit OCR (cihazda)  │ ◀── Excel ── │ • Web yönetim paneli         │       └───────────────┘
│ QR · çevrimdışı kuyruk│              │ • API                        │
└───────────────────────┘              └──────────────────────────────┘
```

| Klasör | İçerik |
|---|---|
| `server/` | Web sitesi, yönetim paneli ve API (Vercel'e deploy edilir) |
| `server/public/sce-fis.apk` | Sitedeki "Uygulamayı indir" butonunun verdiği APK |
| `server/db/schema.sql` | Veritabanı şeması (tekrar çalıştırılabilir) |
| `mobile/` | Flutter uygulaması (`lib/`, `test/`, `pubspec.yaml`; Android dosyaları derlemede üretilir) |
| `docs/` | Kullanım kılavuzu (PDF + kaynak HTML) |
| `ci/` | Android ayar yaması, R8 kuralları |
| `keys/` | **Gizli.** APK imza anahtarı. Git'e girmez, mutlaka yedekleyin |

---

## Web adresleri

| Adres | Ne var |
|---|---|
| `/` | Tanıtım sitesi, paketler, **Uygulamayı indir** |
| `/kayit` | İşletme kaydı (ücretsiz) |
| `/giris` | Panele giriş ("Beni hatırla" + "Şifremi unuttum") |
| `/panel` | Genel bakış, Fişler, Excel raporları, İstasyonlar, Kullanıcılar, Üyelik paketi, Profil |
| `/panel/yonetim` | **SCE Yönetim** (yalnızca süper yönetici): Şirketler ve paketler, Teklif talepleri, Tüm üyeler, Gelir ve gider, Şifre talepleri |
| `/sifremi-unuttum`, `/sifre-yenile` | E-postayla şifre yenileme |

---

## Yayına alma (bir kerelik)

### 1) Neon (veritabanı): hazır
Şema kurulu, `SCE INNOVATION` şirketi ve süper yönetici hesabı açık. Şema değişirse:
```bash
cd server
npm install
npm run db:migrate          # server/.env.local içindeki DATABASE_URL'e uygular
```

### 2) Vercel (site + panel + API)
1. [vercel.com](https://vercel.com) → **Add New → Project** → `scefis` deposunu seçin.
2. **Project Name:** `scefis` → adres `https://scefis.vercel.app` olur (APK bu adresle derlendi).
3. **Root Directory: `server`** (önemli).
4. **Environment Variables:**
   - `DATABASE_URL` → Neon bağlantı adresi (`server/.env.local` içindeki)
   - `JWT_SECRET` → `server/.env.local` içindeki değer (değişirse herkesin oturumu düşer)
   - `RESEND_API_KEY` → Resend anahtarı (şifre yenileme e-postaları ve SCE bildirimleri)
   - `RESEND_FROM` → `SCE FİŞ <noreply@scegrup.com>` (scegrup.com Resend'de doğrulanmış)
   - `APP_URL` → `https://scefis.vercel.app` (e-postadaki bağlantılar bu adrese gider)
   - (isteğe bağlı) `APK_VERSION` → sitede gösterilen sürüm, ör. `1.4.0`
   - `ANTHROPIC_API_KEY` → yapay zekâ okuması (Claude). Yoksa okuma atlanır; telefon okuması ve uyarılar yine çalışır. Fiş fotoğrafları okunmak üzere Anthropic'e gönderilir (KVKK aydınlatma metnine eklenmeli)
   - `CRON_SECRET` → günlük özet e-postası (`/api/cron/daily`, `vercel.json` ile her gün 17:00 UTC) için rastgele bir değer
   - (isteğe bağlı) `SCE_NOTIFY_EMAIL` → bildirimlerin gideceği adres (varsayılan `sce@scegrup.com`)
5. **Settings → Deployment Protection → Vercel Authentication: Disabled.** Açık kalırsa ziyaretçiler siteyi göremez.
6. **Deploy.** Kontrol: `https://scefis.vercel.app/api/health` → `{"ok":true}`. Ayar eksikse burada hangi değişkenin eksik olduğu yazar.

Kendi alan adınızı (ör. `scefis.com`) Vercel → **Settings → Domains** ile bağlayabilirsiniz. Uygulamada **Sunucu ayarı**ndan adres değiştirilebilir; kalıcı olması için APK yeni adresle yeniden derlenir.

### 3) APK (doğrudan dağıtım, Play Store yok)
- Özel alan adı: **https://scegrup.online** (Natro DNS → Vercel). `scefis.vercel.app` de çalışmaya devam eder; APK bu adresle derlendiği için kaldırılmamalıdır.
- Site APK'yı kendisi sunar: `https://scefis.vercel.app/sce-fis.apk`.
- Yeni sürüm çıkarmak için:
  ```bash
  cd mobile
  flutter build apk --release --split-per-abi --target-platform android-arm64 \
    --dart-define=API_URL=https://scefis.vercel.app --dart-define=APP_VERSION=1.4.0 \
    --build-name 1.4.0 --build-number 5
  ```
  Çıkan `app-arm64-v8a-release.apk` dosyasını `server/public/sce-fis.apk` üzerine kopyalayın, commit + push. Vercel otomatik yayınlar.
- **İmza anahtarı (`keys/sce-fis.keystore`) hep aynı olmalı.** Anahtar değişirse telefonlar güncellemeyi kuramaz.
- GitHub Actions ile otomatik derleme için: Settings → Secrets → `ANDROID_KEYSTORE_BASE64` = `keys/ANDROID_KEYSTORE_BASE64.txt` içeriği; Variables → `API_URL`.

---

## Üyelik sistemi

- **İşletme kendisi kaydolur** (`/kayit`): şirket, yönetici hesabı ve ilk istasyon açılır; paket **Ücretsiz** başlar.
- **Ya da SCE ekler:** Panel → SCE Yönetim → Şirketler ve paketler → **Yeni şirket**. Giriş bilgileri tek tıkla kopyalanır.
- **Paketler** (Ücretsiz, Başlangıç, Zincir, Kurumsal, Özel): yalnızca süper yönetici atar. Bitiş tarihi, not ve isteğe bağlı ödeme tutarı girilir; tutar gelir defterine işlenir. Lansman döneminde herkes ücretsiz kullanır, limitler henüz uygulanmaz.
- **Şifre sıfırlama:** "Şifremi unuttum" (web ve uygulama) → kullanıcının e-postasına **1 saat geçerli, tek kullanımlık** bağlantı gider (Resend, `noreply@scegrup.com`). E-posta gönderilemezse talep **Şifre talepleri** ekranına düşer ve sce@scegrup.com'a bildirilir. Şirket yöneticisi kendi personelinin şifresini **Kullanıcılar** ekranından da değiştirebilir.
- **Teklif formu + WhatsApp balonu:** sitedeki form **Teklif talepleri** ekranına düşer (durum: yeni / görüşüldü / müşteri oldu / olumsuz).
- **sce@scegrup.com'a gelen bildirimler:** yeni teklif, yeni işletme kaydı, e-postayla çözülemeyen şifre talebi.
- **Gelir ve gider:** aylık grafik, net kâr, MRR (aktif ücretli paketlerin aylık toplamı).

## Roller

| Rol | Görür | Yapar |
|---|---|---|
| SCE süper yönetici | Tüm şirketler | Paket atar, şirket açar/siler, üye siler, şifre sıfırlar, gelir-gider tutar |
| Şirket yöneticisi | Şirketin tüm istasyonları | İstasyon ve kullanıcı yönetir (şifre değiştirir, siler), onaylar, rapor alır |
| Bölge yöneticisi | Atandığı istasyonlar | Onay, düzeltme, rapor |
| İstasyon müdürü | Atandığı istasyon(lar) | Onay, düzeltme, rapor |
| Personel | Kendi fişleri | Fiş tarar, sepette toplar, onaya gönderir; onaydan önce kendi fişini düzeltir |

Yetkiler sunucuda kontrol edilir. Bir şirket başka bir şirketin verisini hiçbir şekilde göremez.

## Kullanım akışı (özet)

1. Yönetici web panelinden istasyonları ve personeli ekler.
2. Personel APK'yı kurar, giriş yapar ("Beni hatırla" ile bir daha şifre sormaz) → **FİŞ TARA** → bilgiler otomatik dolar → kontrol → kaydet.
   - **Seri tarama + toplama sepeti:** "Sepete ekle · sıradaki fiş" → fiş telefona yazılır, kamera hemen yeniden açılır; yükleme arka planda yapılır. Fişler **sepette** (taslak) birikir: personel toplamı görür, **Onaya gönder** demeden yöneticiye gitmez, raporlara girmez. Karıştıysa **Sıfırla** ile sepet boşaltılır.
   - **Toplam tutar okuma puanlamalıdır:** GENEL TOPLAM / ÖDENECEK / TOPLAM / TUTAR / KART / NAKİT adayları; aynı tutarın birden çok satırda geçmesi, KDV oranıyla (%1–%20) uyum, akaryakıtta litre × birim fiyat ve nakit − para üstü ile doğrulanır. Ara toplam, indirim, oran (%20,00) ve kart numarası elenir.
   - Eğik çekilmiş fotoğraf düzeltilir; OCR'ın rakam karıştırmaları (O/0, I/1, "T0PLAM") otomatik ayıklanır.
   - QR okuma ve çevrimdışı kuyruk desteklenir.
3. Aynı fotoğraf ikinci kez yüklenemez; aynı fiş no + tutar farklı fotoğrafla gelirse **Kontrol bekliyor** olarak yöneticiye düşer.
4. Müdür/yönetici onaylar, reddeder, düzeltir veya (onaylanmamışsa) siler; tüm işlemler kayıt altına alınır.
5. **Silme:** şirket yöneticisi personelini siler / şifresini değiştirir; SCE süper yöneticisi üye ve şirket siler (şirket adını yazarak onay). Fişi olan kullanıcı silinince fişleri muhasebe kaydı olarak adıyla korunur, e-postası serbest kalır.
6. **Excel raporları:** tarih + istasyon + tür seç → indir (Tüm Fişler, Akaryakıt, Giderler, İstasyon/Personel/Günlük özet).

Ayrıntılı, ekran ekran anlatım için [PDF kılavuza](docs/SCE-FIS-Kullanim-Kilavuzu.pdf) bakın.

---

## Geliştirme

```bash
# Sunucu: yerelde Neon gerekmez (gömülü Postgres)
cd server
npm install
export DATABASE_URL=pglite://./.pglite        # .env.local'daki Neon adresini ezer
npm run db:migrate
npm run create-company -- --company "Test" --name "Test" --email a@test.com --password Sifre1234 --super
npm run build
AI_MOCK=1 CRON_SECRET=test-cron MAIL_OUTBOX_FILE=./outbox.jsonl npm start   # http://localhost:3000
BASE_URL=http://localhost:3000 ADMIN_EMAIL=a@test.com ADMIN_PASSWORD=Sifre1234 MAIL_OUTBOX_FILE=./outbox.jsonl AI_MOCK=1 CRON_SECRET=test-cron npm run test:e2e   # 169 test
# AI_MOCK=1: yapay zekâ çağrılmaz; test fotoğraflarına gömülü "AIMOCK{...}ENDMOCK" sonucu kullanılır

# Mobil
cd mobile
flutter create --platforms=android --org com.sceinnovation --project-name sce_fis .
bash ../ci/patch-android.sh
flutter run --dart-define=API_URL=http://BILGISAYAR_IP:3000
flutter test
```
Android derlemesi **JDK 21** ister. Proje yolunda Türkçe karakter varsa (ör. `Masaüstü`) Gradle sorun çıkarabilir; ASCII bir klasörde derleyin.

## API (özet)

| Uç | Açıklama |
|---|---|
| `POST /api/auth/login` · `register` · `forgot` | Giriş, işletme kaydı, şifre talebi |
| `GET /api/me` · `POST /api/me/password` | Oturum bilgisi, şifre değiştirme |
| `GET/POST /api/stations` · `PATCH /api/stations/:id` | İstasyonlar |
| `GET/POST /api/users` · `PATCH /api/users/:id` | Kullanıcılar |
| `GET/POST /api/receipts` · `GET/PATCH/DELETE /api/receipts/:id` · `/image` | Fişler (idempotent yükleme, mükerrer kontrolü; `?flagged=1`, `doc_kind`, `plate` filtreleri) |
| `POST /api/receipts/:id/ai` | Yapay zekâ ile yeniden okuma |
| `GET/POST/DELETE /api/receipts/batch` | Toplama sepeti |
| `GET /api/reports/vehicles` | Plaka bazında yakıt raporu |
| `GET /api/cron/daily` | Günlük özet e-postası (Bearer `CRON_SECRET`) |
| `GET /api/stats` · `/api/stats/daily` | Özetler |
| `POST /api/exports` | Excel (10 dk geçerli indirme bağlantısı) |
| `/api/admin/*` | Şirketler, üyeler, gelir-gider, şifre talepleri (süper yönetici) |

## Sınırlar ve sonraki adımlar
- Fotoğraflar Neon'da (~150 KB/fiş; ücretsiz katmanda ~3.000 fiş). Hacim büyüyünce Vercel Blob / Cloudflare R2'ye taşınmalı.
- Şifre sıfırlama e-postası otomatik gitmiyor; talep panele düşer, SCE yeni şifre verir. (Sonra: e-posta servisi.)
- Paket limitleri bilgi amaçlı; ödeme altyapısı (iyzico/PayTR) sonraki adım.
- iOS için Apple Developer hesabı + macOS gerekir; kod hazır.
- SCE Fiş fişlerin dijital arşivi ve raporudur; resmi e-belgelerin yerine geçmez. Plaka/VKN için KVKK aydınlatma metni hazırlanmalı.
