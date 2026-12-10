-- CORNER69 V105 — garantit une position de tournée unique par livreur et boutique.
-- La contrainte est différée à la fin de la transaction pour autoriser les
-- permutations de positions effectuées en plusieurs UPSERT dans le RPC V93.
-- La migration bloque si des doublons préexistants doivent être examinés.
begin;

do $$
begin
  if exists (
    select 1
    from public.tenant_order_assignments
    group by boutique_id, courier_id, position
    having count(*) > 1
  ) then
    raise exception using
      errcode = '23505',
      message = 'V105 blocked: duplicate tour positions already exist for a courier; inspect and repair the affected tours before retrying';
  end if;

  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.tenant_order_assignments'::regclass
      and conname = 'tenant_order_assignments_courier_position_v105_key'
      and (
        contype <> 'u'
        or not condeferrable
        or not condeferred
        or pg_get_constraintdef(oid) not ilike 'UNIQUE (boutique_id, courier_id, position) DEFERRABLE INITIALLY DEFERRED'
      )
  ) then
    raise exception using
      errcode = '55000',
      message = 'V105 blocked: an existing constraint uses the expected name but has a different definition';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.tenant_order_assignments'::regclass
      and conname = 'tenant_order_assignments_courier_position_v105_key'
  ) then
    alter table public.tenant_order_assignments
      add constraint tenant_order_assignments_courier_position_v105_key
      unique (boutique_id, courier_id, position)
      deferrable initially deferred;
  end if;
end;
$$;

comment on constraint tenant_order_assignments_courier_position_v105_key
  on public.tenant_order_assignments is
  'CORNER69 V105: une seule commande par position de tournée pour un livreur et une boutique; contrainte différée pour autoriser les permutations atomiques.';

commit;
