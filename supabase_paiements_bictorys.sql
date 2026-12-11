-- Paiements Bictorys (Mobile Money + carte) : une ligne par tentative de paiement.
-- À exécuter dans l'éditeur SQL Supabase. Script ré-exécutable sans risque.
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

-- =========================================================================
-- Cartes virtuelles (Vœux, Mots doux, Invitations couple)
-- Créées par le serveur « en attente », passées « payées » par le webhook Bictorys uniquement.
-- =========================================================================
create table if not exists public.cartes_virtuelles (
  id varchar(64) primary key,
  user_id uuid references public.profiles(id) on delete set null,
  type varchar(50) not null,               -- 'voeu' | 'mot_doux' | 'invitation_couple'
  occasion_id varchar(50) not null,
  occasion_name text not null,
  template_id varchar(50) not null,
  sender_name text not null,
  recipient_name text not null,
  kicker text,
  title text not null,
  message text not null,
  music text,
  photo_url text,
  rendez_vous_date text,
  rendez_vous_time text,
  rendez_vous_place text,
  dress_code text,
  partner_response varchar(30) default 'pending',
  partner_response_note text,
  buyer_name text not null,
  buyer_email text not null,
  buyer_phone text not null,
  amount numeric default 3900,
  payment_method varchar(20) default 'wave',
  payment_status varchar(20) default 'pending',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.cartes_virtuelles alter column payment_status set default 'pending';

create index if not exists idx_cartes_buyer_email on public.cartes_virtuelles(buyer_email);
create index if not exists idx_cartes_buyer_phone on public.cartes_virtuelles(buyer_phone);
create index if not exists idx_cartes_user_id on public.cartes_virtuelles(user_id);
alter table public.cartes_virtuelles enable row level security;

-- Lecture publique par lien (page /carte/[id]) ; la page reste scellée tant que payment_status = 'pending'
drop policy if exists "Lecture publique des cartes par ID" on public.cartes_virtuelles;
create policy "Lecture publique des cartes par ID" on public.cartes_virtuelles for select using (true);

-- Plus d'insertion depuis le navigateur : seul le serveur crée les cartes (toujours « en attente »)
drop policy if exists "Création de cartes par tout utilisateur" on public.cartes_virtuelles;

-- Le destinataire peut répondre (RSVP amoureux), mais ne peut modifier QUE sa réponse :
-- impossible de passer une carte en « payée » depuis le navigateur.
drop policy if exists "Mise à jour de la réponse partenaire" on public.cartes_virtuelles;
create policy "Mise à jour de la réponse partenaire" on public.cartes_virtuelles for update using (true) with check (true);
revoke insert, update, delete on public.cartes_virtuelles from anon, authenticated;
grant update (partner_response, partner_response_note) on public.cartes_virtuelles to anon, authenticated;
