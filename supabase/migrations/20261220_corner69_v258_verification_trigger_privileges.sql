-- V258 : cette fonction est un déclencheur interne, pas une RPC publique.
-- Le déclencheur existant continue de s'exécuter, mais les rôles clients
-- ne doivent pas pouvoir appeler directement cette fonction SECURITY DEFINER.
begin;

revoke execute on function public.tenant_verif_files_marquer_v230()
  from public, anon, authenticated;

commit;
