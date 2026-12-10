-- CORNER69 V98 — lectures commerçant atomiques pour tournées et notes.
-- Résolution des références, affectations et notes sous le verrou boutique
-- partagé avec les écritures V70/V82/V91/V92/V93/V95/V96/V97.
begin;

create or replace function public.tenant_courier_owner_tour_list_read_v98(
  p_boutique_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_result jsonb;
begin
  if p_boutique_id is null then
    raise exception using errcode = '22023', message = 'Invalid boutique id';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'ref', o.ref,
      'courier_id', a.courier_id,
      'position', a.position
    ) order by a.courier_id, a.position, o.cree_le
  ), '[]'::jsonb)
  into v_result
  from (
    select aa.boutique_id, aa.order_id, aa.courier_id, aa.position
    from public.tenant_order_assignments aa
    where aa.boutique_id = p_boutique_id
    order by aa.courier_id, aa.position
    limit 500
  ) a
  join public.tenant_orders o
    on o.boutique_id = a.boutique_id and o.id = a.order_id;
  return v_result;
end;
$$;

create or replace function public.tenant_courier_owner_notes_read_v98(
  p_boutique_id uuid,
  p_order_ref text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order_id uuid;
  v_result jsonb;
begin
  if p_boutique_id is null or p_order_ref is null
     or length(btrim(p_order_ref)) < 1 or length(p_order_ref) > 40 then
    raise exception using errcode = '22023', message = 'Invalid notes read payload';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));
  select o.id into v_order_id
  from public.tenant_orders o
  where o.boutique_id = p_boutique_id
    and o.ref = upper(btrim(p_order_ref))
  for update;
  if not found then
    return null;
  end if;
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'texte', n.texte,
      'cree_le', n.cree_le,
      'courier_id', n.courier_id
    ) order by n.cree_le asc
  ), '[]'::jsonb)
  into v_result
  from (
    select nn.texte, nn.cree_le, nn.courier_id
    from public.tenant_order_notes nn
    where nn.boutique_id = p_boutique_id and nn.order_id = v_order_id
    order by nn.cree_le asc
    limit 100
  ) n;
  return v_result;
end;
$$;

revoke all on function public.tenant_courier_owner_tour_list_read_v98(uuid)
  from public, anon, authenticated;
revoke all on function public.tenant_courier_owner_notes_read_v98(uuid, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_owner_tour_list_read_v98(uuid)
  to service_role;
grant execute on function public.tenant_courier_owner_notes_read_v98(uuid, text)
  to service_role;
comment on function public.tenant_courier_owner_tour_list_read_v98(uuid) is
  'CORNER69 V98: instantané boutique des affectations et références de commandes sous verrou partagé.';
comment on function public.tenant_courier_owner_notes_read_v98(uuid, text) is
  'CORNER69 V98: résolution de commande et lecture ordonnée des notes sous verrou boutique partagé.';

commit;
