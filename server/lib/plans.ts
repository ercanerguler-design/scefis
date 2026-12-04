// Üyelik paketleri. Şimdilik herkes ücretsiz kullanır; paketleri süper admin panelden atar.
// Limitler bilgi amaçlıdır, henüz zorlanmaz (ENFORCE_LIMITS ile ileride açılacak).

export interface Plan {
  id: string;
  name: string;
  price: number | null; // TL / ay, KDV hariç
  stations: number | null; // null = sınırsız
  description: string;
  features: string[];
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Ücretsiz',
    price: 0,
    stations: null,
    description: 'Lansman dönemi: tüm özellikler ücretsiz',
    features: ['Sınırsız fiş ve personel', 'QR + OCR okuma', 'Excel raporu', 'Web yönetim paneli'],
  },
  {
    id: 'starter',
    name: 'Başlangıç',
    price: 499,
    stations: 1,
    description: 'Tek istasyon / şube',
    features: ['Sınırsız fiş tarama', 'QR + OCR okuma', 'Excel raporu', 'Çevrimdışı kayıt'],
  },
  {
    id: 'chain',
    name: 'Zincir',
    price: 1990,
    stations: 5,
    description: '5 istasyona kadar',
    features: ['Başlangıç paketindeki her şey', 'Şube ve personel raporları', 'Onay / ret akışı', 'Mükerrer kontrolü'],
  },
  {
    id: 'corporate',
    name: 'Kurumsal',
    price: 5990,
    stations: 20,
    description: '20 istasyona kadar',
    features: ['Zincir paketindeki her şey', 'Bölge yöneticisi rolü', 'Öncelikli destek', 'Kurulum ve eğitim'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: null,
    stations: null,
    description: '20+ istasyon, özel teklif',
    features: ['Özel fiyatlandırma', 'Muhasebe / ERP entegrasyonu', 'Özel geliştirme', 'Kurumsal sözleşme'],
  },
];

export const PLAN_IDS = PLANS.map((p) => p.id);

export function planInfo(id: string | null | undefined, expiresAt?: Date | string | null) {
  const p = PLANS.find((x) => x.id === id) ?? PLANS[0];
  const expired = expiresAt ? new Date(expiresAt).getTime() < Date.now() : false;
  return { id: p.id, name: p.name, price: p.price, stations: p.stations, expires_at: expiresAt ?? null, expired };
}
