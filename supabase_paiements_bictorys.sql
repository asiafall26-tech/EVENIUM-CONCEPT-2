-- Paiements Bictorys (Mobile Money + carte) : une ligne par tentative de paiement.
-- À exécuter dans l'éditeur SQL Supabase.
-- Accès réservé au serveur (clé service_role) : RLS activée sans aucune policy.

create table if not exists public.paiements (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('invitation', 'carte', 'campagne')),
  target_id text not null,                 -- events.id | cartes_virtuelles.id | provider_campaigns.id
  user_id uuid,
  label text,
  amount integer not null check (amount > 0),
  currency text not null default 'XOF',
  method text,                             -- 'mobile_money' | 'card'
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  provider text not null default 'bictorys',
  provider_tx_id text,
  customer_name text,
  customer_email text,
  customer_phone text,
  failure_reason text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists paiements_target_idx on public.paiements (purpose, target_id);
create index if not exists paiements_tx_idx on public.paiements (provider_tx_id);
alter table public.paiements enable row level security;

-- Anti-rejeu des webhooks (Bictorys renvoie plusieurs fois le même événement)
create table if not exists public.paiements_webhook_events (
  event_id text primary key,
  received_at timestamptz not null default now()
);
alter table public.paiements_webhook_events enable row level security;

-- Les cartes virtuelles naissent « en attente » jusqu'à confirmation du paiement
alter table public.cartes_virtuelles alter column payment_status set default 'pending';
