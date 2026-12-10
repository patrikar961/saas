-- CORNER69 V80 — synchronise les changements d'affectation avec le GPS live.
-- À appliquer après V79. Une réaffectation ou un retrait de tournée purge
-- la position précédente et partage le verrou boutique avec les RPC GPS.
begin;

create or replace function public.tenant_courier_tour_replace(
  p_boutique_id uuid,
  p_upserts jsonb,
  p_remove_order_ids uuid[] default '{}'::uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_item record;
  v_saved integer := 0;
  v_removed integer := 0;
begin
  if p_boutique_id is null or jsonb_typeof(coalesce(p_upserts, '[]'::jsonb)) <> 'array' then
    raise exception using errcode = '22023', message = 'Invalid tour payload';
  end if;
  if jsonb_array_length(coalesce(p_upserts, '[]'::jsonb)) > 200
     or coalesce(cardinality(p_remove_order_ids), 0) > 200 then
    raise exception using errcode = '22023', message = 'Tour payload too large';
  end if;

  -- Ordre commun : verrou GPS boutique, puis verrou de tournée historique.
  -- Les RPC geo-live ne peuvent plus valider une affectation en parallèle.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 53053));

  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_upserts, '[]'::jsonb))
      as x(order_id uuid, courier_id uuid, position integer)
    group by courier_id, position
    having count(*) > 1
  ) then
    raise exception using errcode = '23505', message = 'Duplicate tour position';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_upserts, '[]'::jsonb))
      as x(order_id uuid, courier_id uuid, position integer)
    join public.tenant_order_assignments a
      on a.boutique_id = p_boutique_id
     and a.courier_id = x.courier_id
     and a.position = x.position
     and a.order_id <> x.order_id
    where not (a.order_id = any(coalesce(p_remove_order_ids, '{}'::uuid[])))
      and not exists (
        select 1 from jsonb_to_recordset(coalesce(p_upserts, '[]'::jsonb))
          as y(order_id uuid) where y.order_id = a.order_id
      )
  ) then
    raise exception using errcode = '23505', message = 'Tour position already occupied';
  end if;

  for v_item in
    select * from jsonb_to_recordset(coalesce(p_upserts, '[]'::jsonb))
      as x(order_id uuid, courier_id uuid, position integer)
  loop
    if v_item.order_id is null or v_item.courier_id is null
       or v_item.position is null or v_item.position < 1 or v_item.position > 9999 then
      raise exception using errcode = '22023', message = 'Invalid tour item';
    end if;
    if not exists (
      select 1 from public.tenant_couriers c
      where c.boutique_id = p_boutique_id and c.id = v_item.courier_id and c.actif
    ) then
      raise exception using errcode = '23503', message = 'Courier unavailable';
    end if;
    if not exists (
      select 1 from public.tenant_orders o
      where o.boutique_id = p_boutique_id and o.id = v_item.order_id
        and coalesce(o.client->>'mode', 'livraison') = 'livraison'
        and coalesce(o.statut, '') not in ('annulee', 'archivee', 'livree')
    ) then
      raise exception using errcode = '23503', message = 'Order unavailable for tour';
    end if;
  end loop;

  -- Retirer une commande de tournée révoque immédiatement sa position live.
  if coalesce(cardinality(p_remove_order_ids), 0) > 0 then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = any(p_remove_order_ids);
    delete from public.tenant_order_assignments
    where boutique_id = p_boutique_id and order_id = any(p_remove_order_ids);
    get diagnostics v_removed = row_count;
  end if;

  -- Une nouvelle affectation ou un changement de livreur purge l'ancienne
  -- position. Un simple réordonnancement du même livreur la conserve.
  delete from public.tenant_courier_live_positions p
  where p.boutique_id = p_boutique_id
    and exists (
      select 1
      from jsonb_to_recordset(coalesce(p_upserts, '[]'::jsonb))
        as x(order_id uuid, courier_id uuid, position integer)
      where x.order_id = p.order_id
        and not exists (
          select 1 from public.tenant_order_assignments a
          where a.boutique_id = p_boutique_id
            and a.order_id = x.order_id
            and a.courier_id = x.courier_id
        )
    );

  insert into public.tenant_order_assignments
    (boutique_id, order_id, courier_id, position, maj_le)
  select p_boutique_id, x.order_id, x.courier_id, x.position, now()
  from jsonb_to_recordset(coalesce(p_upserts, '[]'::jsonb))
    as x(order_id uuid, courier_id uuid, position integer)
  on conflict (boutique_id, order_id) do update
    set courier_id = excluded.courier_id,
        position = excluded.position,
        maj_le = excluded.maj_le;
  get diagnostics v_saved = row_count;

  return jsonb_build_object('enregistres', v_saved, 'retires', v_removed);
end;
$$;

revoke all on function public.tenant_courier_tour_replace(uuid, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.tenant_courier_tour_replace(uuid, jsonb, uuid[]) to service_role;
comment on function public.tenant_courier_tour_replace(uuid, jsonb, uuid[]) is
  'CORNER69 V80: modifie les affectations sous verrou GPS boutique et purge les positions lors d’une réaffectation/retrait.';

commit;
