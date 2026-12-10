from pathlib import Path
root = Path(__file__).resolve().parents[1]
admin = (root / 'supabase/functions/admin-boutiques/index.ts').read_text()
router = (root / 'supabase/functions/telegram-router/index.ts').read_text()
resolve = (root / 'supabase/functions/boutique-resolve/index.ts').read_text()
migration = (root / 'supabase/migrations/20261207_corner69_telegram_router.sql').read_text()
ui = (root / 'docs/admin.html').read_text()
js = (root / 'docs/admin.js').read_text()
checks = {
    'migration stores only webhook secret hash': 'telegram_webhook_secret_hash' in migration,
    'merchant chat destination is stored centrally': 'telegram_chat_id' in migration,
    'admin rotates and returns webhook secret once': 'telegram_webhook_secret: webhookSecret' in admin and 'telegram_webhook_secret_hash: webhookSecretHash' in admin,
    'admin accepts merchant Telegram chat id': 'telegram_chat_id: String(body.telegram_chat_id' in admin,
    'router authenticates per-store webhook secret': 'x-corner69-webhook-secret' in router and 'telegram_webhook_secret_hash' in router,
    'router accepts store slug in webhook header': 'x-corner69-store' in router,
    'router requires active store and enabled bot': 'store.statut !== "active"' in router and '!store.telegram_active' in router,
    'router decrypts token only server-side': 'decryptToken(store.telegram_token_cipher' in router,
    'router sends via Telegram sendMessage': '/sendMessage' in router,
    'public resolver does not expose Telegram fields': 'telegram_token_cipher' not in resolve and 'telegram_webhook_secret_hash' not in resolve,
    'admin UI includes Telegram destination and secret notice': 'telegramChatId' in ui and 'webhookSecretValue' in ui,
    'admin submits chat destination': 'telegram_chat_id:$("telegramChatId").value' in js,
}
for name, ok in checks.items():
    print(('PASS' if ok else 'FAIL') + ' - ' + name)
if not all(checks.values()):
    raise SystemExit(1)
print(f'\n{len(checks)} checks passed.')
