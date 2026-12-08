from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
src = (ROOT / "supabase/functions/tenant-business-api/index.ts").read_text()
checks = {
    "CORS origin is configured explicitly": 'Deno.env.get("ADMIN_ORIGIN")' in src,
    "wildcard CORS configuration rejected": 'configuredOrigin === "*"' in src,
    "foreign browser origins rejected": 'origin !== configuredOrigin' in src,
    "CORS response varies by Origin": '"Vary": "Origin"' in src,
    "only POST and OPTIONS accepted": 'req.method !== "POST"' in src and 'req.method === "OPTIONS"' in src,
    "declared body size limited": 'declaredLength > 32768' in src,
    "actual body size limited": 'byteLength > 32768' in src,
    "malformed JSON rejected": 'Corps JSON invalide.' in src,
    "JWT still verified server-side": 'auth.getUser(token)' in src,
    "membership remains scoped to boutique and user": '.eq("boutique_id", boutique.id).eq("user_id", user.id)' in src,
    "runtime remains gated": 'boutique.central_runtime_status !== "ready"' in src,
    "tenant id remains server-derived": 'boutique_id: boutique.id' in src,
    "no browser-provided tenant id accepted": 'body.boutique_id' not in src,
    "server errors do not leak internals": 'Erreur interne du service métier.' in src,
    "no wildcard origin emitted": '"Access-Control-Allow-Origin": "*"' not in src,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\\n{len(checks)-len(failed)}/{len(checks)} contrôles V45 réussis")
raise SystemExit(1 if failed else 0)
