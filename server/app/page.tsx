// SCE FİŞ tanıtım sitesi (açık tema).
// Ortam değişkenleri: APK_URL (indirme bağlantısı, varsayılan /sce-fis.apk), APK_VERSION

import { Icon, Logo, type IconName } from '@/components/Icon';
import { BANK, CONTACT } from '@/lib/site';
import { LeadForm } from '@/components/LeadForm';
import { WhatsAppBubble } from '@/components/WhatsAppBubble';

export const dynamic = 'force-dynamic';

const features = [
  { icon: 'scan', title: 'Saniyeler içinde tarama', text: 'Fişin fotoğrafını çekin; tarih, fiş no, firma, vergi no, KDV ve toplam otomatik okunur.' },
  { icon: 'qr', title: 'QR + OCR birlikte', text: 'e-Arşiv QR kodu varsa doğrudan okunur, yoksa yazılar telefonda tanınır. Personel yalnızca kontrol eder.' },
  { icon: 'copy', title: 'Mükerrer fiş kontrolü', text: 'Aynı fotoğraf ikinci kez yüklenemez. Aynı fiş farklı fotoğrafla gelirse yöneticinin onayına düşer.' },
  { icon: 'wifi', title: 'İnternetsiz çalışır', text: 'Bağlantı yoksa fiş telefonda güvenle bekler, internet gelince kendiliğinden gönderilir. Hiçbir fiş kaybolmaz.' },
  { icon: 'store', title: 'Sınırsız şube', text: 'Her istasyonun, her şubenin ve her personelin fişleri ayrı izlenir; merkez hepsini tek ekranda görür.' },
  { icon: 'sheet', title: "Muhasebeye hazır Excel", text: 'Tarih, şube ve türe göre filtreleyin; özet sayfalarıyla birlikte tek dosya halinde indirin.' },
] as const;

const sectors = [
  { icon: 'fuel', name: 'Akaryakıt' },
  { icon: 'cart', name: 'Market' },
  { icon: 'food', name: 'Restoran' },
  { icon: 'bag', name: 'Mağaza zinciri' },
  { icon: 'truck', name: 'Lojistik' },
  { icon: 'factory', name: 'Fabrika' },
] as const;

const plans = [
  { name: 'Başlangıç', who: '1 istasyon / şube', price: '499', items: ['Sınırsız fiş tarama', 'QR + OCR okuma', 'Excel raporu', 'Çevrimdışı kayıt'] },
  { name: 'Zincir', who: '5 istasyona kadar', price: '1.990', featured: true, items: ['Başlangıç paketindeki her şey', 'Şube ve personel bazlı raporlar', 'Onay / ret akışı', 'Mükerrer kontrolü'] },
  { name: 'Kurumsal', who: '20 istasyona kadar', price: '5.990', items: ['Zincir paketindeki her şey', 'Bölge yöneticisi rolü', 'Öncelikli destek', 'Kurulum ve eğitim'] },
  { name: 'Enterprise', who: '20+ istasyon', price: null, items: ['Özel fiyatlandırma', 'Muhasebe / ERP entegrasyonu', 'Özel geliştirme', 'Kurumsal sözleşme'] },
];

const faqs = [
  { q: 'Hangi fişleri okuyabiliyor?', a: 'Yazar kasa (ÖKC) fişleri, akaryakıt fişleri ve e-Arşiv QR kodlu belgeler. Okunamayan alanlar turuncu işaretlenir, personel tek dokunuşla düzeltir.' },
  { q: 'İnternet olmadan çalışır mı?', a: 'Evet. Fiş okuma telefonun üzerinde yapılır. İnternet yoksa kayıt telefonda saklanır ve bağlantı geldiğinde otomatik olarak gönderilir.' },
  { q: 'Verilerimiz nerede saklanıyor?', a: "Fiş kayıtları ve fotoğrafları Avrupa'daki (Frankfurt) bulut veritabanında saklanır. Her şirketin verisi birbirinden ayrıdır; fotoğraflara yalnızca yetkili kullanıcılar erişebilir." },
  { q: 'Personel başka şubenin fişlerini görebilir mi?', a: 'Hayır. Personel yalnızca kendi eklediği fişleri, müdür kendi istasyonunu, şirket yöneticisi tüm şubeleri görür. Yetkiler sunucuda kontrol edilir.' },
  { q: 'Resmi belge yerine geçer mi?', a: 'Hayır. SCE FİŞ, fişlerin dijital arşivlenmesini ve raporlanmasını sağlar; asıl belgelerin saklanma yükümlülüğünü ortadan kaldırmaz.' },
  { q: 'Uygulamayı nasıl kuruyoruz?', a: 'Android uygulamasını bu sayfadan indirip kurmanız yeterli. Şirket yöneticisi uygulama içinden istasyonları ve personeli ekler; personel kendi hesabıyla giriş yapar.' },
];

export default function Home() {
  const apk = process.env.APK_URL || '/sce-fis.apk';
  const apkVersion = process.env.APK_VERSION || '1.2.0';

  return (
    <>
      {/* ---------- Üst menü ---------- */}
      <header className="nav">
        <div className="container">
          <a href="#" aria-label="SCE FİŞ ana sayfa"><Logo /></a>
          <nav className="nav-links">
            <a href="#ozellikler">Özellikler</a>
            <a href="#nasil">Nasıl çalışır</a>
            <a href="#sektorler">Sektörler</a>
            <a href="#paketler">Paketler</a>
            <a href="#sss">SSS</a>
            <a href="#indir">Uygulamayı indir</a>
            <a href="#iletisim">İletişim</a>
          </nav>
          <div className="spacer" />
          <a className="btn btn-ghost btn-sm" href="/giris">Giriş yap</a>
          <a className="btn btn-primary btn-sm" href="/kayit">Ücretsiz başla</a>
        </div>
      </header>

      <main>
        {/* ---------- Hero ---------- */}
        <section className="hero">
          <div className="container">
            <div>
              <span className="badge"><span className="dot" /> SCE INNOVATION · Dijital fiş yönetimi</span>
              <h1>Tüm şubelerinizin fişleri <em>tek merkezde.</em></h1>
              <p className="lead">
                Personel fişi telefonla tarar, SCE FİŞ bilgileri otomatik okur, doğru şubeye kaydeder.
                Siz de muhasebeye hazır Excel raporunu tek tıkla indirirsiniz.
              </p>
              <div className="actions">
                <a className="btn btn-primary" href="/kayit">Ücretsiz başlayın <Icon name="arrow" size={18} /></a>
                <a className="btn btn-ghost" href="#indir"><Icon name="download" size={18} /> Android uygulaması</a>
              </div>
              <div className="checks">
                <span><Icon name="check" size={18} /> Kurulum gerektirmez</span>
                <span><Icon name="check" size={18} /> İnternetsiz çalışır</span>
                <span><Icon name="check" size={18} /> Sınırsız fiş</span>
              </div>
            </div>

            <div className="phone-wrap" aria-hidden="true">
              <div className="float-card fc-1">
                <div className="ic" style={{ background: 'rgba(30,158,90,.12)', color: '#1E9E5A' }}><Icon name="check" size={18} /></div>
                <div><b>Yapay zekâ doğruladı</b><span>Toplam 2.486,00 ₺ · KDV 414,33 ₺</span></div>
              </div>
              <div className="phone">
                <div className="screen">
                  <div className="screen-head">
                    <div className="brand">SCE <span>FİŞ</span></div>
                    <div className="co">Örnek Petrol A.Ş.</div>
                    <div className="st">⛽ Ankara Merkez İstasyonu</div>
                  </div>
                  <div className="screen-body">
                    <div className="s-card">
                      <div className="s-label">BUGÜN TOPLANAN FİŞLER</div>
                      <div className="s-big">128<small>184.250,00 ₺</small></div>
                      <div className="s-row">
                        <div className="s-mini"><span>Akaryakıt</span><span>86</span></div>
                        <div className="s-mini"><span>Gider</span><span>42</span></div>
                      </div>
                    </div>
                    <div className="s-scan">FİŞ TARA<div>Kamerayı aç ve fişi okut</div></div>
                    <div className="s-item"><div><b>Akaryakıt fişi</b><div style={{ color: '#5b6b82' }}>Bugün · 14:32</div></div><div style={{ textAlign: 'right' }}><b>2.486 ₺</b><div><span className="pill pill-ok">Onaylandı</span></div></div></div>
                    <div className="s-item"><div><b>Kırtasiye Ltd.</b><div style={{ color: '#5b6b82' }}>Bugün · 13:18</div></div><div style={{ textAlign: 'right' }}><b>850 ₺</b><div><span className="pill pill-new">Onay bekliyor</span></div></div></div>
                  </div>
                </div>
              </div>
              <div className="float-card fc-2">
                <div className="ic" style={{ background: '#eefafb', color: '#0e8f99' }}><Icon name="sheet" size={18} /></div>
                <div><b>Excel hazır</b><span>muhasebe dahil · tüm şubeler</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Şerit ---------- */}
        <div className="strip">
          <div className="container">
            {[
              { i: 'qr', b: 'QR + OCR', s: 'Otomatik veri okuma' },
              { i: 'store', b: 'Çok şubeli yapı', s: 'İstasyon ve personel bazlı' },
              { i: 'sheet', b: 'Excel raporu', s: 'Muhasebeye hazır' },
              { i: 'shield', b: 'Rol bazlı yetki', s: 'Her şirketin verisi ayrı' },
            ].map((x) => (
              <div className="strip-item" key={x.b}>
                <div className="icon-box"><Icon name={x.i as IconName} /></div>
                <div><b>{x.b}</b><span>{x.s}</span></div>
              </div>
            ))}
          </div>
        </div>

        {/* ---------- Sorun / çözüm ---------- */}
        <section className="block">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Neden SCE FİŞ</span>
              <h2>Ay sonu fiş poşetlerine son.</h2>
              <p>Kâğıt fişler kaybolur, silinir, iki kez girilir. SCE FİŞ ile her fiş alındığı anda dijitale geçer.</p>
            </div>
            <div className="compare">
              <div className="card bad">
                <h3>Bugün</h3>
                <ul>
                  {['Fişler ay sonunda poşetle muhasebeye gider', 'Kaybolan fişler yüzünden KDV indirimi kaçar', 'Hangi şubede ne harcandığı geç öğrenilir', 'Aynı fiş iki kez işlenebilir', 'Fişleri elle Excel’e geçirmek saatler sürer'].map((t) => (
                    <li key={t}><Icon name="x" size={18} color="#c2410c" /> {t}</li>
                  ))}
                </ul>
              </div>
              <div className="card good">
                <h3>SCE FİŞ ile</h3>
                <ul>
                  {['Fiş alındığı an telefonla taranır', 'Fotoğrafı ve bilgileri güvenle arşivlenir', 'Merkez tüm şubeleri anlık görür', 'Mükerrer fişler otomatik yakalanır', 'Excel raporu tek tıkla hazır'].map((t) => (
                    <li key={t}><Icon name="check" size={18} color="#1E9E5A" /> {t}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Özellikler ---------- */}
        <section className="block soft" id="ozellikler">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Özellikler</span>
              <h2>Sahada hızlı, merkezde kontrollü.</h2>
              <p>Personel için mümkün olan en az adım; yönetici için tam görünürlük.</p>
            </div>
            <div className="grid-3">
              {features.map((f) => (
                <div className="card" key={f.title}>
                  <div className="icon-box"><Icon name={f.icon} /></div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Nasıl çalışır ---------- */}
        <section className="block" id="nasil">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Nasıl çalışır</span>
              <h2>Üç adımda dijital arşiv.</h2>
              <p>Art arda tarama özelliğiyle onlarca fişi dakikalar içinde sisteme alın.</p>
            </div>
            <div className="steps">
              <div className="step">
                <div className="num">1</div>
                <h3>Tara</h3>
                <p>Personel fişin fotoğrafını çeker ya da QR kodunu okutur. Kamera bir sonraki fiş için hemen yeniden açılır.</p>
              </div>
              <div className="step">
                <div className="num">2</div>
                <h3>Kontrol et</h3>
                <p>Tarih, tutar, KDV, firma ve plaka otomatik dolar. Okunamayan alanlar işaretlenir; personel onaylar.</p>
              </div>
              <div className="step">
                <div className="num">3</div>
                <h3>Raporla</h3>
                <p>Yönetici fişleri onaylar, tarih ve şube seçip Excel raporunu indirir. Muhasebeye gönderin, iş bitsin.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Excel ---------- */}
        <section className="block soft">
          <div className="container split">
            <div>
              <span className="eyebrow">Raporlama</span>
              <h2>Muhasebeciniz bu dosyayı sevecek.</h2>
              <p className="lead">Tüm şubelerin fişleri, özetleriyle birlikte tek bir Excel dosyasında. Toplamlar, KDV ve litre ayrı sütunlarda.</p>
              <ul className="bullets">
                {['Tüm Fişler, Akaryakıt ve Giderler sayfaları', 'İstasyon, personel ve günlük özetler', 'Tarih aralığı, şube, tür ve onay filtresi', 'Her satırda kayıt numarası ve ekleyen personel'].map((t) => (
                  <li key={t}><Icon name="check" size={18} /> {t}</li>
                ))}
              </ul>
            </div>
            <div className="sheet" aria-hidden="true">
              <div className="sheet-bar"><i /><i /><i /></div>
              <table>
                <thead><tr><th>İstasyon</th><th>Fiş</th><th>Akaryakıt</th><th>Gider</th><th>Toplam</th></tr></thead>
                <tbody>
                  <tr><td>Ankara Merkez</td><td className="n">412</td><td className="n">538.420,50</td><td className="n">24.310,00</td><td className="n">562.730,50</td></tr>
                  <tr><td>İstanbul 01</td><td className="n">389</td><td className="n">501.115,20</td><td className="n">19.870,40</td><td className="n">520.985,60</td></tr>
                  <tr><td>İzmir Karşıyaka</td><td className="n">276</td><td className="n">344.902,00</td><td className="n">12.440,75</td><td className="n">357.342,75</td></tr>
                  <tr className="total"><td>TOPLAM</td><td className="n">1.077</td><td className="n">1.384.437,70</td><td className="n">56.621,15</td><td className="n">1.441.058,85</td></tr>
                </tbody>
              </table>
              <div className="tabs">
                <span>Tüm Fişler</span><span>Akaryakıt</span><span>Giderler</span><span className="on">İstasyon Özeti</span><span>Personel Özeti</span><span>Günlük Özet</span>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Sektörler ---------- */}
        <section className="block" id="sektorler">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Sektörler</span>
              <h2>Fiş toplayan her işletme için.</h2>
              <p>Akaryakıt istasyonları için özel alanlar; market, restoran, mağaza ve sahada çalışan ekipler için genel gider takibi.</p>
            </div>
            <div className="sectors">
              {sectors.map((s) => (
                <div className="sector" key={s.name}>
                  <div className="icon-box"><Icon name={s.icon} /></div>
                  {s.name}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Roller ---------- */}
        <section className="block soft">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Yetkilendirme</span>
              <h2>Herkes görmesi gerekeni görür.</h2>
              <p>Şirketler birbirinin verisini göremez; şube ve personel yetkileri sunucu tarafında denetlenir.</p>
            </div>
            <div className="roles">
              <div className="role"><b>Şirket yöneticisi</b><p>Tüm şubeleri, personeli ve raporları yönetir.</p></div>
              <div className="role"><b>Bölge yöneticisi</b><p>Sorumlu olduğu istasyonların fişlerini onaylar ve raporlar.</p></div>
              <div className="role"><b>İstasyon müdürü</b><p>Kendi istasyonunun fişlerini kontrol eder, düzeltir, onaylar.</p></div>
              <div className="role"><b>Personel</b><p>Fiş tarar, kendi kayıtlarını görür ve onaydan önce düzeltir.</p></div>
            </div>
          </div>
        </section>

        {/* ---------- Paketler ---------- */}
        <section className="block" id="paketler">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Paketler</span>
              <h2>İşletmenizle birlikte büyüyen paketler.</h2>
              <p>Tüm paketlerde sınırsız fiş ve sınırsız personel. Aylık abonelik, KDV hariç.</p>
            </div>
            <div className="launch">
              <Icon name="bolt" size={20} />
              <div>
                <b>Lansman dönemi: tüm özellikler ücretsiz.</b> Hemen kayıt olun, paketiniz hazır olduğunda size haber verelim.
              </div>
            </div>
            <div className="pricing">
              {plans.map((p) => (
                <div className={`plan${p.featured ? ' featured' : ''}`} key={p.name}>
                  {p.featured && <span className="tag">En çok tercih edilen</span>}
                  <h3>{p.name}</h3>
                  <div className="who">{p.who}</div>
                  <div className="price">{p.price ? <>{p.price} ₺<small> / ay</small></> : <>Teklif alın</>}</div>
                  <ul>
                    {p.items.map((i) => <li key={i}><Icon name="check" size={16} /> {i}</li>)}
                  </ul>
                  <a className={`btn ${p.featured ? 'btn-primary' : 'btn-ghost'}`} style={{ justifyContent: 'center' }} href="/kayit">
                    Ücretsiz başla
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Uygulamayı indir ---------- */}
        <section className="block soft" id="indir">
          <div className="container">
            <div className="download">
              <div className="download-copy">
                <span className="eyebrow">Mobil uygulama</span>
                <h2>SCE FİŞ Android uygulamasını indirin.</h2>
                <p className="lead">Personeliniz uygulamayı telefonuna kurar, size verilen hesapla giriş yapar ve hemen fiş taramaya başlar.</p>
                <div className="dl-actions">
                  <a className="btn btn-primary" href={apk} download>
                    <Icon name="download" size={18} /> APK indir <small style={{ opacity: 0.7, fontWeight: 500 }}>v{apkVersion}</small>
                  </a>
                  <a className="btn btn-ghost" href="/giris"><Icon name="chart" size={18} /> Web paneline gir</a>
                </div>
                <div className="checks" style={{ marginTop: 20 }}>
                  <span><Icon name="check" size={18} /> Android 7.0 ve üzeri</span>
                  <span><Icon name="check" size={18} /> Ücretsiz</span>
                  <span><Icon name="check" size={18} /> Beni hatırla ile hızlı giriş</span>
                </div>
              </div>
              <ol className="install">
                <li><b>APK&apos;yı indirin</b><span>Telefonunuzdan bu sayfayı açın ve &quot;APK indir&quot;e dokunun.</span></li>
                <li><b>Kuruluma izin verin</b><span>Android &quot;Bilinmeyen uygulamaları yükle&quot; izni isterse tarayıcınıza izin verin.</span></li>
                <li><b>Giriş yapın</b><span>Yöneticinizin verdiği e-posta ve şifreyle giriş yapın, &quot;Beni hatırla&quot;yı işaretleyin.</span></li>
                <li><b>Fiş tarayın</b><span>&quot;FİŞ TARA&quot;ya dokunun, fişi çekin, kontrol edip kaydedin.</span></li>
              </ol>
            </div>
          </div>
        </section>

        {/* ---------- SSS ---------- */}
        <section className="block" id="sss">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Sık sorulan sorular</span>
              <h2>Merak edilenler</h2>
            </div>
            <div className="faq">
              {faqs.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- CTA ---------- */}
        <section className="block" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="cta">
              <h2>Fişleriniz bugün dijitale geçsin.</h2>
              <p>Ücretsiz hesabınızı oluşturun, ilk istasyonunuzu ekleyin ve dakikalar içinde fiş toplamaya başlayın.</p>
              <div className="actions">
                <a className="btn btn-teal" href="/kayit">Ücretsiz hesap oluştur <Icon name="arrow" size={18} /></a>
                <a className="btn btn-ghost" href={apk} download><Icon name="download" size={18} /> APK indir</a>
                <a className="btn btn-ghost" href="#iletisim"><Icon name="phone" size={18} /> Teklif iste</a>
              </div>
            </div>
          </div>
        </section>
        {/* ---------- İletişim ---------- */}
        <section className="block soft" id="iletisim">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">İletişim</span>
              <h2>Sizi arayalım, birlikte kuralım.</h2>
              <p className="lead">Demo, kurulum ve paket bilgisi için bize ulaşın. Acil talepleriniz için WhatsApp destek hattımız her zaman bir mesaj uzağınızda.</p>
            </div>
            <div className="contact-wrap">
            <div className="contact-grid">
              <a className="contact-card" href={CONTACT.phoneHref}>
                <span className="ic"><Icon name="phone" size={22} /></span>
                <small>Telefon</small><b>{CONTACT.phone}</b>
              </a>
              <a className="contact-card wa" href={CONTACT.whatsappHref} target="_blank" rel="noreferrer">
                <span className="ic"><Icon name="phone" size={22} /></span>
                <small>WhatsApp destek</small><b>{CONTACT.whatsapp}</b>
              </a>
              <a className="contact-card" href={`mailto:${CONTACT.email}?subject=SCE%20F%C4%B0%C5%9E`}>
                <span className="ic"><Icon name="mail" size={22} /></span>
                <small>E-posta</small><b>{CONTACT.email}</b>
              </a>
              <div className="contact-card">
                <span className="ic"><Icon name="pin" size={22} /></span>
                <small>Adres</small><b style={{ fontSize: 15 }}>{CONTACT.address}</b>
              </div>
              <a className="wa-card" href={CONTACT.whatsappHref} target="_blank" rel="noreferrer">
                <b>WhatsApp ile hemen yazın</b>
                <span>Kurulum, demo ve destek talepleriniz için WhatsApp destek hattımıza yazın.</span>
                <em>Sohbeti başlat →</em>
              </a>
            </div>
            <LeadForm />
            </div>
            <div className="bank">
              <div>
                <span className="eyebrow">Banka / havale bilgileri</span>
                <p>Ücretli paketlere geçişte ödemeyi havale/EFT ile yapabilirsiniz. {BANK.note}</p>
              </div>
              <dl>
                <dt>Hesap sahibi</dt><dd>{BANK.holder}</dd>
                <dt>Banka</dt><dd>{BANK.bank} · {BANK.branch}</dd>
                <dt>IBAN</dt><dd className="mono">{BANK.iban}</dd>
                <dt>Hesap no</dt><dd className="mono">{BANK.account}</dd>
              </dl>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="container">
          <Logo size={18} />
          <div>© {new Date().getFullYear()} SCE INNOVATION · {CONTACT.phone} · {CONTACT.email}</div>
          <div style={{ maxWidth: 420 }}>SCE FİŞ fişlerin dijital arşivini ve raporunu sağlar; resmi e-belgelerin yerine geçmez.</div>
        </div>
      </footer>
      <WhatsAppBubble />
    </>
  );
}
