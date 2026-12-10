from pathlib import Path
root=Path(__file__).resolve().parents[1]
resolver=(root/'supabase/functions/boutique-resolve/index.ts').read_text()
loader=(root/'docs/tenant-loader.js').read_text()
config=(root/'docs/tenant-config.example.js').read_text()
for term in ['searchParams.get("slug")','searchParams.get("host")','eq("hostname", host)','central_runtime_status !== "ready"']:
    assert term in resolver, term
for forbidden in ['telegram_token_cipher','telegram_token_iv','supabase_publishable_key','supabase_url']:
    assert forbidden not in resolver, forbidden
assert 'data.runtime_ready !== true' in loader
assert 'cfg.centralUrl' in loader and 'cfg.centralPublishableKey' in loader
assert 'platformBaseDomain' in config
for page in ['index.html','gestion.html','livreur.html','reglages.html']:
    html=(root/'docs'/page).read_text()
    assert 'tenant-loader.js' in html, page
assert 'forceLocal' in loader and 'centralConfigured' in loader
print('PASS V39 — résolveur central sécurisé et mode local forcé disponible')
