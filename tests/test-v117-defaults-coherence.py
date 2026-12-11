#!/usr/bin/env python3
"""V117 : les valeurs par défaut ne contredisent pas les réglages par défaut (envoi de colis désactivé)."""
import sys
from pathlib import Path
R = Path(__file__).resolve().parents[1]
cat = (R / "docs" / "catalog.js").read_text(encoding="utf-8"); sql = (R / "supabase" / "schema.sql").read_text(encoding="utf-8")
ok = {
 "horaires par défaut = de vrais horaires (plus « Expédition 48 h »)": 'baseline: "Lun–Sam 8h–19h · Dim 9h–13h"' in cat,
 "le jeu d'amorçage SQL est aligné": "Expédition 48 h" not in sql,
 "scripts versionnés ?v=180": "?v=180" in (R / "docs" / "tenant-loader.js").read_text(encoding="utf-8"),
}
bad = [k for k, v in ok.items() if not v]
for k, v in ok.items(): print(("OK   " if v else "FAIL ") + k)
print(f"\n{len(ok)-len(bad)}/{len(ok)}"); sys.exit(1 if bad else 0)
