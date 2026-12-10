-- CORNER69 V95 — lecture publique des notes atomique avec validation du jeton.
-- La vérification du suivi et la lecture des notes sont sérialisées avec
-- l'ajout des notes livreur (V91/V92) et les opérations boutique partageant le verrou.
begin;

create or replace function public.tenant_courier_tracking_notes_read_v95(
  p_boutique_id uuid,
  p_order_ref text,
  p_tracking_hash text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order_id uuid;
  v_saved_hash text;
  v_result jsonb;
begin
  if p_boutique_id is null
     or p_order_ref is null or length(p_order_ref) < 1 or length(p_order_ref) > 40
     or p_tracking_hash is null or p_tracking_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid public tracking notes payload';
  end if;

  -- Même verrou boutique que la création de note V91/V92.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  -- FOR UPDATE sérialise aussi une rotation concurrente du jeton de suivi.
  select id, suivi_hash
    into v_order_id, v_saved_hash
  from public.tenant_orders
  where boutique_id = p_boutique_id and ref = p_order_ref
  for update;

  if not found or v_saved_hash is distinct from p_tracking_hash then
    return null;
  end if;

  -- Une seule requête SQL construit la réponse et ne révèle que le prénom
  -- public du livreur associé à chaque note, jamais les autres données du compte.
  select jsonb_build_object(
    'ok', true,
    'notes', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'texte', q.texte,
          'date', q.cree_le,
          'livreur', coalesce(nullif(split_part(q.courier_name, ' ', 1), ''), 'Livreur')
        ) order by q.cree_le asc
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from (
    select n.texte, n.cree_le, c.nom as courier_name
    from public.tenant_order_notes n
    left join public.tenant_couriers c
      on c.boutique_id = n.boutique_id and c.id = n.courier_id
    where n.boutique_id = p_boutique_id and n.order_id = v_order_id
    order by n.cree_le asc
    limit 100
  ) q;

  return v_result;
end;
$$;

revoke all on function public.tenant_courier_tracking_notes_read_v95(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_tracking_notes_read_v95(uuid, text, text)
  to service_role;
comment on function public.tenant_courier_tracking_notes_read_v95(uuid, text, text) is
  'CORNER69 V95: vérifie atomiquement le jeton public et lit les notes de suivi dans une réponse unique.';

commit;
