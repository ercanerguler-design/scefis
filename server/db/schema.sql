-- SCE FİŞ — Neon PostgreSQL şeması
-- Tekrar çalıştırılabilir (idempotent): `npm run db:migrate`

do $$ begin
  create type app_role as enum ('company_admin', 'regional_manager', 'station_manager', 'employee');
exception when duplicate_object then null; end $$;

do $$ begin
  create type receipt_type as enum ('fuel', 'expense', 'other');
exception when duplicate_object then null; end $$;

-- submitted: personel kaydetti · pending_review: şüpheli (olası mükerrer) · approved / rejected: yönetici kararı
do $$ begin
  create type receipt_status as enum ('submitted', 'pending_review', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  full_name text not null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tax_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists stations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  code text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, code),
  unique (company_id, id)
);

create table if not exists memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references users(id),
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);

create table if not exists station_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  station_id uuid not null,
  user_id uuid not null references users(id),
  created_at timestamptz not null default now(),
  unique (station_id, user_id),
  foreign key (company_id, station_id) references stations(company_id, id)
);

create table if not exists receipts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  station_id uuid not null,
  uploaded_by uuid not null references users(id),

  receipt_type receipt_type not null,
  status receipt_status not null default 'submitted',
  source text not null default 'ocr',          -- ocr | qr | manual

  receipt_number text,
  vendor_name text,
  vendor_tax_number text,
  vehicle_plate text,

  fuel_type text,
  fuel_liters numeric(14,3),
  unit_price numeric(14,4),

  receipt_date timestamptz,
  tax_amount numeric(14,2),
  total_amount numeric(14,2),
  currency char(3) not null default 'TRY',

  ocr_text text,
  qr_payload text,
  ocr_confidence numeric(5,4),
  image_sha256 text,
  idempotency_key uuid not null,
  possible_duplicate_of uuid references receipts(id),

  approved_by uuid references users(id),
  approved_at timestamptz,
  rejection_reason text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  foreign key (company_id, station_id) references stations(company_id, id),
  unique (uploaded_by, idempotency_key)
);

-- Aynı fotoğraf aynı şirkette iki kez yüklenemez
create unique index if not exists ux_receipts_image
  on receipts(company_id, image_sha256) where image_sha256 is not null;

create index if not exists idx_receipts_company_date on receipts(company_id, receipt_date);
create index if not exists idx_receipts_station_date on receipts(station_id, receipt_date);
create index if not exists idx_receipts_status on receipts(company_id, status);
create index if not exists idx_receipts_dupe on receipts(company_id, receipt_number, total_amount);

-- Fotoğraflar MVP'de Neon içinde (bytea, ~150 KB/fiş) özel olarak saklanır.
-- Hacim büyüyünce Vercel Blob / S3'e taşınabilir; tablo yapısı buna uygun.
create table if not exists receipt_images (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references receipts(id) on delete cascade,
  content_type text not null default 'image/jpeg',
  size_bytes integer not null,
  data bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_receipt_images_receipt on receipt_images(receipt_id);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid references users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_company_date on audit_logs(company_id, created_at);

-- ---------- v2: süper admin, üyelik paketleri, kayıt bilgileri ----------
alter table users add column if not exists is_super_admin boolean not null default false;
alter table users add column if not exists last_login_at timestamptz;

alter table companies add column if not exists plan text not null default 'free';        -- free | starter | chain | corporate | enterprise
alter table companies add column if not exists plan_expires_at timestamptz;
alter table companies add column if not exists phone text;
alter table companies add column if not exists city text;
alter table companies add column if not exists sector text;
alter table companies add column if not exists notes text;                                -- süper admin notu

-- ---------- v3: gelir-gider defteri, şifre sıfırlama talepleri ----------
create table if not exists finance_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('income', 'expense')),
  amount numeric(14,2) not null check (amount >= 0),
  entry_date date not null default current_date,
  category text,
  description text,
  company_id uuid references companies(id),
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_finance_date on finance_entries(entry_date);

create table if not exists password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid references users(id),
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references users(id)
);
create index if not exists idx_reset_status on password_reset_requests(status, created_at);

-- ---------- v4: e-postayla şifre yenileme ----------
create table if not exists password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,          -- bağlantıdaki anahtarın SHA-256 özeti (anahtarın kendisi saklanmaz)
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_reset_tokens_user_idx on password_reset_tokens (user_id, created_at desc);

-- ---------- v5: web sitesi teklif talepleri ----------
create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  company_name text,
  phone text not null,
  email text,
  city text,
  station_count int,
  message text,
  source text not null default 'web',
  status text not null default 'new' check (status in ('new','contacted','won','lost')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index if not exists leads_status_idx on leads (status, created_at desc);

-- ---------- v6: toplama sepeti (taslak) ve kullanıcı silme ----------
-- draft: personel fişi taradı ama "Onaya gönder" demedi; yönetici görmez, raporlara girmez
alter type receipt_status add value if not exists 'draft';
alter table receipts add column if not exists submitted_at timestamptz;
-- Fişi olan kullanıcı silinince kaydı korunur (fişlerde adı görünsün), hesap kapatılır
alter table users add column if not exists deleted_at timestamptz;

-- ---------- v7: yapay zekâ ile okuma, banka/ödeme bilgisi, slip-fatura, şüpheli fiş uyarıları ----------
-- doc_kind: receipt (yazar kasa / akaryakıt fişi) | invoice (fatura, e-Arşiv) | slip (banka POS slibi)
alter table receipts add column if not exists doc_kind text not null default 'receipt';
alter table receipts add column if not exists payment_method text;          -- cash | card | mixed
alter table receipts add column if not exists bank_name text;
alter table receipts add column if not exists card_last4 text;
alter table receipts add column if not exists approval_code text;           -- provizyon / onay kodu
-- Banka slibi bir fişle eşleşince fişe bağlanır (toplamlarda iki kez sayılmaz)
alter table receipts add column if not exists matched_receipt_id uuid references receipts(id) on delete set null;
-- Yapay zekâ okuması: pending | done | error | skipped
alter table receipts add column if not exists ai_status text;
alter table receipts add column if not exists ai_data jsonb;
alter table receipts add column if not exists ai_changes jsonb;             -- [{field, from, to, applied}]
alter table receipts add column if not exists ai_at timestamptz;
alter table receipts add column if not exists ai_error text;
-- Telefonun ilk okuduğu değerler (personelin elle düzelttiği alanı anlamak için)
alter table receipts add column if not exists ocr_fields jsonb;
-- Şüpheli fiş uyarıları: [{code, level: info|warn|danger, message}]
alter table receipts add column if not exists flags jsonb not null default '[]'::jsonb;
create index if not exists idx_receipts_plate on receipts(company_id, vehicle_plate) where vehicle_plate is not null;
create index if not exists idx_receipts_slip on receipts(company_id, doc_kind, total_amount) where doc_kind = 'slip';

-- Günlük özet e-postası: hangi gün kime gitti (tekrar göndermemek için)
create table if not exists daily_digests (
  company_id uuid not null references companies(id) on delete cascade,
  day date not null,
  sent_at timestamptz not null default now(),
  primary key (company_id, day)
);
