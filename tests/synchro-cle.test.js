const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../app/synchro-cle.js");

test("genererCleFamille et genererFamilleId : tailles", () => {
  assert.equal(S.genererCleFamille().length, 32);
  assert.equal(S.genererFamilleId().length, 22);
});

test("chiffrer puis dechiffrer rend l'objet", async () => {
  const { cleChiffrement: c } = await S.deriverCles(S.genererCleFamille());
  const o = { a: 1, b: "é" };
  assert.deepEqual(await S.dechiffrer(c, await S.chiffrer(c, o)), o);
});

test("deux chiffrements du même objet diffèrent", async () => {
  const { cleChiffrement: c } = await S.deriverCles(S.genererCleFamille());
  assert.notEqual(await S.chiffrer(c, { a: 1 }), await S.chiffrer(c, { a: 1 }));
});

test("un paquet altéré est rejeté", async () => {
  const { cleChiffrement: c } = await S.deriverCles(S.genererCleFamille());
  const p = await S.chiffrer(c, { a: 1 });
  const i = p.length - 3;
  const alt = p.slice(0, i) + (p[i] === "A" ? "B" : "A") + p.slice(i + 1);
  await assert.rejects(S.dechiffrer(c, alt));
});

test("dérivation déterministe et dépendante de K", async () => {
  const K = S.genererCleFamille();
  const a = await S.deriverCles(K), b = await S.deriverCles(K);
  assert.equal(a.jeton, b.jeton);
  assert.equal(await S.idEnregistrement(a.cleNoms, "p_journee"), await S.idEnregistrement(b.cleNoms, "p_journee"));
  const d = await S.deriverCles(S.genererCleFamille());
  assert.notEqual(a.jeton, d.jeton);
  assert.notEqual(await S.idEnregistrement(a.cleNoms, "p_journee"), await S.idEnregistrement(d.cleNoms, "p_journee"));
  assert.equal(Buffer.from(a.jeton, "base64url").length, 32);
});

test("idEnregistrement ne révèle pas le nom", async () => {
  const { cleNoms } = await S.deriverCles(S.genererCleFamille());
  assert.ok(!(await S.idEnregistrement(cleNoms, "p_journee")).includes("journee"));
});

test("empreinte : SHA-256 du jeton en base64url", async () => {
  const { jeton } = await S.deriverCles(S.genererCleFamille());
  const attendu = require("node:crypto").createHash("sha256").update(jeton).digest("base64url");
  assert.equal(await S.empreinte(jeton), attendu);
});

test("lien : aller-retour, formes acceptées, refus", () => {
  const K = S.genererCleFamille(), id = S.genererFamilleId();
  const lien = S.lienRelier("https://x.test/app/", id, K);
  assert.equal(lien, "https://x.test/app/#relier=" + id + "." + Buffer.from(K).toString("base64url"));
  for (const t of [lien, lien.slice(lien.indexOf("#")), "  " + id + "." + Buffer.from(K).toString("base64url") + " "]) {
    const r = S.lireLienRelier(t);
    assert.equal(r.familleId, id);
    assert.deepEqual([...r.K], [...K]);
  }
  assert.equal(S.lireLienRelier("n'importe quoi"), null);
  assert.equal(S.lireLienRelier(id + "." + Buffer.from(K.slice(0, 31)).toString("base64url")), null);
});

// 🆘 : ce que le service worker du téléphone affiche
const TITRE_GENERIQUE = "🆘 Besoin d’aide sur la tablette";
const alerteExemple = { type: "aide", prenom: "Prénom", routine: "Routine du matin", tache: "Mettre ses chaussures", heure: "08:12" };

test("contenuNotification : titre exact, tâche puis heure, tag et requireInteraction", () => {
  const { titre, options } = S.contenuNotification(alerteExemple);
  assert.equal(titre, "🆘 Prénom a besoin d’aide — Routine du matin");
  assert.equal(options.body, "Mettre ses chaussures · 08:12");
  assert.equal(options.tag, "acolyte-aide");
  assert.equal(options.requireInteraction, true);
  assert.equal(options.renotify, true);
});

test("contenuNotification : sans tâche, seulement l'heure", () => {
  assert.equal(S.contenuNotification({ ...alerteExemple, tache: null }).options.body, "08:12");
  assert.equal(S.contenuNotification({ ...alerteExemple, tache: "" }).options.body, "08:12");
});

test("contenuNotification : alerte absente ou mal formée → titre générique, sans détail", () => {
  for (const a of [null, undefined, "x", {}, { ...alerteExemple, type: "autre" }, { ...alerteExemple, prenom: 3 }, { ...alerteExemple, routine: "" }]) {
    const { titre, options } = S.contenuNotification(a);
    assert.equal(titre, TITRE_GENERIQUE);
    assert.equal(options.body, undefined);
    assert.equal(options.tag, "acolyte-aide");
    assert.equal(options.requireInteraction, true);
    assert.equal(options.renotify, true);
  }
});

test("notificationDuPaquet : déchiffre avec K lue et rend la notification", async () => {
  const K = S.genererCleFamille();
  const { cleChiffrement } = await S.deriverCles(K);
  const paquet = await S.chiffrer(cleChiffrement, alerteExemple);
  const n = await S.notificationDuPaquet(paquet, async () => ({ familleId: "f", K }));
  assert.deepEqual(n, S.contenuNotification(alerteExemple));
});

test("notificationDuPaquet : mauvaise clé, pas de clé, paquet abîmé, lecture en échec → générique", async () => {
  const K = S.genererCleFamille();
  const { cleChiffrement } = await S.deriverCles(K);
  const paquet = await S.chiffrer(cleChiffrement, alerteExemple);
  const autre = async () => ({ familleId: "f", K: S.genererCleFamille() });
  const cas = [
    [paquet, autre],
    [paquet, async () => null],
    ["pas-un-paquet", async () => ({ familleId: "f", K })],
    [null, async () => ({ familleId: "f", K })],
    [paquet, async () => { throw new Error("idb"); }],
  ];
  for (const [p, lire] of cas) assert.equal((await S.notificationDuPaquet(p, lire)).titre, TITRE_GENERIQUE);
});
