from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
src = (ROOT / "supabase/functions/tenant-business-api/index.ts").read_text()
checks = {
    "JWT verified server-side": "auth.getUser(token)" in src,
    "membership scoped by boutique and user": '.eq("boutique_id", boutique.id).eq("user_id", user.id)' in src,
    # V224 : propriétaire actif, sinon seulement un administrateur avec une autorisation d'assistance encore valide.
    "membership must be active owner": 'membership.statut === "active" && membership.role === "owner"' in src
        and 'if (!assistanceFin) return fail("Vous n\'êtes pas autorisé à gérer cette boutique.", 403' in src
        and 'platform_assistance_fin_v224' in src and 'admins.includes(user.id)' in src,
    "runtime must be ready": 'boutique.central_runtime_status !== "ready"' in src,
    "boutique id is resolved server-side": 'boutique_id: boutique.id' in src,
    "products scoped on list": '.eq("boutique_id", boutique.id)' in src,
    "orders status constrained": '"en_cours", "confirmee", "preparee", "expediee", "livree", "annulee", "archivee"' in src,
    "no service key accepted from request": 'body.service_role' not in src and 'body.boutique_id' not in src,
    "unknown resources rejected": 'if (!table) return fail("Ressource inconnue."' in src,
    "non-GET mutation uses POST": 'req.method !== "POST"' in src,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\\n{len(checks)-len(failed)}/{len(checks)} contrôles V43 réussis")
raise SystemExit(1 if failed else 0)
