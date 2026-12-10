-- CORNER69 V101 — indexation des clés étrangères vers un livreur.
-- Additif : accélère les vérifications/cascades lors de la suppression d'un livreur.
-- Aucun changement de données, de droits ou de comportement fonctionnel.
-- À appliquer d'abord en préproduction après revue.
begin;

create index if not exists tenant_courier_sessions_store_courier_idx
  on public.tenant_courier_sessions (boutique_id, courier_id);

create index if not exists tenant_order_notes_store_courier_idx
  on public.tenant_order_notes (boutique_id, courier_id);

create index if not exists tenant_courier_live_positions_store_courier_idx
  on public.tenant_courier_live_positions (boutique_id, courier_id);

commit;
