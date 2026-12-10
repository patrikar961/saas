-- CORNER69 V86 — création de session atomique avec désactivation du livreur.
-- La connexion et la révocation utilisent le même verrou boutique.
begin;

create or replace function public.tenant_courier_session_create_v86(
  p_boutique_id uuid,
  p_courier_id uuid,
  p_token_hash text,
  p_expire_at timestamptz
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_courier_active boolean;
begin
  if p_boutique_id is null or p_courier_id is null
     or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
     or p_expire_at is null
     or p_expire_at <= clock_timestamp()
     or p_expire_at > clock_timestamp() + interval '12 hours 1 minute' then
    raise exception using errcode = '22023', message = 'Invalid courier session payload';
  end if;

  -- Même verrou que geo-live, geo-stop et la révocation V82.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select actif into v_courier_active
  from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id
  for update;

  if v_courier_active is distinct from true then
    return false;
  end if;

  insert into public.tenant_courier_sessions
    (token_hash, boutique_id, courier_id, expire_le)
  values
    (p_token_hash, p_boutique_id, p_courier_id, p_expire_at);

  return true;
end;
$$;

revoke all on function public.tenant_courier_session_create_v86(uuid, uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_session_create_v86(uuid, uuid, text, timestamptz)
  to service_role;
comment on function public.tenant_courier_session_create_v86(uuid, uuid, text, timestamptz) is
  'CORNER69 V86: création de session atomique avec désactivation du livreur.';

commit;
