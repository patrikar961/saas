from pathlib import Path
root=Path(__file__).resolve().parents[1]
html=(root/'docs/admin.html').read_text()
js=(root/'docs/admin.js').read_text()
fn=(root/'supabase/functions/admin-boutiques/index.ts').read_text()
sql=(root/'supabase/migrations/20261207_corner69_platform_admin.sql').read_text()
v36=(root/'supabase/migrations/20261208_corner69_central_tenants_v36.sql').read_text()
assert 'admin-config.js' in html and 'admin.js' in html
assert 'data-edit' in js and 'telegram_bot_token' in js
assert 'auth.getUser(token)' in fn and 'ADMIN_USER_IDS' in fn
assert 'AES-GCM' in fn and 'telegram_token_cipher' in fn and 'getMe' in fn
assert 'enable row level security' in sql.lower() and 'revoke all' in sql.lower()
assert 'id="ownerEmail"' in html and 'inviteUserByEmail' in fn
assert 'platform_boutique_memberships' in v36 and 'platform_boutique_domains' in v36
assert 'id="supabaseUrl"' not in html and 'id="publishable"' not in html
assert 'central_runtime_status' in fn and 'runtime multi-boutique central' in fn
print('PASS V36 — console centrale, invitation propriétaire, chiffrement Telegram, RLS registre et blocage runtime contrôlés')
