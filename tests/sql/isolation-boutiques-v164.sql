-- ShopTavitrine V164 — test d'isolation entre boutiques (à rejouer en base : tout est annulé à la fin par RAISE).
-- Une boutique B temporaire, son livreur et sa session tentent 22 accès aux données de la boutique « gazier ».
-- Résultat attendu : chaque ligne refusée (not_found / false / inactive / null / erreur) et « ZZ etat A inchange » = true.
do $$
declare vA uuid; vB uuid; oA uuid; refA text; hashA text; cA uuid; cB uuid; hB text := repeat('b',64);
  sA text; payA text; actA boolean; nA int; asgA int; posA int; res jsonb := '{}'; r text;
begin
  select id into vA from platform_boutiques where slug='gazier';
  select id, ref, suivi_hash, statut, client->>'paye_etat' into oA, refA, hashA, sA, payA from tenant_orders where boutique_id=vA and ref='BMPP794PJY';
  select id, actif into cA, actA from tenant_couriers where boutique_id=vA order by cree_le limit 1;
  select count(*) into nA from tenant_order_notes where boutique_id=vA;
  select count(*) into asgA from tenant_order_assignments where boutique_id=vA;
  select count(*) into posA from tenant_courier_live_positions where boutique_id=vA;
  insert into platform_boutiques(slug, nom, statut, central_runtime_status) values ('isolation-test-tmp', 'Isolation', 'active', 'ready') returning id into vB;
  insert into tenant_couriers(boutique_id, nom, actif) values (vB, 'Livreur B', true) returning id into cB;
  insert into tenant_courier_sessions(token_hash, boutique_id, courier_id, expire_le) values (hB, vB, cB, now() + interval '1 hour');
  begin r := tenant_business_order_set_status_atomic_v99(vB, oA, 'livree')::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('01 statut commande A modifiée depuis B', left(r, 160));
  begin r := tenant_business_order_set_payment_v120(vB, oA, true)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('02 paiement commande A modifié depuis B', left(r, 160));
  begin r := tenant_business_order_pcs_codes_v120(vB, oA)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('03 coupons PCS de A lus depuis B', left(r, 160));
  begin r := tenant_courier_delete_if_unused_v82(vB, cA)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('04 livreur de A supprimé depuis B', left(r, 160));
  begin r := tenant_courier_disable_atomic_v82(vB, cA)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('05 livreur de A désactivé depuis B', left(r, 160));
  begin r := tenant_courier_tour_read_v96(vA, cB, hB)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('06 tournée de A lue avec la session du livreur B', left(r, 160));
  begin r := tenant_courier_tour_read_v96(vA, cA, hB)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('07 tournée de A lue avec le livreur A et la session B', left(r, 160));
  begin r := tenant_courier_gps_live_save_v83(vA, oA, cB, hB, 47.2, -1.55, 10)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('08 GPS posé sur la commande A par le livreur B', left(r, 160));
  begin r := tenant_courier_gps_live_save_v83(vB, oA, cB, hB, 47.2, -1.55, 10)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('09 GPS posé sur la commande A depuis la boutique B', left(r, 160));
  begin r := tenant_courier_order_mark_v90(vB, oA, cB, hB, 'expediee', 'livree')::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('10 commande A marquée livrée par le livreur B', left(r, 160));
  begin r := tenant_courier_order_note_create_v91(vB, oA, cB, hB, 'intrusion')::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('11 note ajoutée sur la commande A par le livreur B', left(r, 160));
  begin r := tenant_courier_order_geo_save_v97(vB, oA, cB, hB, 47.2, -1.55, repeat('c',64))::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('12 adresse de la commande A géolocalisée par B', left(r, 160));
  begin r := tenant_courier_tour_replace(vB, jsonb_build_array(jsonb_build_object('order_id', oA, 'courier_id', cB, 'position', 1)), '{}')::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('13 commande A ajoutée à la tournée de B', left(r, 160));
  begin r := tenant_courier_owner_notes_read_v98(vB, refA)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('14 notes de la commande A lues depuis B', left(r, 160));
  begin r := tenant_courier_owner_tour_list_read_v98(vB)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('15 tournées lues depuis B', left(r, 160));
  begin r := tenant_courier_tracking_gps_read_v88(vB, refA, hashA)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('16 suivi GPS de A lu depuis B avec le bon jeton', left(r, 160));
  begin r := tenant_courier_tracking_notes_read_v95(vB, refA, hashA)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('17 notes de suivi de A lues depuis B', left(r, 160));
  begin r := tenant_storefront_referral_mine_v124(vB, refA, hashA)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('18 code parrainage du client de A lu depuis B', left(r, 160));
  begin r := tenant_storefront_review_create_v121(vB, refA, hashA, 5, 'X', 'intrusion test')::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('19 avis déposé sur la commande A depuis B', left(r, 160));
  begin r := tenant_storefront_declare_payment_v120(vB, refA, hashA, 'crypto', repeat('a',64))::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('20 paiement déclaré sur la commande A depuis B', left(r, 160));
  begin r := tenant_courier_session_create_v87(vA, cB, repeat('e',64), now()+interval '1 hour', null, null, false)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('21 session livreur B ouverte sur la boutique A', left(r, 160));
  begin r := tenant_business_referrals_v124(vB)::text; exception when others then r := 'ERREUR ' || sqlstate || ' ' || left(sqlerrm, 60); end;
  res := res || jsonb_build_object('22 parrainages de B (ne doivent rien contenir de A)', left(r, 160));
  -- état de A inchangé ?
  res := res || jsonb_build_object('ZZ etat A inchange', (select statut = sA and coalesce(client->>'paye_etat','') = coalesce(payA,'') from tenant_orders where id = oA)
     and (select actif = actA from tenant_couriers where id = cA)
     and (select count(*) = nA from tenant_order_notes where boutique_id = vA)
     and (select count(*) = posA from tenant_courier_live_positions where boutique_id = vA)
     and (select count(*) = asgA from tenant_order_assignments where boutique_id = vA)
     and not exists (select 1 from tenant_order_assignments where order_id = oA and boutique_id = vB)
     and not exists (select 1 from tenant_courier_sessions where boutique_id = vA and courier_id = cB));
  raise exception 'RESULTATS:%', res::text;
end $$;
