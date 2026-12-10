-- CORNER69 V96 — lecture transactionnelle de la tournée livreur.
-- Remplace l'assemblage REST multi-requêtes par un instantané SQL unique.
-- Le verrou boutique est partagé avec affectations, sessions, notes et GPS.
begin;

create or replace function public.tenant_courier_tour_read_v96(
  p_boutique_id uuid,
  p_courier_id uuid,
  p_session_token_hash text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_expiry timestamptz;
  v_active boolean;
  v_courier public.tenant_couriers%rowtype;
  v_settings jsonb := '{}'::jsonb;
  v_gps_enabled boolean := false;
  v_result jsonb;
  v_now timestamptz;
begin
  if p_boutique_id is null or p_courier_id is null
     or p_session_token_hash is null
     or p_session_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid courier tour read payload';
  end if;

  -- Même verrou global boutique que V70/V82/V83/V86/V88/V90/V91/V92/V93/V95.
  -- Toutes les mutations qui changent l'accès ou le contenu de la tournée
  -- doivent terminer avant ou après cette lecture, jamais au milieu.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));
  select s.expire_le into v_expiry
  from public.tenant_courier_sessions s
  where s.boutique_id = p_boutique_id
    and s.courier_id = p_courier_id
    and s.token_hash = p_session_token_hash
  for update;
  -- L'expiration est évaluée après toute attente éventuelle sur le verrou de ligne.
  v_now := clock_timestamp();
  if not found or v_expiry <= v_now then
    return null;
  end if;

  select c.* into v_courier
  from public.tenant_couriers c
  where c.boutique_id = p_boutique_id and c.id = p_courier_id
  for update;
  if not found or v_courier.actif is distinct from true then
    return null;
  end if;

  select s.donnees into v_settings
  from public.tenant_settings s
  where s.boutique_id = p_boutique_id;
  v_settings := coalesce(v_settings, '{}'::jsonb);

  -- Même priorité que le réglage côté Edge : clé racine, p_infos, infos.
  if jsonb_typeof(v_settings->'suivi_gps_client') = 'boolean' then
    v_gps_enabled := (v_settings->>'suivi_gps_client')::boolean;
  elsif jsonb_typeof(v_settings#>'{p_infos,suivi_gps_client}') = 'boolean' then
    v_gps_enabled := (v_settings#>>'{p_infos,suivi_gps_client}')::boolean;
  elsif jsonb_typeof(v_settings#>'{infos,suivi_gps_client}') = 'boolean' then
    v_gps_enabled := (v_settings#>>'{infos,suivi_gps_client}')::boolean;
  end if;

  select jsonb_build_object(
    'ok', true,
    'livreur', v_courier.nom,
    'vehicule', v_courier.vehicule,
    'voir_montants', v_courier.voir_montants,
    'voir_articles', v_courier.voir_articles,
    'suivi_gps_client', v_gps_enabled,
    'commandes', coalesce(jsonb_agg(q.commande order by q.position, q.cree_le), '[]'::jsonb)
  ) into v_result
  from (
    select
      a.position,
      o.cree_le,
      (
        jsonb_build_object(
          'ref', o.ref,
          'etape', case o.statut
            when 'en_cours' then 0 when 'confirmee' then 1
            when 'preparee' then 2 when 'expediee' then 3
            when 'livree' then 4 else 0 end,
          'statut', o.statut,
          'cree_le', o.cree_le,
          'tournee_position', a.position,
          'client_nom', left(coalesce(o.client->>'nom', ''), 120),
          'client_tel', left(coalesce(o.client->>'tel', ''), 40),
          'contact_canal', left(coalesce(o.client->>'contact_canal', ''), 20),
          'contact_valeur', left(coalesce(o.client->>'contact_valeur', ''), 120),
          'adresse', left(coalesce(o.client->>'adresse', ''), 200),
          'code_postal', left(coalesce(o.client->>'code_postal', ''), 12),
          'ville', left(coalesce(o.client->>'ville', ''), 80),
          'creneau', left(coalesce(o.client->>'creneau', ''), 40),
          'note', left(coalesce(o.client->>'note', ''), 300),
          'notes_livreur', coalesce((
            select jsonb_agg(
              jsonb_build_object('texte', n.texte, 'date', n.cree_le)
              order by n.cree_le asc
            )
            from (
              select nn.texte, nn.cree_le
              from public.tenant_order_notes nn
              where nn.boutique_id = p_boutique_id
                and nn.order_id = o.id
                and nn.courier_id = p_courier_id
              order by nn.cree_le asc
              limit 100
            ) n
          ), '[]'::jsonb)
        )
        || case when g.order_id is not null then jsonb_build_object(
          'lat', g.lat, 'lng', g.lng, 'adresse_hash', g.adresse_hash
        ) else '{}'::jsonb end
        || case when v_courier.voir_montants then jsonb_build_object(
          'total', case when coalesce(o.totaux->>'total', '') ~ '^-?[0-9]+([.][0-9]+)?$'
            then (o.totaux->>'total')::numeric else 0 end
        ) else jsonb_build_object('montant_masque', true) end
        || case when v_courier.voir_articles then jsonb_build_object(
          'articles', coalesce((
            select jsonb_agg(jsonb_build_object(
              'nom', left(coalesce(x.item->>'nom', ''), 120),
              'qte', case when coalesce(x.item->>'qte', '') ~ '^-?[0-9]+([.][0-9]+)?$'
                and (x.item->>'qte')::numeric <> 0
                then (x.item->>'qte')::numeric else 1 end
            ) order by x.ordinality)
            from (
              select e.value as item, e.ordinality
              from jsonb_array_elements(
                case when jsonb_typeof(o.lignes) = 'array' then o.lignes else '[]'::jsonb end
              ) with ordinality e(value, ordinality)
              order by e.ordinality
              limit 60
            ) x
          ), '[]'::jsonb)
        ) else jsonb_build_object('articles_masques', true) end
      ) as commande
    from public.tenant_order_assignments a
    join public.tenant_orders o
      on o.boutique_id = a.boutique_id and o.id = a.order_id
    left join public.tenant_order_geo g
      on g.boutique_id = a.boutique_id and g.order_id = a.order_id
    where a.boutique_id = p_boutique_id
      and a.courier_id = p_courier_id
      and coalesce(o.client->>'mode', 'livraison') = 'livraison'
      and o.statut not in ('annulee', 'archivee')
      and (o.statut <> 'livree' or o.maj_le > v_now - interval '24 hours')
    order by a.position asc, o.cree_le asc
    limit 200
  ) q;

  return v_result;
end;
$$;

revoke all on function public.tenant_courier_tour_read_v96(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_tour_read_v96(uuid, uuid, text)
  to service_role;
comment on function public.tenant_courier_tour_read_v96(uuid, uuid, text) is
  'CORNER69 V96: lit session, profil livreur, affectations, commandes, notes, géocodage et opt-in GPS dans une transaction unique sous verrou boutique.';

commit;
