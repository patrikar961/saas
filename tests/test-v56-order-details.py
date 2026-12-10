from pathlib import Path
root = Path(__file__).resolve().parents[1]
ui = (root / 'docs/tenant-central-gestion.js').read_text()
checks = {
    'sélection de commande conservée dans l’état': 'selectedOrderId: ""' in ui,
    'bouton d’ouverture du détail': 'data-c46="toggle-order-detail"' in ui,
    'ouverture et fermeture du détail': 'state.selectedOrderId === selectedId ? "" : selectedId' in ui,
    'lecture des lignes de commande': 'Array.isArray(selected.lignes)' in ui,
    'affichage des quantités': 'line.quantite || line.quantity || line.qte' in ui,
    'affichage des prix unitaires': 'line.prix_unitaire' in ui,
    'coordonnées client consultables': 'client.telephone || client.tel || client.phone' in ui,
    'adresse client consultable': 'client.adresse || client.address' in ui,
    'total enregistré consultable': 'totals.total_ttc' in ui,
    'contenu dynamique échappé contre injection HTML': 'escapeHtml(line.nom || line.name' in ui and 'escapeHtml(client.adresse || client.address' in ui,
}
for label, ok in checks.items():
    print(('OK' if ok else 'FAIL') + ' - ' + label)
print(f'\n{sum(checks.values())}/{len(checks)} contrôles réussis')
raise SystemExit(0 if all(checks.values()) else 1)
