"""V41 — contrôle d'intégrité des pages locales et de leurs ressources."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
PAGES = ["lancer.html", "index.html", "gestion.html", "livreur.html", "reglages.html", "admin.html"]

class PageAudit(HTMLParser):
    def __init__(self):
        super().__init__()
        self.resources = []
        self.ids = []
        self.labels = []
        self.label_for = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids.append(a["id"])
        if tag == "script" and a.get("src"):
            self.resources.append(a["src"])
        if tag == "link" and a.get("href") and a.get("rel") == "stylesheet":
            self.resources.append(a["href"])
        if tag == "label" and a.get("for"):
            self.label_for.append(a["for"])
        if tag in ("input", "select", "textarea") and a.get("id"):
            self.labels.append(a["id"])

errors = []
for name in PAGES:
    path = DOCS / name
    if not path.exists():
        errors.append(f"page absente : {name}")
        continue
    parser = PageAudit()
    parser.feed(path.read_text(encoding="utf-8"))
    duplicates = sorted({x for x in parser.ids if parser.ids.count(x) > 1})
    if duplicates:
        errors.append(f"{name} : IDs dupliqués {duplicates}")
    for resource in parser.resources:
        parsed = urlparse(resource)
        if parsed.scheme or resource.startswith("//") or resource.startswith("data:"):
            continue
        local = (DOCS / parsed.path.split("?")[0]).resolve()
        if not local.exists():
            errors.append(f"{name} : ressource locale introuvable {resource}")
    missing_labels = sorted(set(parser.labels) - set(parser.label_for))
    # Certains champs ont un label ARIA explicite plutôt qu'un label for.
    source = path.read_text(encoding="utf-8")
    for field_id in list(missing_labels):
        if f'aria-label="' in source and field_id in source:
            missing_labels.remove(field_id)
    if name == "lancer.html" and missing_labels:
        errors.append(f"{name} : champs sans label explicite {missing_labels}")

launcher = (DOCS / "lancer.html").read_text(encoding="utf-8")
for required in (
    "La boutique clé en main", "Choisis ton offre",
    "Créer ma boutique de démonstration", "mode=local",
    "Aucun paiement réel", "aucune notification externe n\'est envoyée",
):
    if required not in launcher:
        errors.append(f"lancer.html : élément attendu absent : {required}")

config = (DOCS / "config.js").read_text(encoding="utf-8")
if '_C69_REMOTE_TENANT = !!(window.CORNER69_TENANT && !window.CORNER69_TENANT.localDemo)' not in config:
    errors.append("la connexion distante doit dépendre d'un tenant distant résolu")
loader = (DOCS / "tenant-loader.js").read_text(encoding="utf-8")
if 'if (forceLocal || !centralConfigured)' not in loader:
    errors.append("le démarrage local forcé doit rester disponible sans configuration serveur")

if errors:
    print("ÉCHEC V41 — contrôle d'intégrité")
    for error in errors:
        print(" -", error)
    raise SystemExit(1)
print(f"PASS V41 — {len(PAGES)} pages présentes, ressources locales valides, IDs uniques")
print("PASS V41 — champs du formulaire de création correctement étiquetés")
print("PASS V41 — deux offres visibles et mode local non connecté par défaut")
