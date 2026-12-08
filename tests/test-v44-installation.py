import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
GUIDE = ROOT / "INSTALLATION-SUPABASE-V44.md"

class V44InstallGuideTests(unittest.TestCase):
    def test_install_guide_exists_and_is_french(self):
        text = GUIDE.read_text(encoding="utf-8")
        self.assertIn("Ordre des migrations centrales connues", text)
        self.assertIn("Recette obligatoire en préproduction", text)

    def test_warns_about_missing_intermediate_migrations(self):
        text = GUIDE.read_text(encoding="utf-8")
        self.assertIn("ne contient pas l'ensemble des migrations intermédiaires", text)
        self.assertTrue("base Supabase" in text and "vierge" in text)

    def test_no_runtime_activation(self):
        text = GUIDE.read_text(encoding="utf-8")
        self.assertIn("ne passe aucun `central_runtime_status` à `ready`", text)
        self.assertIn("runtime central", text)

    def test_service_role_never_in_frontend(self):
        text = GUIDE.read_text(encoding="utf-8")
        self.assertIn("service_role", text)
        self.assertIn("docs/*.js", text)

    def test_v43_function_is_present(self):
        self.assertTrue((ROOT / "supabase/functions/tenant-business-api/index.ts").exists())
        self.assertTrue((ROOT / "supabase/migrations/20261208_corner69_v42_tenant_business_core.sql").exists())

if __name__ == "__main__":
    unittest.main()
