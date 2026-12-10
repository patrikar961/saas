from pathlib import Path
root = Path(__file__).resolve().parents[1]
admin = (root / 'supabase/functions/admin-boutiques/index.ts').read_text()
router = (root / 'supabase/functions/telegram-router/index.ts').read_text()
admin_js = (root / 'docs/admin.js').read_text()
admin_html = (root / 'docs/admin.html').read_text()
migration = (root / 'supabase/migrations/20261207_corner69_telegram_idempotency.sql').read_text()
checks = {
    'existing bot ciphertext is loaded before upsert': 'telegram_token_cipher,telegram_token_iv,telegram_active,telegram_webhook_secret_hash' in admin,
    'existing bot username is preserved on edit': 'telegram_bot_username,owner_email' in admin and 'existing?.telegram_bot_username || ""' in admin,
    'empty bot token preserves existing ciphertext': 'telegram.cipher || existing?.telegram_token_cipher || ""' in admin,
    'webhook secret is not rotated on every edit': 'body.rotate_webhook_secret === true' in admin,
    'new secret is returned only when created': '...(rotateWebhookSecret ? { telegram_webhook_secret: webhookSecret } : {})' in admin,
    'admin can explicitly disable or enable bot': 'if (typeof body.telegram_active === "boolean") row.telegram_active = body.telegram_active' in admin,
    'admin UI exposes bot toggle': 'id="telegramActive"' in admin_html and 'telegram_active:$("telegramActive").checked' in admin_js,
    'admin UI makes secret rotation explicit': 'id="rotateWebhookSecret"' in admin_html and 'rotate_webhook_secret:$("rotateWebhookSecret").checked' in admin_js,
    'router restricts schema and table when supplied': 'body.schema !== "public"' in router and 'body.table !== "commandes"' in router,
    'router only accepts INSERT and UPDATE': '["INSERT", "UPDATE"].includes(event)' in router,
    'UPDATE requires old_record and changed stage': 'if (!oldRecord || Number(oldRecord.etape ?? -1) === Number(record.etape ?? 0)) return null;' in router,
    'router records event idempotency key': 'platform_telegram_events' in router and 'event_key: eventKey' in router,
    'failed delivery releases idempotency claim': 'delete().eq("boutique_slug", slug).eq("event_key", eventKey)' in router,
    'idempotency table has per-store unique key': 'unique (boutique_slug, event_key)' in migration,
    'idempotency table is not browser accessible': 'enable row level security' in migration.lower() and 'revoke all' in migration.lower(),
}
for label, ok in checks.items():
    print(('PASS' if ok else 'FAIL') + ' - ' + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f'\n{len(checks)} hardening checks passed.')
