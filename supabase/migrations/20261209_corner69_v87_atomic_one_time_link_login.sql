-- CORNER69 V87 — authentification, consommation du lien unique et création de session atomiques.
-- La vérification d'expiration est exécutée côté PostgreSQL après prise du verrou boutique.
begin;

create or replace function public.tenant_courier_session_create_v87(
  p_boutique_id uuid,
  p_courier_id uuid,
  p_token_hash text,
  p_expire_at timestamptz,
  p_expected_secret_lookup text,
  p_expected_mode text,
  p_consume_one_time_link boolean
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_courier_active boolean;
  v_mode text;
  v_secret_lookup text;
  v_link_expiry timestamptz;
  v_link_used timestamptz;
begin
  if p_boutique_id is null or p_courier_id is null
     or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
     or p_expected_secret_lookup is null or p_expected_secret_lookup !~ '^[0-9a-f]{64}$'
     or p_expected_mode is null or p_expected_mode not in ('code','password','link')
     or p_consume_one_time_link is distinct from (p_expected_mode = 'link')
     or p_expire_at is null
     or p_expire_at <= clock_timestamp()
     or p_expire_at > clock_timestamp() + interval '12 hours 1 minute' then
    raise exception using errcode = '22023', message = 'Invalid courier session payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select actif, mode_acces, secret_lookup, lien_expire_le, lien_utilise_le
    into v_courier_active, v_mode, v_secret_lookup, v_link_expiry, v_link_used
  from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id
  for update;

  if not found or v_courier_active is distinct from true
     or v_mode is distinct from p_expected_mode
     or v_secret_lookup is distinct from p_expected_secret_lookup then
    return false;
  end if;

  if p_consume_one_time_link then
    if v_mode is distinct from 'link'
       or v_link_used is not null
       or v_link_expiry is null
       or v_link_expiry <= clock_timestamp() then
      return false;
    end if;
    update public.tenant_couriers
    set lien_utilise_le = clock_timestamp(), maj_le = clock_timestamp()
    where boutique_id = p_boutique_id and id = p_courier_id;
  end if;

  insert into public.tenant_courier_sessions
    (token_hash, boutique_id, courier_id, expire_le)
  values (p_token_hash, p_boutique_id, p_courier_id, p_expire_at);

  return true;
end;
$$;

revoke all on function public.tenant_courier_session_create_v87(uuid, uuid, text, timestamptz, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_session_create_v87(uuid, uuid, text, timestamptz, text, text, boolean)
  to service_role;
comment on function public.tenant_courier_session_create_v87(uuid, uuid, text, timestamptz, text, text, boolean) is
  'CORNER69 V87: vérification du secret, consommation du lien unique et création de session atomiques.';

commit;
