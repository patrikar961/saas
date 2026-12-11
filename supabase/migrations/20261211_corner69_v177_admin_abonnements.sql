-- ShopTavitrine V177 — console d'administration : suivi des abonnements et prolongation d'essai.
-- Additive et rejouable. Appelée uniquement par la fonction serveur admin-abonnements (administrateur vérifié).
begin;

-- Prolonge l'essai d'une boutique inscrite seule (ou rouvre un essai après résiliation).
-- Refusé pour une boutique sans abonnement (accès libre, ex. boutiques créées par l'administrateur)
-- et pour un abonnement payé en cours : on ne transforme jamais l'un en l'autre par erreur.
create or replace function public.platform_trial_extend_v177(p_boutique_id uuid, p_jours int)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v public.platform_subscriptions%rowtype;
  v_fin timestamptz;
begin
  if p_jours is null or p_jours < 1 or p_jours > 90 then return jsonb_build_object('ok', false, 'reason', 'invalid_days'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 71177));
  select * into v from public.platform_subscriptions where boutique_id = p_boutique_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_subscription'); end if;
  if v.statut in ('active', 'impayee') then return jsonb_build_object('ok', false, 'reason', 'paid_subscription'); end if;
  v_fin := greatest(coalesce(v.essai_fin, now()), now()) + make_interval(days => p_jours);
  update public.platform_subscriptions set statut = 'essai', essai_fin = v_fin, maj_le = now() where boutique_id = p_boutique_id;
  return jsonb_build_object('ok', true, 'essai_fin', v_fin);
end;
$$;
revoke all on function public.platform_trial_extend_v177(uuid, int) from public, anon, authenticated;
grant execute on function public.platform_trial_extend_v177(uuid, int) to service_role;

commit;
