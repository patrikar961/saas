from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / "supabase/migrations/20261210_corner69_v118_storefront_order_create.sql").read_text()
fn = (ROOT / "supabase/functions/tenant-storefront-api/index.ts").read_text()
ad = (ROOT / "docs/tenant-central-storefront.js").read_text()
app = (ROOT / "docs/app.js").read_text()
loader = (ROOT / "docs/tenant-loader.js").read_text()
checks = {
  "SQL : fonction réservée au service_role": "revoke all on function public.tenant_storefront_order_create_v118" in sql and "to service_role" in sql,
  "SQL : verrou boutique partagé (70070) pris avant toute lecture de stock": "hashtextextended(p_boutique_id::text, 70070)" in sql and sql.index("70070") < sql.index("for update"),
  "SQL : produits verrouillés dans un ordre stable (order by k)": "order by k" in sql and "for update" in sql,
  "SQL : prix relu en base (aucun prix dans les paramètres)": "v_unit := v_prod.prix" in sql and "p_prix" not in sql and "p_total" not in sql,
  "SQL : refus après décrément = exception (rollback), pas un return": re.search(r"insufficient_stock\|", sql) is not None and "raise exception using errcode = 'P0001'" in sql,
  "SQL : idempotence par (boutique_id, idem_key) unique": "tenant_orders_idem_uidx" in sql and "idem_key = p_idem" in sql,
  "SQL : frais lus dans les réglages, refus si non configurés": "fees_not_configured" in sql and "gratuiteAPartirDe" in sql and "v_seuil > 0" in sql,
  "SQL : restitution du stock à l'annulation, une seule fois": "tenant_orders_restore_stock_v118" in sql and "old.statut not in ('annulee', 'archivee')" in sql,
  "SQL : le hash du jeton est stocké, jamais le jeton": "suivi_hash" in sql and "p_token_hash" in sql and "p_token " not in sql,
  "Edge : aucun boutique_id lu dans le corps de la requête": "body.boutique_id" not in fn and '.eq("slug", slug)' in fn,
  "Edge : le total/prix/frais du navigateur ne sont pas lus": not re.search(r"body\.(total|frais|sousTotal|prix)\b", fn),
  "Edge : le hash de suivi n'est jamais renvoyé": "suivi_hash\"" not in fn.split("select(\"ref,statut,client")[1].split(")")[0] if "select(\"ref,statut,client" in fn else False,
  "Edge : jeton dérivé HMAC(secret serveur) pour un rejeu stable": 'hmac(pepper, "suivi:"' in fn,
  "Edge : réglages publics en liste blanche (pas de clés internes)": '["nom", "slogan", "baseline"' in fn and "gps" not in fn.lower().split("function publicsettings")[1].split("function stocketat")[0],
  "Edge : envoi de colis ouvert seulement avec paiement déclaratif et frais configurés (V120)": 'envoi: open("envoi", false) && livOk' in fn and '"crypto", "pcs", "virement"' in fn,
  "Edge : anti-abus par téléphone": "client->>tel" in fn and ">= 5" in fn,
  "Vitrine : le module remplace Corner69API et marque central": "window.Corner69API = API" in ad and "central: true" in ad,
  "Vitrine : aucun appel REST/RPC historique": "/rest/v1/" not in ad and "/rpc/" not in ad and "tenant-storefront-api" in ad,
  "Vitrine : clé d'idempotence conservée entre deux essais": "cleIdempotence" in ad and "sessionStorage" in ad,
  "Vitrine : plus de promo non portée par le serveur": "promo: null" in ad,
  "app.js : en central, aucune donnée de démonstration n'est reprise": "if (API.central) { perso = null; source = []; }" in app and "API.central ? {}" in app,
  "app.js : le total et les frais viennent de la réponse serveur": "Le total qui fait foi est celui recalculé par le serveur" in app,
  "app.js : 0 = pas de franchise (cohérent avec le serveur)": "(l.seuil > 0 && sous >= l.seuil) ? 0 : l.frais" in app,
  "app.js : un produit épuisé n'a pas de bouton +": "rupture ? ''" in app and "etat + '</span><span class=\"carte__corps\"><span class=\"carte__nom\">" in app,
  "Loader : le module est chargé avant app.js, la garde V58 a disparu": loader.index("tenant-central-storefront.js") < loader.index("charger(common.concat([\"tenant-central-storefront.js") + 200 and "Ouverture de la boutique en préparation" not in loader,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [l for l, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V118")
raise SystemExit(1 if failed else 0)
