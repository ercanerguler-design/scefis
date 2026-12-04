// Personelin APK'yı indirdiği basit tanıtım sayfası.
// APK bağlantısı: Vercel ortam değişkeni APK_URL (GitHub Releases "latest" bağlantısı)

export const dynamic = 'force-dynamic';

export default function Home() {
  const apk = process.env.APK_URL;
  return (
    <main
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(160deg, #0B1F3A 0%, #12325c 100%)',
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div style={{ maxWidth: 420, textAlign: 'center' }}>
        <div style={{ fontSize: 44, fontWeight: 800, letterSpacing: 1 }}>
          SCE <span style={{ color: '#14B8C4' }}>FİŞ</span>
        </div>
        <p style={{ fontSize: 18, opacity: 0.9, margin: '8px 0 32px' }}>Tara. Topla. Raporla.</p>
        {apk ? (
          <a
            href={apk}
            style={{
              display: 'inline-block',
              background: '#14B8C4',
              color: '#0B1F3A',
              fontWeight: 700,
              padding: '16px 28px',
              borderRadius: 14,
              textDecoration: 'none',
              fontSize: 17,
            }}
          >
            Android uygulamasını indir (APK)
          </a>
        ) : (
          <p style={{ opacity: 0.7 }}>Uygulama indirme bağlantısı henüz tanımlanmadı.</p>
        )}
        <p style={{ fontSize: 13, opacity: 0.6, marginTop: 40 }}>
          İndirdikten sonra telefonda &quot;Bilinmeyen kaynaklardan yüklemeye izin ver&quot; seçeneğini açmanız gerekebilir.
          <br />
          <br />
          SCE INNOVATION
        </p>
      </div>
    </main>
  );
}
