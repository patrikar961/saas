from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
supabase = (ROOT / "docs" / "supabase.js").read_text(encoding="utf-8")
app = (ROOT / "docs" / "app.js").read_text(encoding="utf-8")

checks = {
    "tracking token requires Web Crypto": "typeof window.crypto.getRandomValues !== \"function\"" in supabase and "window.crypto.getRandomValues(octets)" in supabase,
    "tracking token fails closed": "Math.random" not in supabase[supabase.find("function jeton("):supabase.find("var API =")],
    "order reference requires secure API token": "typeof API.jeton !== \"function\"" in app,
    "order reference has no Math.random fallback": "Math.random().toString(16)" not in app[app.find("function uid("):app.find("/* =======================================================\n     MESSAGES")],
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
print(f"\\n{sum(checks.values())}/{len(checks)} contrôles V49")
if not all(checks.values()):
    raise SystemExit(1)
