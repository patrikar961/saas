-- V48.2 — Retour des boutiques de TEST en runtime « blocked ».
-- NE PAS EXÉCUTER sans l'accord explicite du propriétaire de la plateforme.
-- Portée : uniquement test-a, test-b, test-d, test-f. Aucune autre boutique,
-- aucun compte (le compte administrateur personnel n'est pas concerné).
-- Transactionnel : s'annule si l'état de départ n'est pas celui constaté le
-- 2026-12-08 (4 boutiques en ready) ou si une ligne inattendue serait touchée.

begin;

do $$
declare n int;
begin
  select count(*) into n from public.platform_boutiques
   where slug in ('test-a','test-b','test-d','test-f') and central_runtime_status = 'ready';
  if n <> 4 then
    raise exception 'État de départ inattendu : % boutique(s) de test en ready au lieu de 4. Rien n''est modifié.', n;
  end if;
end $$;

with maj as (
  update public.platform_boutiques
     set central_runtime_status = 'blocked', maj_le = now()
   where slug in ('test-a','test-b','test-d','test-f')
     and central_runtime_status = 'ready'
  returning slug, statut, central_runtime_status
)
select * from maj order by slug;

-- Contrôle : plus aucune boutique en ready sur toute la plateforme.
do $$
declare n int;
begin
  select count(*) into n from public.platform_boutiques where central_runtime_status = 'ready';
  if n <> 0 then raise exception 'Il reste % boutique(s) en ready : annulation.', n; end if;
end $$;

commit;
