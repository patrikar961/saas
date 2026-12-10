-- CORNER69 V70 — sauvegarde atomique des réglages et de la purge GPS.
-- À appliquer par le propriétaire sur Supabase central après revue et recette.
-- La fonction n'est accessible qu'à service_role via tenant-business-api.
begin;

create or replace function public.tenant_setting_gps_enabled(p_data jsonb)
returns boolean
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select case
    when jsonb_typeof(p_data->'suivi_gps_client') = 'boolean'
      then (p_data->>'suivi_gps_client')::boolean
    when jsonb_typeof(p_data->'p_infos'->'suivi_gps_client') = 'boolean'
      then (p_data->'p_infos'->>'suivi_gps_client')::boolean
    when jsonb_typeof(p_data->'infos'->'suivi_gps_client') = 'boolean'
      then (p_data->'infos'->>'suivi_gps_client')::boolean
    else false
  end;
$$;

revoke all on function public.tenant_setting_gps_enabled(jsonb) from public, anon, authenticated;
grant execute on function public.tenant_setting_gps_enabled(jsonb) to service_role;

create or replace function public.tenant_settings_save_atomic(
  p_boutique_id uuid,
  p_donnees jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_before jsonb;
  v_was_enabled boolean;
  v_will_enable boolean;
  v_saved public.tenant_settings%rowtype;
  v_purged integer := 0;
begin
  if p_boutique_id is null or p_donnees is null
     or jsonb_typeof(p_donnees) <> 'object'
     or octet_length(p_donnees::text) > 12000 then
    raise exception using errcode = '22023', message = 'Invalid tenant settings';
  end if;

  -- Sérialise les sauvegardes concurrentes de la même boutique.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select donnees into v_before
  from public.tenant_settings
  where boutique_id = p_boutique_id
  for update;

  v_was_enabled := public.tenant_setting_gps_enabled(coalesce(v_before, '{}'::jsonb));
  v_will_enable := public.tenant_setting_gps_enabled(p_donnees);

  insert into public.tenant_settings (boutique_id, donnees, version, maj_le)
  values (p_boutique_id, p_donnees, 1, now())
  on conflict (boutique_id) do update
    set donnees = excluded.donnees,
        version = public.tenant_settings.version + 1,
        maj_le = excluded.maj_le
  returning * into v_saved;

  -- Purge à chaque bascule et à chaque sauvegarde lorsque le GPS est OFF.
  -- Toute erreur annule aussi l'upsert ci-dessus.
  if v_was_enabled is distinct from v_will_enable or not v_will_enable then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id;
    get diagnostics v_purged = row_count;
  end if;

  return jsonb_build_object(
    'settings', jsonb_build_object(
      'donnees', v_saved.donnees,
      'version', v_saved.version,
      'maj_le', v_saved.maj_le
    ),
    'positions_purgees', v_purged
  );
end;
$$;

revoke all on function public.tenant_settings_save_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.tenant_settings_save_atomic(uuid, jsonb) to service_role;
comment on function public.tenant_settings_save_atomic(uuid, jsonb) is
  'CORNER69 V70: enregistre les réglages et purge les positions GPS dans une transaction unique; appelée par tenant-business-api.';

commit;
