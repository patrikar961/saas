from pathlib import Path
root=Path(__file__).resolve().parents[1]
admin=(root/'supabase/functions/admin-boutiques/index.ts').read_text()
html=(root/'docs/admin.html').read_text()
assert 'verify_connection' not in admin
assert 'supabaseUrl' not in html and 'publishable' not in html
assert 'central_runtime_status' in admin
print('PASS V36 — ancien préflight par projet client retiré, activation conditionnée au runtime central')
