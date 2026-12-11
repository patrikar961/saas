from pathlib import Path


# V169 : la tournée passe par tenant_courier_tour_read_v169, qui DOIT déléguer à la lecture atomique v96
# (mêmes contrôles de session, d'affectation et d'option GPS) et rester réservée au service serveur.
def _v169_delegue_v96():
    from pathlib import Path as _P
    m = _P(__file__).resolve().parent.parent / "supabase/migrations/20261211_corner69_v169_parcours_metier_livreur.sql"
    if not m.exists():
        return False
    s = m.read_text(encoding="utf-8")
    return ("public.tenant_courier_tour_read_v96(p_boutique_id, p_courier_id, p_session_token_hash)" in s
            and "from public, anon, authenticated" in s and "to service_role;" in s and "grant execute" in s
            and s.count("grant execute") == 1)

ROOT = Path(__file__).resolve().parents[1]
mapjs = (ROOT / "docs/livreur-map.js").read_text(encoding="utf-8")
courier = (ROOT / "docs/livreur.js").read_text(encoding="utf-8")
api = (ROOT / "supabase/functions/tenant-courier-api/index.ts").read_text(encoding="utf-8")
checks = {
    "notice explicite quand le commerçant a activé le GPS": "Le commerçant a activé le suivi GPS pour les clients" in mapjs,
    "le partage exige le clic explicite du livreur": "vous appuyez sur « Partager ma position avec les clients »" in mapjs,
    "la permission de géolocalisation est clairement annoncée": "et autorisez la localisation" in mapjs,
    "la notice limite le partage aux livraisons affectées": "qui vous sont affectées" in mapjs,
    "la notice explique l'arrêt en arrière-plan": "passe en arrière-plan" in mapjs,
    "le message OFF garantit une position locale": "Votre position reste locale sur ce téléphone et n’est pas transmise aux clients" in mapjs,
    "la notice se met à jour à chaque montage": "actualiserInfoGps();" in mapjs,
    "le refus distant met aussi à jour la notice": mapjs.count("actualiserInfoGps();") >= 2 and "Le partage GPS est arrêté. Votre position n'est plus partagée avec les clients." in mapjs,
    "le serveur vérifie toujours l'option commerçant dans la lecture atomique de tournée": (('tenant_courier_tour_read_v96' in api) or ('tenant_courier_tour_read_v169' in api and _v169_delegue_v96())) and "suivi_gps_client" in (ROOT / "supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql").read_text(encoding="utf-8"),
    "le serveur limite le GPS à une commande affectée au livreur": "if (!a || a.courier_id !== me.id) return null" in api,
    "le client ne reçoit que les commandes en route": 'found.o.statut !== "expediee"' in api,
    "l'interface centrale transmet l'état réel du réglage": "suiviGpsAutorise: ETAT.serveur && ETAT.suiviGpsClient" in courier,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("OK" if ok else "FAIL") + " - " + name)
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles GPS V75 réussis")
if failed:
    raise SystemExit(1)
