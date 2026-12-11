-- V171 — Réservations (métiers de service). Additive et rejouable.
-- Les rendez-vous ont leur propre table (pas de panier, pas de livraison). Aucun accès direct depuis le navigateur :
-- RLS activée sans politique, droits retirés à anon/authenticated ; seules les fonctions serveur (service_role) y touchent.
-- Configuration (tenant_settings.donnees.rendez_vous) :
--   { actif, confirmation: "auto"|"manuelle", capacite 1..20, pas 10|15|20|30|60 (min),
--     delai_max_jours 1..180, delai_min_heures 0..72, annulation_client bool, annulation_heures 0..168,
--     horaires: { "1".."7" (lundi..dimanche) : [ { debut: "HH:MM", fin: "HH:MM" }, ... ] } }
-- Prestation : tenant_products.contenu.rdv = { actif: true, duree: minutes (5..480) }. Fuseau : Europe/Paris.

create table if not exists public.tenant_bookings (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  ref text not null,
  prestation_id text not null,
  prestation jsonb not null default '{}'::jsonb,
  debut timestamptz not null,
  fin timestamptz not null,
  statut text not null default 'demande',
  client jsonb not null default '{}'::jsonb,
  suivi_hash text not null default '',
  idem_key text,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  constraint tenant_bookings_pkey primary key (boutique_id, id),
  constraint tenant_bookings_ref_per_store unique (boutique_id, ref),
  constraint tenant_bookings_statut_check check (statut in ('demande', 'confirmee', 'annulee', 'terminee', 'absent')),
  constraint tenant_bookings_duree_check check (fin > debut and fin <= debut + interval '8 hours')
);
create unique index if not exists tenant_bookings_idem_uidx on public.tenant_bookings (boutique_id, idem_key) where idem_key is not null;
create index if not exists tenant_bookings_debut_idx on public.tenant_bookings (boutique_id, debut);
alter table public.tenant_bookings enable row level security;
revoke all on table public.tenant_bookings from anon, authenticated;

-- Configuration normalisée (valeurs par défaut et bornes).
create or replace function public.tenant_rdv_conf_v171(p_donnees jsonb)
returns jsonb
language plpgsql
immutable
set search_path to 'pg_catalog', 'public'
as $$
declare
  r jsonb := coalesce(p_donnees -> 'rendez_vous', '{}'::jsonb);
  v_pas int;
begin
  if jsonb_typeof(r) is distinct from 'object' then r := '{}'::jsonb; end if;
  v_pas := case when coalesce(r->>'pas', '') ~ '^[0-9]{1,3}$' and (r->>'pas')::int in (10, 15, 20, 30, 60) then (r->>'pas')::int else 30 end;
  return jsonb_build_object(
    'actif', coalesce((r->>'actif')::boolean, false),
    'confirmation', case when r->>'confirmation' = 'manuelle' then 'manuelle' else 'auto' end,
    'capacite', case when coalesce(r->>'capacite', '') ~ '^[0-9]{1,2}$' then least(20, greatest(1, (r->>'capacite')::int)) else 1 end,
    'pas', v_pas,
    'delai_max_jours', case when coalesce(r->>'delai_max_jours', '') ~ '^[0-9]{1,3}$' then least(180, greatest(1, (r->>'delai_max_jours')::int)) else 30 end,
    'delai_min_heures', case when coalesce(r->>'delai_min_heures', '') ~ '^[0-9]{1,2}$' then least(72, (r->>'delai_min_heures')::int) else 2 end,
    'annulation_client', coalesce((r->>'annulation_client')::boolean, true),
    'annulation_heures', case when coalesce(r->>'annulation_heures', '') ~ '^[0-9]{1,3}$' then least(168, (r->>'annulation_heures')::int) else 24 end,
    'horaires', case when jsonb_typeof(r->'horaires') = 'object' then r->'horaires' else '{}'::jsonb end
  );
exception when others then
  return jsonb_build_object('actif', false);
end;
$$;

-- Créneaux libres d'une prestation pour un jour (heure de Paris). Lecture seule.
create or replace function public.tenant_booking_slots_v171(p_boutique_id uuid, p_prestation_id text, p_jour date)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_conf jsonb;
  v_prod record;
  v_duree int;
  v_aujourdhui date := (now() at time zone 'Europe/Paris')::date;
  v_plage jsonb;
  v_debut int; v_fin int; v_m int; v_pas int;
  v_ts timestamptz;
  v_pris int;
  v_creneaux jsonb := '[]'::jsonb;
begin
  if p_boutique_id is null or p_jour is null or coalesce(p_prestation_id, '') = '' then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  select public.tenant_rdv_conf_v171(s.donnees) into v_conf from public.tenant_settings s where s.boutique_id = p_boutique_id;
  if v_conf is null or (v_conf->>'actif')::boolean is not true then
    return jsonb_build_object('ok', false, 'reason', 'rdv_closed');
  end if;
  select p.nom, p.prix, p.contenu into v_prod from public.tenant_products p
   where p.boutique_id = p_boutique_id and p.id = p_prestation_id and p.actif = true;
  if not found or coalesce((v_prod.contenu #>> '{rdv,actif}')::boolean, false) is not true then
    return jsonb_build_object('ok', false, 'reason', 'service_unknown');
  end if;
  v_duree := case when coalesce(v_prod.contenu #>> '{rdv,duree}', '') ~ '^[0-9]{1,3}$' then (v_prod.contenu #>> '{rdv,duree}')::int else 0 end;
  if v_duree < 5 or v_duree > 480 then return jsonb_build_object('ok', false, 'reason', 'service_unknown'); end if;
  if p_jour < v_aujourdhui or p_jour > v_aujourdhui + (v_conf->>'delai_max_jours')::int then
    return jsonb_build_object('ok', true, 'creneaux', '[]'::jsonb, 'duree', v_duree, 'hors_delai', true);
  end if;
  for v_plage in select * from jsonb_array_elements(case when jsonb_typeof(v_conf #> array['horaires', extract(isodow from p_jour)::int::text]) = 'array'
                                                        then v_conf #> array['horaires', extract(isodow from p_jour)::int::text] else '[]'::jsonb end) loop
    if jsonb_typeof(v_plage) <> 'object' or coalesce(v_plage->>'debut', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(v_plage->>'fin', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then continue; end if;
    -- calcul en minutes depuis minuit : aucune plage ne « repasse » minuit
    v_debut := split_part(v_plage->>'debut', ':', 1)::int * 60 + split_part(v_plage->>'debut', ':', 2)::int;
    v_fin := split_part(v_plage->>'fin', ':', 1)::int * 60 + split_part(v_plage->>'fin', ':', 2)::int;
    v_pas := (v_conf->>'pas')::int;
    v_m := v_debut;
    while v_m + v_duree <= v_fin loop
      v_ts := (p_jour::timestamp + make_interval(mins => v_m)) at time zone 'Europe/Paris';
      if v_ts >= now() + make_interval(hours => (v_conf->>'delai_min_heures')::int) then
        select count(*) into v_pris from public.tenant_bookings b
         where b.boutique_id = p_boutique_id and b.statut in ('demande', 'confirmee')
           and b.debut < v_ts + make_interval(mins => v_duree) and b.fin > v_ts;
        if v_pris < (v_conf->>'capacite')::int then
          v_creneaux := v_creneaux || to_jsonb(lpad((v_m / 60)::text, 2, '0') || ':' || lpad((v_m % 60)::text, 2, '0'));
        end if;
      end if;
      v_m := v_m + v_pas;
    end loop;
  end loop;
  return jsonb_build_object('ok', true, 'creneaux', v_creneaux, 'duree', v_duree);
end;
$$;

-- Création d'un rendez-vous : verrou boutique, idempotence, le créneau doit être libre ET proposé.
create or replace function public.tenant_booking_create_v171(
  p_boutique_id uuid, p_idem text, p_ref text, p_token_hash text,
  p_prestation_id text, p_debut timestamptz, p_client jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_exist record;
  v_conf jsonb;
  v_prod record;
  v_local timestamp;
  v_slots jsonb;
  v_duree int;
  v_statut text;
  v_row record;
begin
  if p_boutique_id is null or coalesce(p_idem, '') !~ '^[A-Za-z0-9_-]{24,100}$' or coalesce(p_ref, '') !~ '^[A-Z0-9]{8,16}$'
     or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$' or p_debut is null or jsonb_typeof(p_client) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Invalid booking payload';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 71171));
  select b.ref, b.statut, b.debut, b.fin, b.prestation into v_exist from public.tenant_bookings b
   where b.boutique_id = p_boutique_id and b.idem_key = p_idem;
  if found then
    return jsonb_build_object('ok', true, 'replayed', true, 'ref', v_exist.ref, 'statut', v_exist.statut,
      'debut', v_exist.debut, 'fin', v_exist.fin, 'prestation', v_exist.prestation);
  end if;
  select public.tenant_rdv_conf_v171(s.donnees) into v_conf from public.tenant_settings s where s.boutique_id = p_boutique_id;
  v_local := p_debut at time zone 'Europe/Paris';
  v_slots := public.tenant_booking_slots_v171(p_boutique_id, p_prestation_id, v_local::date);
  if (v_slots->>'ok')::boolean is not true then
    return jsonb_build_object('ok', false, 'reason', v_slots->>'reason');
  end if;
  if extract(second from v_local) <> 0 or not (v_slots->'creneaux' ? to_char(v_local, 'HH24:MI')) then
    return jsonb_build_object('ok', false, 'reason', 'slot_unavailable');
  end if;
  v_duree := (v_slots->>'duree')::int;
  select p.nom, p.prix into v_prod from public.tenant_products p where p.boutique_id = p_boutique_id and p.id = p_prestation_id;
  v_statut := case when v_conf->>'confirmation' = 'manuelle' then 'demande' else 'confirmee' end;
  begin
    insert into public.tenant_bookings (boutique_id, ref, prestation_id, prestation, debut, fin, statut, client, suivi_hash, idem_key)
    values (p_boutique_id, p_ref, p_prestation_id,
            jsonb_build_object('nom', left(coalesce(v_prod.nom, ''), 160), 'duree', v_duree, 'prix', v_prod.prix),
            p_debut, p_debut + make_interval(mins => v_duree), v_statut, p_client, p_token_hash, p_idem)
    returning ref, statut, debut, fin, prestation into v_row;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'ref_conflict');
  end;
  return jsonb_build_object('ok', true, 'replayed', false, 'ref', v_row.ref, 'statut', v_row.statut,
    'debut', v_row.debut, 'fin', v_row.fin, 'prestation', v_row.prestation);
end;
$$;

-- Annulation par le client (référence + jeton de suivi), dans le délai fixé par la boutique.
create or replace function public.tenant_booking_cancel_v171(p_boutique_id uuid, p_ref text, p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_conf jsonb;
  v_b record;
begin
  if p_boutique_id is null or coalesce(p_ref, '') = '' or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid cancel payload';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 71171));
  select b.id, b.statut, b.debut into v_b from public.tenant_bookings b
   where b.boutique_id = p_boutique_id and b.ref = p_ref and b.suivi_hash = p_token_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_b.statut not in ('demande', 'confirmee') then return jsonb_build_object('ok', false, 'reason', 'not_cancellable'); end if;
  select public.tenant_rdv_conf_v171(s.donnees) into v_conf from public.tenant_settings s where s.boutique_id = p_boutique_id;
  if coalesce((v_conf->>'annulation_client')::boolean, true) is not true then
    return jsonb_build_object('ok', false, 'reason', 'cancel_disabled');
  end if;
  if v_b.debut - now() < make_interval(hours => coalesce((v_conf->>'annulation_heures')::int, 24)) then
    return jsonb_build_object('ok', false, 'reason', 'too_late');
  end if;
  update public.tenant_bookings set statut = 'annulee', maj_le = now(),
         client = client || jsonb_build_object('annule_par', 'client')
   where boutique_id = p_boutique_id and id = v_b.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Changement d'état par le commerçant, transitions contrôlées.
create or replace function public.tenant_booking_set_status_v171(p_boutique_id uuid, p_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_b record;
  v_ok boolean;
  v_avant text;
begin
  if p_boutique_id is null or p_id is null or p_status not in ('confirmee', 'annulee', 'terminee', 'absent') then
    raise exception using errcode = '22023', message = 'Invalid booking status payload';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 71171));
  select b.* into v_b from public.tenant_bookings b where b.boutique_id = p_boutique_id and b.id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  v_ok := (v_b.statut = 'demande' and p_status in ('confirmee', 'annulee'))
       or (v_b.statut = 'confirmee' and p_status in ('terminee', 'absent', 'annulee'));
  if not v_ok then return jsonb_build_object('ok', false, 'reason', 'invalid_transition', 'previous', v_b.statut); end if;
  v_avant := v_b.statut;
  update public.tenant_bookings set statut = p_status, maj_le = now(),
         client = case when p_status = 'annulee' then client || jsonb_build_object('annule_par', 'boutique') else client end
   where boutique_id = p_boutique_id and id = p_id
   returning id, ref, prestation_id, prestation, debut, fin, statut, client, cree_le, maj_le into v_b;
  return jsonb_build_object('ok', true, 'previous', v_avant, 'item', to_jsonb(v_b));
end;
$$;

revoke all on function public.tenant_rdv_conf_v171(jsonb) from public, anon, authenticated;
revoke all on function public.tenant_booking_slots_v171(uuid, text, date) from public, anon, authenticated;
revoke all on function public.tenant_booking_create_v171(uuid, text, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.tenant_booking_cancel_v171(uuid, text, text) from public, anon, authenticated;
revoke all on function public.tenant_booking_set_status_v171(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.tenant_rdv_conf_v171(jsonb) to service_role;
grant execute on function public.tenant_booking_slots_v171(uuid, text, date) to service_role;
grant execute on function public.tenant_booking_create_v171(uuid, text, text, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.tenant_booking_cancel_v171(uuid, text, text) to service_role;
grant execute on function public.tenant_booking_set_status_v171(uuid, uuid, text) to service_role;
