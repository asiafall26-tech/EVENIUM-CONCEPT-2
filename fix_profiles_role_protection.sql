-- Sécurité : un utilisateur ne doit JAMAIS pouvoir changer son propre rôle (ex. se passer « admin »).
-- La policy « Users can manage their own profile » (FOR ALL) laisse chacun modifier sa ligne profiles,
-- colonne role comprise. Ce déclencheur verrouille la colonne role pour les requêtes du navigateur.
-- À exécuter dans l'éditeur SQL Supabase (ré-exécutable).
--
-- Pour nommer un administrateur, passer par l'éditeur SQL (non concerné par ce verrou) :
--   update public.profiles set role = 'admin' where email = '...';

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
begin
  if tg_op = 'INSERT' then
    -- Création de compte (navigateur, inscription, déclencheur d'auth) : jamais admin
    if jwt_role <> 'service_role' and coalesce(new.role, 'client') not in ('client', 'prestataire') then
      new.role := 'client';
    end if;
  elsif tg_op = 'UPDATE' then
    -- Requêtes du navigateur (anon / authenticated) : le rôle existant est conservé
    if jwt_role in ('anon', 'authenticated') then
      new.role := old.role;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
  before insert or update on public.profiles
  for each row execute function public.protect_profile_role();
