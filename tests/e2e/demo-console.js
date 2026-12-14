"use strict";
/* Aide commune aux tests de la DÉMO LOCALE : depuis l'audit de synchronisation, la démo utilise la
   console du produit (tenant-central-gestion.js) branchée sur le serveur simulé (demo-serveur.js).
   Connexion de démonstration : e-mail pré-rempli, mot de passe « shoptavitrine ». */
async function connexionDemo(p, U, Q, onglet) {
  await p.goto(U + "gestion.html" + Q + (onglet ? "#" + onglet : ""));
  /* V200 : sur téléphone, la barre d'onglets historique est masquée (barre du bas) : on attend la présence, pas la visibilité. */
  await p.waitForSelector("#c46-password, [data-tab]", { timeout: 8000, state: "attached" });
  if (await p.$("#c46-password")) {
    await p.fill("#c46-password", "shoptavitrine");
    await p.click("#c46-login button[type=submit]");
    await p.waitForSelector("[data-tab]", { timeout: 8000, state: "attached" });
  }
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
}
async function enregistrerReglages(p) {
  await p.click('[data-c46="save-settings"]');
  await p.waitForTimeout(700);
}
module.exports = { connexionDemo, enregistrerReglages };
