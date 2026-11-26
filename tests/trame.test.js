// Heure de Paris, comme semaine.test.js.
process.env.TZ = "Europe/Paris";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../app/trame.js");
const S = require("../app/semaine.js");

const estCoucher = it => it.id === "soir";
const TRAME = [
  { type: "repas", id: "petit-dej", heure: "08:00" },
  { type: "routine", id: "shabiller" },
  { type: "repas", id: "dejeuner", heure: "12:00" },
  { type: "repas", id: "gouter", heure: "16:30" },
  { type: "repas", id: "diner", heure: "19:00" },
  { type: "routine", id: "soir" },
];
const PISCINE = { piscine: { jours: [2], heure: "17:15", rythme: null } };
const ids = items => items.map(it => it.id || it.texte);

test("jourDeBase : l'activité du mardi se place à son heure, absente le mercredi", () => {
  assert.deepEqual(ids(T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher)),
    ["petit-dej", "shabiller", "dejeuner", "gouter", "piscine", "diner", "soir"]);
  const p = T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher)[4];
  assert.deepEqual(p, { type: "aventure", id: "piscine", heure: "17:15" });
  assert.ok(!ids(T.jourDeBase(TRAME, PISCINE, "2026-12-2", estCoucher)).includes("piscine"));
});

test("jourDeBase : une semaine sur deux", () => {
  const r = { piscine: { jours: [2], heure: "17:15", rythme: { toutesLes: 2, depuis: "2026-11-30" } } };
  assert.ok(ids(T.jourDeBase(TRAME, r, "2026-12-1", estCoucher)).includes("piscine"));
  assert.ok(!ids(T.jourDeBase(TRAME, r, "2026-12-8", estCoucher)).includes("piscine"));
});

test("jourDeBase : une activité plus tardive que tout se place juste avant le coucher", () => {
  const r = { veillee: { jours: [1, 2, 3, 4, 5, 6, 7], heure: "21:00", rythme: null } };
  const l = ids(T.jourDeBase(TRAME, r, "2026-12-1", estCoucher));
  assert.deepEqual(l.slice(-2), ["veillee", "soir"]);
});

test("jourDeBase : à heure égale, l'ordre des activités est gardé", () => {
  const r = { a: { jours: [2], heure: "10:00", rythme: null }, b: { jours: [2], heure: "10:00", rythme: null } };
  const l = ids(T.jourDeBase(TRAME, r, "2026-12-1", estCoucher));
  assert.ok(l.indexOf("a") < l.indexOf("b"));
});

test("retouches : aller-retour avec ajout, retrait, heure et déplacement", () => {
  const base = T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher);
  const modifie = S.copieProfonde(base);
  modifie.splice(modifie.findIndex(it => it.id === "dejeuner"), 1);
  modifie.find(it => it.id === "piscine").heure = "18:00";
  const [diner] = modifie.splice(modifie.findIndex(it => it.id === "diner"), 1);
  modifie.splice(1, 0, diner);
  modifie.splice(5, 0, { type: "aventure", id: "anniv", heure: "18:30" }, { type: "note", texte: "Gâteau" });
  const r = T.retouchesDepuis(modifie, base);
  assert.deepEqual(T.appliquerRetouches(base, r), modifie);
  assert.equal(r.retraits.length, 1);
  assert.equal(r.ajouts.length, 2);
});

test("retouches : une liste inchangée ne donne rien", () => {
  const base = T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher);
  assert.equal(T.retouchesVides(T.retouchesDepuis(S.copieProfonde(base), base)), true);
  assert.equal(T.retouchesVides(undefined), true);
});

test("retouches : les éléments automatiques sont ignorés des deux côtés", () => {
  const base = T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher);
  const modifie = S.copieProfonde(base);
  modifie.splice(4, 0, { type: "routine", id: "partir", auto: true, pour: "aventure:piscine#0", heure: "16:45" });
  assert.equal(T.retouchesVides(T.retouchesDepuis(modifie, base)), true);
});

test("retouches : la piscine reste juste après le déjeuner quand la trame change", () => {
  const base = T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher);
  const modifie = S.copieProfonde(base);
  const [p] = modifie.splice(4, 1);
  modifie.splice(3, 0, p);
  const r = T.retouchesDepuis(modifie, base);
  assert.deepEqual(r.deplaces, [{ ref: "aventure:piscine#0", apres: "repas:dejeuner#0" }]);
  const trame2 = S.copieProfonde(TRAME);
  trame2.splice(3, 0, { type: "routine", id: "mains" });
  const l = ids(T.appliquerRetouches(T.jourDeBase(trame2, PISCINE, "2026-12-1", estCoucher), r));
  assert.deepEqual(l.slice(2, 6), ["dejeuner", "piscine", "mains", "gouter"]);
});

test("retouches orphelines : ignorées sans erreur", () => {
  const mercredi = T.jourDeBase(TRAME, PISCINE, "2026-12-2", estCoucher);
  const r = { ajouts: [], retraits: ["aventure:piscine#0"], heures: { "aventure:piscine#0": "18:00" }, deplaces: [{ ref: "aventure:piscine#0", apres: null }], preparationsRetirees: [] };
  assert.deepEqual(T.appliquerRetouches(mercredi, r), mercredi);
  const mardi = T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher);
  const r2 = { ajouts: [{ item: { type: "note", texte: "x" }, apres: "repas:brunch#0" }], retraits: [], heures: {}, deplaces: [{ ref: "aventure:piscine#0", apres: "repas:brunch#0" }], preparationsRetirees: [] };
  const l = T.appliquerRetouches(mardi, r2);
  assert.deepEqual(ids(l).filter(x => x !== "x"), ids(mardi));
  assert.ok(ids(l).includes("x"));
});

// --- Préparations avant chaque sortie ---
const estSortie = it => it.type === "aventure" && it.id !== "lecture";
const ECOLE = [
  { type: "repas", id: "petit-dej", heure: "07:30" },
  { type: "aventure", id: "ecole", heure: "08:30" },
  { type: "repas", id: "gouter", heure: "16:30" },
  { type: "aventure", id: "piscine", heure: "18:00" },
  { type: "aventure", id: "anniv", heure: "18:30" },
  { type: "routine", id: "soir" },
];

test("heureMoins : 30 minutes avant, jamais sous minuit", () => {
  assert.equal(T.heureMoins("08:30", 30), "08:00");
  assert.equal(T.heureMoins("09:10", 30), "08:40");
  assert.equal(T.heureMoins("00:10", 30), "00:00");
});

test("placerPreparations : juste avant chaque sortie, une seule pour deux sorties qui se suivent", () => {
  const l = T.placerPreparations(ECOLE, ["partir"], estSortie, []);
  assert.deepEqual(ids(l), ["petit-dej", "partir", "ecole", "gouter", "partir", "piscine", "anniv", "soir"]);
  assert.deepEqual(l[1], { type: "routine", id: "partir", auto: true, pour: "aventure:ecole#0", heure: "08:00" });
  assert.equal(l[4].heure, "17:30");
});

test("placerPreparations : sortie en tête, sortie sans heure", () => {
  const l = T.placerPreparations([{ type: "aventure", id: "parc" }, { type: "routine", id: "soir" }], ["partir"], estSortie, []);
  assert.deepEqual(l[0], { type: "routine", id: "partir", auto: true, pour: "aventure:parc#0" });
});

test("placerPreparations : rien pour une sortie passée ou retirée, rien en double", () => {
  const items = S.copieProfonde(ECOLE);
  items[1].passe = true;
  const l = T.placerPreparations(items, ["partir"], estSortie, ["aventure:piscine#0"]);
  assert.deepEqual(ids(l), ids(ECOLE));
  const une = T.placerPreparations(ECOLE, ["partir"], estSortie, []);
  assert.deepEqual(T.placerPreparations(une, ["partir"], estSortie, []), une);
});

test("resynchroniserPreparations : une préparation faite reste, une non faite suit sa sortie", () => {
  let l = T.placerPreparations(ECOLE, ["partir"], estSortie, []);
  l[1].fait = true;
  l.splice(2, 1); // l'école est retirée
  l.find(it => it.id === "piscine").passe = true; // la piscine est sautée
  l = T.resynchroniserPreparations(l, ["partir"], estSortie, []);
  assert.deepEqual(ids(l), ["petit-dej", "partir", "gouter", "piscine", "partir", "anniv", "soir"]);
  assert.equal(l[4].pour, "aventure:anniv#0");
  assert.deepEqual(T.resynchroniserPreparations(l, ["partir"], estSortie, []), l);
});

// --- Reprise de la semaine type ---
const LUNDI = [
  { type: "repas", id: "petit-dej", heure: "08:00" },
  { type: "routine", id: "shabiller" },
  { type: "routine", id: "partir" },
  { type: "repas", id: "dejeuner", heure: "12:00" },
  { type: "repas", id: "gouter", heure: "16:30" },
  { type: "routine", id: "soir" },
];

test("migrerVersTrame : trame du lundi sans partir, activité avec son heure", () => {
  const st = S.creerSemaineType(LUNDI);
  st["2"] = S.placerSelonHeure(st["2"], { type: "aventure", id: "piscine", heure: "17:15" }, estCoucher);
  const m = T.migrerVersTrame(st, {}, ["partir"], estCoucher);
  assert.ok(!ids(m.trame).includes("partir"));
  assert.equal(m.trame.length, 5);
  assert.deepEqual(m.recurrences.piscine, { jours: [2], heure: "17:15", rythme: null });
  assert.deepEqual(m.aRegarder, []);
});

test("migrerVersTrame : séance sans heure, heure du précédent et signalée", () => {
  const st = S.creerSemaineType(LUNDI);
  st["4"].splice(4, 0, { type: "aventure", id: "seance" });
  const m = T.migrerVersTrame(st, {}, ["partir"], estCoucher);
  assert.equal(m.recurrences.seance.heure, "12:00");
  assert.deepEqual(m.aRegarder.map(a => a.genre), ["heureChoisie"]);
});

test("migrerVersTrame : éléments de certains jours, heures différentes", () => {
  const st = S.creerSemaineType(LUNDI);
  st["3"].push({ type: "choix", options: ["a", "b"] });
  st["6"][3].heure = "12:30";
  const m = T.migrerVersTrame(st, {}, ["partir"], estCoucher);
  assert.deepEqual(m.aRegarder.map(a => a.genre).sort(), ["certainsJours", "heureDifferente"]);
});

test("migrerVersTrame : jours préparés convertis en retouches", () => {
  const st = S.creerSemaineType(LUNDI);
  const pareil = S.copieProfonde(LUNDI);
  const plus = S.copieProfonde(LUNDI);
  plus.splice(5, 0, { type: "aventure", id: "anniv", heure: "17:00" });
  const m = T.migrerVersTrame(st, { "2026-12-1": pareil, "2026-12-2": plus }, ["partir"], estCoucher);
  assert.deepEqual(Object.keys(m.retouches), ["2026-12-2"]);
  assert.equal(m.retouches["2026-12-2"].ajouts.length, 1);
});

test("migrerVersTrame : une semaine type neuve ne plante pas", () => {
  const m = T.migrerVersTrame(S.creerSemaineType(LUNDI), {}, ["partir"], estCoucher);
  assert.ok(m.trame.length > 0);
  assert.doesNotThrow(() => T.migrerVersTrame({}, null, ["partir"], estCoucher));
});

test("retouches : un déplacement juste après un élément ajouté est gardé", () => {
  const base = T.jourDeBase(TRAME, PISCINE, "2026-12-1", estCoucher);
  const modifie = S.copieProfonde(base);
  const [p] = modifie.splice(modifie.findIndex(it => it.id === "piscine"), 1);
  const iDej = modifie.findIndex(it => it.id === "dejeuner");
  modifie.splice(iDej + 1, 0, { type: "note", texte: "N" }, p);
  assert.deepEqual(T.appliquerRetouches(base, T.retouchesDepuis(modifie, base)), modifie);
});

test("resynchroniserPreparations : une préparation non faite suit sa sortie déplacée", () => {
  let l = T.placerPreparations([{ type: "repas", id: "a" }, { type: "repas", id: "dej" }, { type: "aventure", id: "parc" }], ["partir"], estSortie, []);
  assert.deepEqual(ids(l), ["a", "dej", "partir", "parc"]);
  const [parc] = l.splice(3, 1);
  l.splice(1, 0, parc); // le parc passe avant le déjeuner : a, parc, dej, partir
  l = T.resynchroniserPreparations(l, ["partir"], estSortie, []);
  assert.deepEqual(ids(l), ["a", "partir", "parc", "dej"]);
});

// --- Petits défauts de la relecture ---
test("placerPreparations : une préparation faite juste avant une sortie ajoutée lui sert", () => {
  const l = [
    { type: "repas", id: "a" },
    { type: "routine", id: "partir", auto: true, pour: "aventure:parc#0", fait: true },
    { type: "aventure", id: "zoo" },
    { type: "aventure", id: "parc" },
  ];
  assert.deepEqual(ids(T.resynchroniserPreparations(l, ["partir"], estSortie, [])), ["a", "partir", "zoo", "parc"]);
});

test("appliquerRetouches : un ajout sans voisin va avant le coucher", () => {
  const base = T.jourDeBase(TRAME, {}, "2026-12-2", estCoucher);
  const r = { ajouts: [{ item: { type: "note", texte: "x" }, apres: "repas:brunch#0" }], retraits: [], heures: {}, deplaces: [], preparationsRetirees: [] };
  assert.deepEqual(ids(T.appliquerRetouches(base, r, estCoucher)).slice(-2), ["x", "soir"]);
});

test("resynchroniserPreparations : une préparation sautée reste avec la sortie qui la suit", () => {
  let l = T.placerPreparations([{ type: "aventure", id: "parc", heure: "10:00" }, { type: "repas", id: "dej" }, { type: "aventure", id: "parc", heure: "15:00" }], ["partir"], estSortie, []);
  l[3].passe = true; // la préparation du second parc est sautée
  l.splice(1, 1); // le premier parc est retiré
  l = T.resynchroniserPreparations(l, ["partir"], estSortie, []);
  assert.deepEqual(ids(l), ["dej", "partir", "parc"]);
  assert.equal(l[1].passe, true);
});

test("appliquerRetouches : une activité ajoutée à la main qui devient habituelle n'est pas en double", () => {
  const mercredi = { piscine: { jours: [2, 3], heure: "17:15", rythme: null } };
  const r = { ajouts: [{ item: { type: "aventure", id: "piscine", heure: "18:00" }, apres: "repas:gouter#0" }], retraits: [], heures: {}, deplaces: [], preparationsRetirees: [] };
  const l = T.appliquerRetouches(T.jourDeBase(TRAME, mercredi, "2026-12-2", estCoucher), r, estCoucher);
  assert.equal(ids(l).filter(x => x === "piscine").length, 1);
});

test("placerPreparations : l'heure de la préparation ne passe pas avant l'élément d'avant", () => {
  const l = T.placerPreparations([{ type: "repas", id: "a", heure: "08:15" }, { type: "aventure", id: "ecole", heure: "08:30" }], ["partir"], estSortie, []);
  assert.equal(l[1].heure, "08:15");
});

test("migrerVersTrame : des jours abîmés ne plantent pas", () => {
  const st = S.creerSemaineType(LUNDI);
  st["3"] = { oups: true };
  st["4"] = [null, 3, { type: "aventure", id: "piscine", heure: "17:00" }];
  const m = T.migrerVersTrame(st, { "2026-12-1": "abîmé", "2026-12-2": [null] }, ["partir"], estCoucher);
  assert.equal(m.trame.length, 5);
  assert.deepEqual(m.recurrences.piscine.jours, [4]);
});
