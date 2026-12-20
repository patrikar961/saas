#!/usr/bin/env python3
"""V248 — apparence liée à la vitrine et vrais logos des canaux client."""

from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "docs" / "tenant-central-gestion.js").read_text(encoding="utf-8")


class DashboardThemeAndChannelIcons(unittest.TestCase):
    def test_dashboard_follows_storefront_palette_by_default(self):
        self.assertIn('k === "boutique" ? "Suivre ma vitrine"', SOURCE)
        self.assertIn('COULEURS_TDB[st.dashboard_palette] ? st.dashboard_palette : "boutique"', SOURCE)
        self.assertIn('T.palettes && T.palettes[st.theme] ? st.theme', SOURCE)
        self.assertIn('appliquerCouleursTdb(st.dashboard_palette || "boutique")', SOURCE)

    def test_dashboard_can_keep_an_independent_palette(self):
        self.assertIn('parsed[cle] = sel.value', SOURCE)
        self.assertIn('if (p && p.fond)', SOURCE)

    def test_client_channel_preview_uses_real_svg_logos(self):
        self.assertIn('window.Corner69Contacts.logo(c[0], 16)', SOURCE)
        self.assertNotIn('var ICO2 = { telegram: "✈️", whatsapp: "💬", sms: "📱", phone: "📞" }', SOURCE)
        self.assertIn('.c46-sheet-chips span i svg{display:block;width:16px;height:16px}', SOURCE)


if __name__ == "__main__":
    unittest.main()
