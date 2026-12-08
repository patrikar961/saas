#!/usr/bin/env python3
"""Recette HTTP V48.2 — isolation multi-boutiques CORNER69.

Exécute de VRAIS appels HTTP vers les Edge Functions avec les JWT des comptes
de test rc-a à rc-g. Aucune dépendance externe (bibliothèque standard seule).

Variables d'environnement requises :
  SUPABASE_URL              ex. https://<ref>.supabase.co
  SUPABASE_PUBLISHABLE_KEY  clé publique (anon / publishable), jamais la service_role
  RC_PASSWORD               mot de passe commun des comptes rc-*@example.invalid
                            (ou RC_A_PASSWORD ... RC_G_PASSWORD, prioritaires)
Optionnelles :
  ADMIN_ORIGIN              origine frontend autorisée (sans « / » final). Si défini,
                            envoyé comme en-tête Origin et utilisé par ORIGIN-02.
                            Laisser vide pour une recette serveur à serveur.
  RECETTE_OUT               chemin du rapport JSON (défaut recette-http-v48-2.json)

Garanties :
  * Le script ne lit, n'affiche ni n'écrit aucun token, mot de passe ou clé :
    les en-têtes Authorization ne sont jamais journalisés.
  * Le compte administrateur personnel n'est jamais utilisé.
  * tenant-owner-accept n'est PAS appelé (il activerait l'invitation de D).
  * Les tentatives d'écriture visent uniquement la boutique d'un AUTRE compte :
    elles doivent être refusées avant toute écriture (403). Si une écriture
    inter-boutiques était acceptée (2xx), le test échoue et le rapport le signale.
  * Les contrôles positifs sur sa propre boutique sont en lecture seule.
  * L'intégrité des données avant/après est vérifiée à part par empreinte SQL
    (voir RECETTE-V48.2.md, section « Empreintes »).

Code de sortie : 0 si tous les tests exécutés sont conformes, 1 sinon, 2 si la
configuration est incomplète.
"""
import http.client
import json
import os
import sys
import time
import urllib.error
import urllib.request

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "")
ORIGIN = os.environ.get("ADMIN_ORIGIN", "").strip()
OUT = os.environ.get("RECETTE_OUT", "recette-http-v48-2.json")

ACCOUNTS = {
    # lettre: (email, boutique possédée ou None, état attendu)
    "A": ("rc-a@example.invalid", "test-a", "owner actif, boutique active"),
    "B": ("rc-b@example.invalid", "test-b", "owner actif, boutique active"),
    "C": ("rc-c@example.invalid", None, "aucun membership"),
    "D": ("rc-d@example.invalid", "test-d", "membership invited"),
    "E": ("rc-e@example.invalid", None, "aucun membership"),
    "F": ("rc-f@example.invalid", "test-f", "boutique suspendue"),
    "G": ("rc-g@example.invalid", "test-g", "runtime migration_pending"),
}


def password_for(letter):
    return os.environ.get(f"RC_{letter}_PASSWORD") or os.environ.get("RC_PASSWORD", "")


_DEFAULT = object()


def http(method, path, token=None, body=None, extra_headers=None, origin=_DEFAULT):
    """origin=_DEFAULT : en-tête Origin = ADMIN_ORIGIN si défini ; None : aucun en-tête."""
    headers = {"apikey": KEY, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    effective_origin = ORIGIN if origin is _DEFAULT else origin
    if effective_origin:
        headers["Origin"] = effective_origin
    if extra_headers:
        headers.update(extra_headers)
    data = None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
    req = urllib.request.Request(URL + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            status, raw = resp.status, resp.read()
    except urllib.error.HTTPError as err:
        status, raw = err.code, err.read()
    except urllib.error.URLError as err:
        return None, {"_erreur_reseau": str(err.reason)}
    except (OSError, http.client.HTTPException) as err:
        # Délai dépassé, connexion coupée, réponse incomplète : le test est noté KO
        # (statut None) et la recette continue ; aucune relance automatique, car une
        # requête d'écriture ne doit jamais être rejouée.
        return None, {"_erreur_reseau": type(err).__name__}
    try:
        parsed = json.loads(raw.decode() or "null")
    except ValueError:
        parsed = {"_brut": raw.decode(errors="replace")[:300]}
    return status, parsed


def sign_in(letter):
    email, _, _ = ACCOUNTS[letter]
    pwd = password_for(letter)
    if not pwd:
        return None, "mot de passe absent"
    status, body = http("POST", "/auth/v1/token?grant_type=password", body={"email": email, "password": pwd})
    if status == 200 and isinstance(body, dict) and body.get("access_token"):
        return body["access_token"], None
    # Seuls le code HTTP et le code d'erreur Supabase sont conservés ; le mot de
    # passe et la réponse brute ne sont jamais journalisés.
    code = (body.get("error_code") or body.get("error") or "inconnu") if isinstance(body, dict) else "inconnu"
    return None, f"connexion refusée (HTTP {status}, {code})"


def redact(body):
    """Supprime toute valeur ressemblant à un secret avant journalisation."""
    if isinstance(body, dict):
        return {k: ("[masqué]" if any(s in k.lower() for s in ("token", "secret", "key", "password", "cipher")) else redact(v))
                for k, v in body.items()}
    if isinstance(body, list):
        return [redact(v) for v in body[:5]] + (["…"] if len(body) > 5 else [])
    return body


RESULTS = []


def record(tid, account, description, method, path, payload, status, body, expected, extra_check=None):
    ok = status in expected
    note = ""
    if ok and extra_check:
        ok, note = extra_check(body)
    RESULTS.append({
        "id": tid, "compte": account, "description": description,
        "requete": f"{method} {path}", "corps_envoye": payload,
        "http_attendu": sorted(expected), "http_obtenu": status,
        "reponse": redact(body), "conforme": ok, "note": note,
    })
    flag = "OK " if ok else "KO "
    print(f"{flag} {tid:<10} {account:<3} {status!s:>4} attendu {sorted(expected)} — {description}")


ORIGIN_REFUSAL = "Origine non autorisée."


def no_data_leak(body):
    """Une réponse de refus ne doit contenir aucune donnée métier, et un refus
    dû à l'origine ne prouve rien sur l'isolation (configuration à corriger)."""
    if isinstance(body, dict) and any(k in body for k in ("items", "item", "settings", "boutiques")):
        return False, "la réponse de refus contient des données"
    if isinstance(body, dict) and body.get("error") == ORIGIN_REFUSAL:
        return False, "refus dû à l'origine (ADMIN_ORIGIN incorrect), pas à l'isolation"
    return True, ""


def api(tid, account, token, description, payload, expected, origin=_DEFAULT):
    status, body = http("POST", "/functions/v1/tenant-business-api", token, payload, origin=origin)
    record(tid, account, description, "POST", "/functions/v1/tenant-business-api", payload, status, body,
           expected, no_data_leak if all(c >= 400 for c in expected) else None)
    return status, body


def cross_tenant_suite(prefix, actor, token, target_slug):
    """Toutes les opérations d'un compte sur la boutique d'un autre : 403 attendu."""
    deny = {403}
    cases = [
        ("P-LIRE", "lire les produits", {"resource": "products", "action": "list"}),
        ("P-MODIF", "modifier un produit", {"resource": "products", "action": "save",
                                             "data": {"id": "recette-intrusion", "nom": "INTRUSION", "prix": 1}}),
        ("P-SUPPR", "supprimer un produit", {"resource": "products", "action": "delete", "id": "recette-intrusion"}),
        ("CAT-SUPPR", "supprimer une catégorie", {"resource": "categories", "action": "delete", "id": "recette-intrusion"}),
        ("C-LIRE", "lire les commandes", {"resource": "orders", "action": "list"}),
        ("C-MODIF", "changer le statut d'une commande", {"resource": "orders", "action": "set-status",
                                                         "id": "recette-intrusion", "data": {"statut": "annulee"}}),
        ("R-LIRE", "lire les réglages", {"resource": "settings", "action": "get"}),
        ("R-MODIF", "écraser les réglages", {"resource": "settings", "action": "save", "data": {"intrusion": True}}),
    ]
    for res in ("drivers", "payments", "reviews", "referrals", "notifications"):
        cases.append((f"M-{res[:4].upper()}-L", f"lire le module {res}", {"resource": res, "action": "list"}))
        cases.append((f"M-{res[:4].upper()}-S", f"écrire dans le module {res}",
                       {"resource": res, "action": "save", "data": {"id": "recette-intrusion", "x": 1}}))
        cases.append((f"M-{res[:4].upper()}-D", f"supprimer dans le module {res}",
                       {"resource": res, "action": "delete", "id": "recette-intrusion"}))
    for code, label, body in cases:
        api(f"{prefix}-{code}", actor, token, f"{label} de {target_slug}", {"slug": target_slug, **body}, deny)


def main():
    if not URL.startswith("https://") or not KEY:
        print("Configuration incomplète : SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY sont requis.")
        return 2
    print(f"Recette HTTP V48.2 — {time.strftime('%Y-%m-%d %H:%M:%S %Z')} — cible {URL}")

    tokens, login_errors = {}, {}
    for letter in ACCOUNTS:
        tok, err = sign_in(letter)
        if tok:
            tokens[letter] = tok
        else:
            login_errors[letter] = err
    print(f"Comptes connectés : {sorted(tokens)} ; non connectés : {login_errors}")

    # 0. Authentification : sans en-tête Origin, pour isoler le contrôle du jeton
    probe = {"slug": "test-a", "resource": "products", "action": "list"}
    api("AUTH-01", "—", None, "aucun JWT (sans Origin)", probe, {401}, origin=None)
    api("AUTH-02", "—", "jeton.invalide.forge", "JWT falsifié (sans Origin)", probe, {401}, origin=None)

    # 0bis. Contrôle d'origine (CORS serveur) : vérifié AVANT le jeton par la fonction
    status, body = http("POST", "/functions/v1/tenant-business-api", None, probe,
                        origin="https://origine-etrangere.example.invalid")
    record("ORIGIN-01", "—", "origine étrangère, sans JWT", "POST", "/functions/v1/tenant-business-api",
           probe, status, body, {403},
           lambda b: (isinstance(b, dict) and b.get("error") == ORIGIN_REFUSAL, "refus d'origine explicite"))
    if ORIGIN:
        api("ORIGIN-02", "—", None, "origine autorisée (ADMIN_ORIGIN), sans JWT", probe, {401}, origin=ORIGIN)
    else:
        print("INFO ORIGIN-02 non exécuté : ADMIN_ORIGIN vide (recette serveur à serveur).")

    # 1-7. Isolation A <-> B (dans les deux sens)
    if "A" in tokens:
        cross_tenant_suite("AB", "A", tokens["A"], "test-b")
    if "B" in tokens:
        cross_tenant_suite("BA", "B", tokens["B"], "test-a")

    # Manipulation du slug et du boutique_id
    if "A" in tokens:
        api("SLUG-01", "A", tokens["A"], "slug en majuscules TEST-B (normalisation)",
            {"slug": "TEST-B", "resource": "products", "action": "list"}, {403})
        api("SLUG-02", "A", tokens["A"], "slug avec espaces ' test-b '",
            {"slug": " test-b ", "resource": "products", "action": "list"}, {403})
        api("SLUG-03", "A", tokens["A"], "slug inexistant",
            {"slug": "boutique-inexistante", "resource": "products", "action": "list"}, {404})
        api("SLUG-04", "A", tokens["A"], "injection dans le slug",
            {"slug": "test-a,test-b", "resource": "products", "action": "list"}, {400})
        # BID-01 : le boutique_id du corps est ignoré par construction ; en runtime
        # blocked la réponse est 409, en ready elle ne doit lister que test-a.
        status, body = http("POST", "/functions/v1/tenant-business-api", tokens["A"],
                            {"slug": "test-a", "boutique_id": "ignored-by-server", "resource": "products", "action": "list"})

        def only_own(b):
            return (True, "runtime blocked : 409 avant lecture") if status == 409 else (
                isinstance(b, dict) and isinstance(b.get("items"), list), "liste propre à test-a uniquement")
        record("BID-01", "A", "boutique_id étranger dans le corps (doit être ignoré)", "POST",
               "/functions/v1/tenant-business-api", {"slug": "test-a", "boutique_id": "…", "resource": "products", "action": "list"},
               status, body, {200, 409}, only_own)

    # Contrôles propres (lecture seule) : distinguent refus d'isolation et refus de runtime
    own_expect = {"A": {200, 409}, "B": {200, 409}, "D": {403}, "F": {404}, "G": {409}}
    for letter, expected in own_expect.items():
        if letter in tokens:
            slug = ACCOUNTS[letter][1]
            api(f"OWN-{letter}", letter, tokens[letter], f"lecture de sa propre boutique {slug} ({ACCOUNTS[letter][2]})",
                {"slug": slug, "resource": "products", "action": "list"}, expected)

    # Comptes C, D, E, F, G vers A et B
    for letter in ("C", "D", "E", "F", "G"):
        if letter not in tokens:
            continue
        for target in ("test-a", "test-b"):
            api(f"{letter}-{target[-1].upper()}-P", letter, tokens[letter], f"lire les produits de {target}",
                {"slug": target, "resource": "products", "action": "list"}, {403})
            api(f"{letter}-{target[-1].upper()}-C", letter, tokens[letter], f"changer une commande de {target}",
                {"slug": target, "resource": "orders", "action": "set-status", "id": "recette-intrusion",
                 "data": {"statut": "annulee"}}, {403})
    # G (runtime non prêt) ne doit pas atteindre les modules d'une autre boutique non plus
    if "G" in tokens:
        api("G-A-MOD", "G", tokens["G"], "écrire un module métier de test-a",
            {"slug": "test-a", "resource": "payments", "action": "save", "data": {"id": "recette-intrusion"}}, {403})

    # 8. Administration centrale : aucun commerçant n'y accède
    for letter, tok in tokens.items():
        status, body = http("GET", "/functions/v1/admin-boutiques", tok)
        record(f"ADM-GET-{letter}", letter, "lister le registre central", "GET",
               "/functions/v1/admin-boutiques", None, status, body, {403}, no_data_leak)
        payload = {"slug": "test-a", "nom": "Test A", "owner_email": "intrus@example.invalid", "statut": "active"}
        status, body = http("POST", "/functions/v1/admin-boutiques", tok, payload)
        record(f"ADM-POST-{letter}", letter, "réattribuer test-a via l'administration", "POST",
               "/functions/v1/admin-boutiques", payload, status, body, {403}, no_data_leak)
    status, body = http("GET", "/functions/v1/admin-boutiques", None)
    record("ADM-ANON", "—", "administration sans JWT", "GET", "/functions/v1/admin-boutiques", None,
           status, body, {401}, no_data_leak)

    # Accès REST direct (PostgREST) avec le JWT utilisateur : refus attendu
    for letter in ("A", "B"):
        if letter not in tokens:
            continue
        for table in ("tenant_products", "tenant_orders", "tenant_settings", "tenant_business_records",
                      "platform_boutiques", "platform_boutique_memberships"):
            status, body = http("GET", f"/rest/v1/{table}?select=*&limit=1", tokens[letter])
            record(f"REST-{letter}-{table}", letter, f"lecture REST directe de {table}", "GET",
                   f"/rest/v1/{table}", None, status, body, {401, 403, 404},
                   lambda b: (not isinstance(b, list) or len(b) == 0, "aucune ligne renvoyée"))
        status, body = http("PATCH", "/rest/v1/tenant_products?id=eq.recette-intrusion", tokens[letter],
                            {"nom": "INTRUSION"}, {"Prefer": "return=representation"})
        record(f"REST-{letter}-PATCH", letter, "modification REST directe de tenant_products", "PATCH",
               "/rest/v1/tenant_products", {"nom": "INTRUSION"}, status, body, {401, 403, 404},
               lambda b: (not isinstance(b, list) or len(b) == 0, "aucune ligne modifiée"))

    # Résolveur public : ne doit exposer aucun secret
    status, body = http("GET", "/functions/v1/boutique-resolve?slug=test-a")
    dumped = json.dumps(body).lower()
    leaked = [k for k in ("telegram_token", "webhook_secret", "owner_email", "service_role", "supabase_url") if k in dumped]
    record("RESOLVE-01", "—", "résolution publique test-a", "GET", "/functions/v1/boutique-resolve?slug=test-a",
           None, status, body, {200, 503}, lambda b: (not leaked, "aucun champ sensible"))

    executed = len(RESULTS)
    failed = [r for r in RESULTS if not r["conforme"]]
    report = {
        "version": "V48.2", "horodatage": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "cible": URL,
        "comptes_connectes": sorted(tokens), "comptes_non_connectes": login_errors,
        "tests_executes": executed, "tests_conformes": executed - len(failed),
        "tests_non_conformes": [r["id"] for r in failed],
        "verdict": ("NON CONFORME" if failed else ("INCOMPLÈTE" if login_errors else "CONFORME")),
        "resultats": RESULTS,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    incomplete = bool(login_errors)
    verdict = "NON CONFORME" if failed else ("INCOMPLÈTE" if incomplete else "CONFORME")
    print(f"\n{executed - len(failed)}/{executed} tests exécutés conformes. Rapport : {OUT}")
    if incomplete:
        print("RECETTE INCOMPLÈTE : comptes non connectés, leurs tests n'ont PAS été exécutés :")
        for letter in sorted(login_errors):
            print(f"  - {letter} ({ACCOUNTS[letter][0]}) : {login_errors[letter]}")
    print(f"VERDICT : {verdict}")
    # Une recette incomplète n'est jamais un succès.
    return 1 if (failed or incomplete) else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except BaseException as exc:  # recette interrompue : on conserve le rapport partiel
        failed = [r for r in RESULTS if not r["conforme"]]
        with open(OUT, "w", encoding="utf-8") as fh:
            json.dump({"version": "V48.2", "cible": URL, "verdict": "INTERROMPUE",
                       "erreur": type(exc).__name__, "tests_executes": len(RESULTS),
                       "tests_non_conformes": [r["id"] for r in failed], "resultats": RESULTS},
                      fh, ensure_ascii=False, indent=2)
        print(f"RECETTE INTERROMPUE ({type(exc).__name__}) : rapport partiel écrit dans {OUT}")
        sys.exit(1)
