/* =========================================================
   CORNER69 — CATALOGUE PARTAGÉ
   Source unique de vérité pour : le seed SQL (Supabase),
   la démo locale (index.html sans configuration) et la
   vitrine GitHub Pages.
   Aucun secret ici : un catalogue est public par nature.
   ========================================================= */

var CORNER69_CATEGORIES = [
  { id: "cafes-grains",  nom: "Cafés en grains",   emoji: "☕", position: 1 },
  { id: "moulu",         nom: "Moulu",             emoji: "🌀", position: 2 },
  { id: "capsules",      nom: "Capsules",          emoji: "💊", position: 3 },
  { id: "thes",          nom: "Thés & infusions",  emoji: "🍵", position: 4 },
  { id: "accessoires",   nom: "Accessoires",       emoji: "⚙️", position: 5 },
  { id: "coffrets",      nom: "Coffrets & abos",   emoji: "🎁", position: 6 }
];

var CORNER69_PRODUITS = [
  {
    id: "ethiopie-yirgacheffe", nom: "Éthiopie Yirgacheffe", rayon: "cafes-grains",
    emoji: "☕", format: "250 g", prix: 12.90, stock: "disponible",
    badge: "Torréfié cette semaine", note: 4.8, avis: 126,
    description: "Origine unique, lavé. Notes de jasmin, citron confit et bergamote. Torréfaction claire, idéale en filtre ou en Chemex.",
    options: [
      { id: "250", nom: "250 g", prix: 12.90 },
      { id: "250x2", nom: "250 g ×2", prix: 25.80 },
      { id: "1000", nom: "1 kg", prix: 44.90 }
    ],
    medias: []
  },
  {
    id: "colombie-huila", nom: "Colombie Huila", rayon: "cafes-grains",
    emoji: "☕", format: "250 g", prix: 10.90, stock: "disponible",
    badge: "", note: 4.7, avis: 98,
    description: "Vallée du Huila, lavé. Cacao, noisette et une acidité douce. Le café de tous les jours, qui pardonne aussi l'expresso.",
    options: [
      { id: "250", nom: "250 g", prix: 10.90 },
      { id: "1000", nom: "1 kg", prix: 38.00 }
    ],
    medias: []
  },
  {
    id: "bresil-cerrado", nom: "Brésil Cerrado", rayon: "cafes-grains",
    emoji: "🫘", format: "250 g", prix: 9.90, stock: "disponible",
    badge: "", note: 4.6, avis: 74,
    description: "Naturel, non lavé. Noix du Brésil, chocolat au lait, corps rond. La base parfaite d'un assemblage maison.",
    options: [
      { id: "250", nom: "250 g", prix: 9.90 },
      { id: "1000", nom: "1 kg", prix: 34.50 }
    ],
    medias: []
  },
  {
    id: "decaf-brume-matin", nom: "Décaféiné du matin", rayon: "cafes-grains",
    emoji: "🌙", format: "250 g", prix: 11.50, stock: "disponible",
    badge: "Sans caféine", note: 4.5, avis: 41,
    description: "Décaféiné à l'eau, sans solvant. Caramel, amande fraîche. Tout le goût, aucune veille.",
    options: [
      { id: "250", nom: "250 g", prix: 11.50 }
    ],
    medias: []
  },
  {
    id: "moulu-italienne", nom: "Moulu italienne", rayon: "moulu",
    emoji: "🌀", format: "250 g", prix: 11.20, stock: "disponible",
    badge: "", note: 4.6, avis: 63,
    description: "Mouture fine, calibrée pour cafetière italienne. Assemblage 70 % arabica / 30 % robusta, crema dense.",
    options: [
      { id: "250", nom: "250 g", prix: 11.20 },
      { id: "500", nom: "500 g", prix: 20.40 }
    ],
    medias: []
  },
  {
    id: "moulu-filtre-maison", nom: "Moulu filtre maison", rayon: "moulu",
    emoji: "🌀", format: "250 g", prix: 10.40, stock: "disponible",
    badge: "", note: 4.5, avis: 52,
    description: "Mouture moyenne pour filtre, V60 ou piston. Prêt à passer, directement dans le porte-filtre.",
    options: [
      { id: "250", nom: "250 g", prix: 10.40 },
      { id: "500", nom: "500 g", prix: 18.90 }
    ],
    medias: []
  },
  {
    id: "capsules-50", nom: "Capsules compatibles ×50", rayon: "capsules",
    emoji: "💊", format: "50 capsules", prix: 19.90, stock: "disponible",
    badge: "Lot de 50", note: 4.3, avis: 88,
    description: "Capsules compatibles machines à capsules, aluminium recyclable. Assemblage équilibré, intensité 7/13.",
    options: [
      { id: "50", nom: "50 capsules", prix: 19.90 },
      { id: "100", nom: "100 capsules", prix: 36.00 }
    ],
    medias: []
  },
  {
    id: "the-vert-sencha", nom: "Thé vert Sencha", rayon: "thes",
    emoji: "🍵", format: "100 g", prix: 14.50, stock: "disponible",
    badge: "", note: 4.8, avis: 57,
    description: "Récolte de printemps, feuilles roulées à la main. Infusion végétale, légèrement umami, sans amertume.",
    options: [
      { id: "100", nom: "100 g", prix: 14.50 }
    ],
    medias: []
  },
  {
    id: "infusion-nuit-calme", nom: "Infusion Nuit calme", rayon: "thes",
    emoji: "🌿", format: "80 g", prix: 12.00, stock: "disponible",
    badge: "", note: 4.7, avis: 36,
    description: "Tilleul, verveine, camomille et fleur d'oranger. Mélange maison pour la fin de journée.",
    options: [
      { id: "80", nom: "80 g", prix: 12.00 }
    ],
    medias: []
  },
  {
    id: "moulin-manuel-acier", nom: "Moulin manuel acier", rayon: "accessoires",
    emoji: "⚙️", format: "Inox brossé", prix: 49.00, stock: "disponible",
    badge: "", note: 4.9, avis: 112,
    description: "Meules coniques en acier trempé, réglage cranté du filtre à l'espresso. Corps en inox, manivelle pliable.",
    options: [
      { id: "std", nom: "Inox brossé", prix: 49.00 },
      { id: "noir", nom: "Noir mat", prix: 54.00 }
    ],
    medias: []
  },
  {
    id: "cafetiere-piston-600", nom: "Cafetière à piston 600 ml", rayon: "accessoires",
    emoji: "🫖", format: "600 ml", prix: 32.00, stock: "disponible",
    badge: "", note: 4.4, avis: 45,
    description: "Verre borosilicate, filtre inox à double maille, poignée amovible. Pour 3 à 4 tasses.",
    options: [
      { id: "600", nom: "600 ml", prix: 32.00 },
      { id: "1000", nom: "1 L", prix: 39.00 }
    ],
    medias: []
  },
  {
    id: "coffret-decouverte", nom: "Coffret découverte", rayon: "coffrets",
    emoji: "🎁", format: "4 × 100 g", prix: 34.00, stock: "disponible",
    badge: "Idée cadeau", note: 4.8, avis: 39,
    description: "Quatre origines en 100 g, en boîte métal. Idéal pour trouver son café avant de passer au kilo.",
    options: [
      { id: "4x100", nom: "4 × 100 g", prix: 34.00 }
    ],
    medias: []
  },
  {
    id: "abonnement-decouverte", nom: "Abonnement découverte", rayon: "coffrets",
    emoji: "📦", format: "1 envoi / mois", prix: 24.90, stock: "disponible",
    badge: "Sans engagement", note: 4.9, avis: 67,
    description: "Une origine différente chaque mois, torréfiée le jour de l'envoi. Pause ou arrêt à tout moment.",
    options: [
      { id: "1", nom: "1 mois", prix: 24.90 },
      { id: "3", nom: "3 mois", prix: 69.00 }
    ],
    medias: []
  },
  {
    id: "pack-du-comptoir", nom: "Pack du comptoir", rayon: "coffrets",
    emoji: "🎉", format: "1 kg + moulin", prix: 76.00, stock: "rupture",
    badge: "Épuisé", note: 4.7, avis: 28,
    description: "Un kilo d'assemblage maison et le moulin manuel acier. Le kit complet pour démarrer.",
    options: [
      { id: "std", nom: "1 kg + moulin", prix: 76.00 }
    ],
    medias: []
  }
];

var CORNER69_REGLAGES = {
  id: "boutique",
  nom: "CORNER69",
  slogan: "Café de spécialité — Lorient",
  baseline: "Livraison 22 / 29 / 56 · Expédition 48 h",
  accroche: "Torréfié le jour même. Commandez la veille, on torréfie pour vous.",
  theme: "nuit-cafe",
  mini_app: "Corner69_bot/app",
  contact: [],
  livraison: {
    mode: "livraison",
    frais: 3.50,
    gratuiteAPartirDe: 45,
    minimum: 15,
    envoiFrais: 5.90,
    envoiGratuitAPartirDe: 60,
    creneaux: ["12h–14h", "18h–20h30"],
    zone: "Lorient, Lanester, Ploemeur, Larmor-Plage"
  },
  etapes: [
    { cle: "recue",    label: "Commande reçue",          emoji: "🧾", texte: "Nous avons bien reçu votre commande." },
    { cle: "preparee", label: "Commande en préparation", emoji: "📦", texte: "Votre commande est validée par la boutique et en cours de préparation." },
    { cle: "prete",    label: "Prête / en tournée",      emoji: "🛵", texte: "Votre commande est prête pour la remise ou la suite de son acheminement." },
    { cle: "route",    label: "En route vers vous",      emoji: "🎯", texte: "Le livreur arrive dans quelques minutes." },
    { cle: "livree",   label: "Livrée",                  emoji: "✅", texte: "Commande livrée. Merci et à bientôt !" }
  ],
  infos: {
    horaires: "Lun–Sam 8h–19h · Dim 9h–13h",
    retrait: "Retrait boutique : 12 rue du Port, Lorient",
    paiement: "Paiement à la remise ou au retrait.",
    retour: "14 jours pour changer d'avis, produit non ouvert."
  }
};
