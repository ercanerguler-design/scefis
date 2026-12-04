# SCE FİŞ — Tara. Topla. Raporla.

**SCE INNOVATION** dijital fiş toplama platformu. Personel fişi telefonla tarar, sistem fişi cihazda okur (OCR + QR), doğru istasyona kaydeder; yönetici tüm şubelerin fişlerini tek Excel dosyasında indirir.

```
┌──────────────────────┐   HTTPS/JSON   ┌───────────────────────┐   SQL   ┌──────────────┐
│ Android uygulaması   │ ─────────────▶ │ Next.js API (Vercel)  │ ──────▶ │ Neon Postgres│
│ Flutter · APK        │                │ server/               │         │ fişler+foto  │
│ ML Kit OCR (cihazda) │ ◀── Excel ──── │ Excel (exceljs)       │         └──────────────┘
│ QR · çevrimdışı kuyruk│               └───────────────────────┘
└──────────────────────┘
        ▲ APK: GitHub Actions derler → GitHub Releases'tan indirilir
```

| Klasör | İçerik |
|---|---|
| `server/` | API + APK indirme sayfası (Vercel'e deploy edilir) |
| `server/db/schema.sql` | Veritabanı şeması (Neon) |
| `mobile/` | Flutter uygulaması (sadece `lib/`, `test/`, `pubspec.yaml`; Android dosyaları CI'da üretilir) |
| `.github/workflows/android-apk.yml` | Her push'ta APK derler ve yayınlar |
| `ci/` | Android ayar yaması, R8 kuralları |
| `keys/` | **Gizli.** APK imza anahtarı — git'e girmez, yedekleyin |

---

## Kurulum (bir kerelik, ~20 dk)

### 1) GitHub
1. GitHub'da **özel (private)** bir depo açın, örn. `sce-fis`.
2. Bu klasörü yükleyin:
   ```bash
   git init && git add . && git commit -m "SCE Fiş MVP"
   git branch -M main
   git remote add origin https://github.com/KULLANICI/sce-fis.git
   git push -u origin main
   ```
3. Depo → **Settings → Secrets and variables → Actions**:
   - **Secrets** → `ANDROID_KEYSTORE_BASE64` = `keys/ANDROID_KEYSTORE_BASE64.txt` dosyasının içeriği
     (Bu olmadan her derleme farklı imzalanır ve telefonlar güncellemeyi kuramaz.)
   - **Variables** → `API_URL` = Vercel adresiniz (3. adımdan sonra, örn. `https://sce-fis.vercel.app`)

### 2) Neon (veritabanı)
1. [neon.tech](https://neon.tech) → yeni proje (bölge: **Frankfurt / eu-central-1**).
2. **Connection string** → "Pooled connection" seçili olarak kopyalayın.
3. Şemayı kurun ve ilk müşteri şirketini oluşturun (bilgisayarınızda):
   ```bash
   cd server
   npm install
   # server/.env.local dosyası oluşturun (.env.example'a bakın): DATABASE_URL ve JWT_SECRET
   npm run db:migrate
   npm run create-company -- --company "Örnek Petrol A.Ş." --name "Ali Yılmaz" \
     --email ali@ornekpetrol.com --password "GucluSifre123" --station "Ankara Merkez" --code ANK01
   ```

### 3) Vercel (API)
1. [vercel.com](https://vercel.com) → **Add New → Project** → GitHub deposunu seçin.
2. **Root Directory: `server`** (önemli).
3. **Environment Variables**:
   - `DATABASE_URL` → Neon bağlantı adresi
   - `JWT_SECRET` → uzun rastgele metin: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
   - `APK_URL` → `https://github.com/KULLANICI/sce-fis/releases/latest/download/sce-fis.apk`
4. Deploy. Kontrol: `https://ADRESINIZ.vercel.app/api/health` → `{"ok":true}`
5. GitHub'da `API_URL` değişkenini bu adresle girin.

> Depo **private** ise GitHub Releases bağlantısı personelin telefonunda açılmaz (giriş ister). İki seçenek: (a) depo public olur (kodda gizli bilgi yok, anahtarlar `keys/` ve Vercel'de), ya da (b) APK'yı Actions → Artifacts'tan indirip WhatsApp/Drive ile dağıtırsınız.

### 4) APK
- GitHub → **Actions → Android APK → Run workflow** (veya `mobile/` altında değişiklik push'layın).
- ~8 dakika sonra **Releases** altında `sce-fis.apk` hazır olur.
- Personel Vercel ana sayfasındaki **"Android uygulamasını indir"** butonundan kurar.

---

## Kullanım akışı

1. **Şirket yöneticisi** uygulamaya girer → **Yönetim** sekmesi → istasyonları ve personeli ekler (e-posta + geçici şifre).
2. **Personel** giriş yapar → **FİŞ TARA** → fotoğraf → bilgiler otomatik dolar → kontrol eder → **Kaydı tamamla** ya da **Kaydet ve sıradaki fişi tara** (art arda toplu tarama).
   - Fişte e-Arşiv QR kodu varsa sağ üstteki QR butonuyla okutulur, alanlar QR'dan doldurulur.
   - İnternet yoksa fiş telefonda saklanır, bağlantı gelince otomatik gönderilir.
3. Aynı fotoğraf ikinci kez yüklenemez. Aynı fiş numarası + tutar farklı fotoğrafla gelirse **"Kontrol bekliyor"** olarak yöneticiye düşer.
4. **Müdür / yönetici** arşivden onaylar, reddeder veya düzeltir. Onaylı fiş, onay geri alınmadan değiştirilemez; tüm işlemler `audit_logs` tablosuna yazılır.
5. **Raporlar** → tarih aralığı + istasyon + tür → **Excel Oluştur**. Dosyadaki sayfalar: Tüm Fişler, Akaryakıt, Giderler, İstasyon Özeti, Personel Özeti, Günlük Özet.

## Roller

| Rol | Görür | Yapar |
|---|---|---|
| Şirket yöneticisi | Tüm istasyonlar | İstasyon/kullanıcı ekler, onaylar, rapor alır |
| Bölge yöneticisi | Atandığı istasyonlar | Onay, düzeltme, rapor |
| İstasyon müdürü | Atandığı istasyon(lar) | Onay, düzeltme, rapor |
| Personel | Kendi fişleri | Fiş tarar, onaydan önce kendi fişini düzeltir |

Yetkiler sunucuda kontrol edilir; uygulamadaki buton gizleme sadece görünüm içindir.

---

## Geliştirme

```bash
# Sunucu — yerelde Neon gerekmez (gömülü Postgres):
cd server
echo DATABASE_URL=pglite://./.pglite > .env.local
echo JWT_SECRET=yerel-test-anahtari-en-az-32-karakter-olmali >> .env.local
npm install && npm run db:migrate
npm run create-company -- --company "Test" --name "Test" --email a@test.com --password Sifre1234
npm run build && npm start            # http://localhost:3000
BASE_URL=http://localhost:3000 ADMIN_EMAIL=a@test.com ADMIN_PASSWORD=Sifre1234 npm run test:e2e

# Mobil (Flutter SDK + Android Studio kuruluysa):
cd mobile
flutter create --platforms=android --org com.sceinnovation --project-name sce_fis .
bash ../ci/patch-android.sh
flutter run --dart-define=API_URL=http://BILGISAYAR_IP:3000
flutter test
```

## API

| Uç | Açıklama |
|---|---|
| `POST /api/auth/login` | E-posta + şifre → oturum anahtarı (30 gün) |
| `GET /api/me` | Kullanıcı, şirket, rol, yetkili istasyonlar |
| `GET/POST /api/stations` | İstasyon listesi / ekleme (yönetici) |
| `GET/POST /api/users` | Kullanıcı listesi / ekleme (yönetici) |
| `GET /api/receipts` | Liste: `type, status, station_id, from, to, q, limit, offset` |
| `POST /api/receipts` | Fiş + fotoğraf (base64). `idempotency_key` ile tekrar gönderim güvenli |
| `GET/PATCH /api/receipts/:id` | Detay / düzeltme / onay-ret |
| `GET /api/receipts/:id/image` | Fiş fotoğrafı (yetki kontrollü) |
| `GET /api/stats` | Ana ekran özetleri |
| `POST /api/exports` | Excel isteği → 10 dk geçerli indirme bağlantısı |

## MVP sınırları ve sonraki adımlar
- Fotoğraflar Neon'da saklanıyor (~150 KB/fiş, ücretsiz katmanda ~3.000 fiş). Hacim büyüyünce **Vercel Blob / Cloudflare R2**'ye taşınmalı.
- Kullanıcı düzenleme/pasifleştirme ve şifre sıfırlama ekranları yok (şimdilik yeni kullanıcı açılır; veritabanından `is_active=false` yapılabilir).
- iOS derlemesi için Apple Developer hesabı ve macOS runner gerekir; kod Flutter olduğu için hazır.
- Uygulama ikonu varsayılan Flutter ikonu; logo hazır olunca `flutter_launcher_icons` ile eklenir.
- Sonraki sürüm: muhasebe programı aktarımı (Luca/Logo/Mikro), e-Arşiv sorgulama, yapay zekâ ile gelişmiş okuma, web yönetim paneli.
- SCE Fiş, fişlerin dijital arşivi ve raporudur; resmi e-belgelerin yerine geçmez. Plaka ve VKN bilgileri için KVKK aydınlatma metni hazırlanmalıdır.
