// Trame de journée : logique pure (aucun accès au DOM ni au stockage),
// chargée après semaine.js et testée sous Node (tests/trame.test.js).
// Un jour = la trame + les activités qui tombent ce jour-là, puis ses
// retouches éventuelles, puis les préparations avant chaque sortie.

if (typeof module !== "undefined" && typeof copieProfonde === "undefined") {
  Object.assign(globalThis, require("./semaine.js"));
}

// Ref : désigne un élément par sa clé et son rang parmi les éléments de
// même clé (deux infos identiques comptent pour deux).
function refsDe(items) {
  const vus = {};
  return items.map(it => {
    const c = cleComparaison(it);
    vus[c] = (vus[c] || 0) + 1;
    return c + "#" + (vus[c] - 1);
  });
}

function jourDeBase(trame, recurrences, cleJour, estCoucher) {
  let items = copieProfonde(trame || []);
  const jour = jourSemaineDe(cleJour);
  const activites = Object.keys(recurrences || {})
    .map(id => ({ id, r: recurrences[id] }))
    .filter(({ r }) => r && (r.jours || []).includes(jour) && tombeCeJour(r.rythme, cleJour));
  // Tri stable : à heure égale, l'ordre des clés est gardé.
  activites.sort((a, b) => (a.r.heure || "99:99") < (b.r.heure || "99:99") ? -1 : (a.r.heure || "99:99") > (b.r.heure || "99:99") ? 1 : 0);
  activites.forEach(({ id, r }) => {
    const entree = { type: "aventure", id };
    if (r.heure) entree.heure = r.heure;
    items = placerSelonHeure(items, entree, estCoucher);
  });
  return items;
}

function retouchesVides(r) {
  if (!r) return true;
  return !(r.ajouts || []).length && !(r.retraits || []).length && !Object.keys(r.heures || {}).length
    && !(r.deplaces || []).length && !(r.preparationsRetirees || []).length;
}

function nouvellesRetouches() {
  return { ajouts: [], retraits: [], heures: {}, deplaces: [], preparationsRetirees: [] };
}

// Ordre : retraits, heures, déplacements, ajouts. Les éléments sont suivis
// par objet, pas par position : une Ref introuvable est simplement ignorée.
// `estCoucher` (facultatif) : un ajout qui a perdu son voisin se place
// juste avant le coucher, jamais après.
function appliquerRetouches(items, retouches, estCoucher) {
  const r = Object.assign(nouvellesRetouches(), retouches || {});
  let liste = copieProfonde(items);
  const parRef = new Map();
  refsDe(liste).forEach((ref, i) => parRef.set(ref, liste[i]));
  const retires = new Set(r.retraits.map(ref => parRef.get(ref)).filter(Boolean));
  liste = liste.filter(it => !retires.has(it));
  retires.forEach(it => { for (const [k, v] of parRef) if (v === it) parRef.delete(k); });
  Object.keys(r.heures).forEach(ref => {
    const it = parRef.get(ref);
    if (!it) return;
    if (r.heures[ref]) it.heure = r.heures[ref]; else delete it.heure;
  });
  const placerApres = (it, apres) => {
    if (apres === null || apres === undefined) { liste.unshift(it); return true; }
    const voisin = parRef.get(apres);
    const pos = voisin ? liste.indexOf(voisin) : -1;
    if (pos === -1) return false;
    liste.splice(pos + 1, 0, it);
    return true;
  };
  const pret = apres => apres === null || apres === undefined || (parRef.has(apres) && liste.includes(parRef.get(apres)));
  const deplacer = ({ ref, apres }) => {
    const it = parRef.get(ref);
    if (!it || it === parRef.get(apres)) return;
    liste.splice(liste.indexOf(it), 1);
    placerApres(it, apres);
  };
  const compte = {};
  refsDe(liste).forEach(ref => { const c = ref.slice(0, ref.lastIndexOf("#")); compte[c] = (compte[c] || 0) + 1; });
  const ajouter = ({ item, apres, rang }) => {
    const it = copieProfonde(item);
    const c = cleComparaison(it);
    // Activité ajoutée à la main un jour où elle revient désormais d'elle-même :
    // celle de la récurrence suffit.
    if (it.type === "aventure" && (compte[c] || 0) > (rang || 0)) return;
    if (!placerApres(it, apres)) {
      const coucher = estCoucher ? liste.findIndex(estCoucher) : -1;
      if (coucher === -1) liste.push(it); else liste.splice(coucher, 0, it);
    }
    parRef.set(c + "#" + (compte[c] || 0), it);
    compte[c] = (compte[c] || 0) + 1;
  };
  // Un déplacement peut viser un élément ajouté, et inversement : chacun
  // s'applique dès que son voisin est là ; les ajouts gardent leur ordre.
  let deplaces = r.deplaces.slice();
  const ajouts = r.ajouts.slice();
  for (;;) {
    let avance = false;
    deplaces = deplaces.filter(op => { if (!pret(op.apres)) return true; deplacer(op); avance = true; return false; });
    while (ajouts.length && pret(ajouts[0].apres)) { ajouter(ajouts.shift()); avance = true; }
    if (avance) continue;
    if (!ajouts.length) break; // Voisin disparu : l'élément déplacé garde sa place calculée.
    ajouter(ajouts.shift());
  }
  return liste;
}

// Le k-ième élément d'une clé dans `modifie` est apparié au k-ième de
// `base` ; les éléments automatiques sont hors du calcul.
function retouchesDepuis(modifie, base) {
  const m = (modifie || []).filter(it => !it.auto);
  const b = (base || []).filter(it => !it.auto);
  const refsB = refsDe(b);
  const refsM = refsDe(m);
  const indexB = new Map(refsB.map((ref, i) => [ref, i]));
  const r = nouvellesRetouches();
  const apparies = new Set();
  m.forEach((it, k) => { if (indexB.has(refsM[k])) apparies.add(refsM[k]); });
  refsB.forEach(ref => { if (!apparies.has(ref)) r.retraits.push(ref); });
  m.forEach((it, k) => {
    const i = indexB.get(refsM[k]);
    if (i === undefined) return;
    if ((it.heure || "") !== (b[i].heure || "")) r.heures[refsM[k]] = it.heure || "";
  });
  // Éléments restés en place : la plus longue suite croissante, où un
  // élément de la trame pèse plus qu'une activité (c'est elle qu'on a déplacée).
  const suite = m.map((it, k) => ({ k, i: indexB.get(refsM[k]), poids: it.type === "aventure" ? 1 : 10 }))
    .filter(x => x.i !== undefined);
  const meilleur = suite.map(x => x.poids);
  const precedent = suite.map(() => -1);
  suite.forEach((x, a) => {
    for (let p = 0; p < a; p++) {
      if (suite[p].i < x.i && meilleur[p] + x.poids > meilleur[a]) { meilleur[a] = meilleur[p] + x.poids; precedent[a] = p; }
    }
  });
  const fixes = new Set();
  let fin = meilleur.indexOf(Math.max(-1, ...meilleur));
  while (fin !== -1) { fixes.add(suite[fin].k); fin = precedent[fin]; }
  m.forEach((it, k) => {
    const apres = k === 0 ? null : refsM[k - 1];
    if (!indexB.has(refsM[k])) r.ajouts.push({ item: copieProfonde(it), apres, rang: Number(refsM[k].slice(refsM[k].lastIndexOf("#") + 1)) });
    else if (!fixes.has(k)) r.deplaces.push({ ref: refsM[k], apres });
  });
  return r;
}

// --- Préparations avant chaque sortie ---

function heureMoins(hhmm, minutes) {
  const [h, mn] = hhmm.split(":").map(Number);
  const total = Math.max(0, h * 60 + mn - minutes);
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

// La sortie suit directement une autre sortie : l'élément non passé qui
// la précède (hors préparations automatiques) en est une.
function suitUneSortie(items, i, estSortie) {
  for (let p = i - 1; p >= 0; p--) {
    if (items[p].auto || items[p].passe) continue;
    return estSortie(items[p]);
  }
  return false;
}

// Les routines placées juste avant la sortie (préparations, rhabillage,
// éléments sautés) : une préparation déjà là lui sert.
function preparationJusteAvant(liste, i, id, idsPreparation) {
  for (let p = i - 1; p >= 0; p--) {
    const it = liste[p];
    if (it.passe || it.auto) { if (it.id === id) return true; continue; }
    if (it.type === "routine" && (idsPreparation || []).includes(it.id)) { if (it.id === id) return true; continue; }
    return false;
  }
  return false;
}

// Elle se fait à l'heure de la sortie moins 30 min, mais jamais avant
// l'heure de ce qui la précède dans la liste.
function heurePreparation(liste, i, heureSortie) {
  let heure = heureMoins(heureSortie, 30);
  for (let p = i - 1; p >= 0; p--) {
    if (liste[p].auto || !liste[p].heure) continue;
    if (liste[p].heure > heure && liste[p].heure <= heureSortie) heure = liste[p].heure;
    break;
  }
  return heure;
}

function placerPreparations(items, idsPreparation, estSortie, retirees) {
  const liste = copieProfonde(items);
  const refs = refsDe(liste);
  const sorties = liste.map((it, i) => ({ it, ref: refs[i] }))
    .filter(({ it }, i) => !it.auto && !it.passe && estSortie(it) && !suitUneSortie(liste, i, estSortie))
    .filter(({ ref }) => !(retirees || []).includes(ref));
  sorties.forEach(({ it, ref }) => {
    (idsPreparation || []).forEach(id => {
      if (liste.some(x => x.auto && x.id === id && x.pour === ref)) return;
      if (preparationJusteAvant(liste, liste.indexOf(it), id, idsPreparation)) return;
      const prep = { type: "routine", id, auto: true, pour: ref };
      if (it.heure) prep.heure = heurePreparation(liste, liste.indexOf(it), it.heure);
      liste.splice(liste.indexOf(it), 0, prep);
    });
  });
  return liste;
}

function resynchroniserPreparations(items, idsPreparation, estSortie, retirees) {
  const refs = refsDe(items);
  const valides = new Set(items.map((it, i) => ({ it, ref: refs[i], i }))
    .filter(({ it, i }) => !it.auto && !it.passe && estSortie(it) && !suitUneSortie(items, i, estSortie))
    .filter(({ ref }) => !(retirees || []).includes(ref))
    .map(({ ref }) => ref));
  // Une préparation ni faite ni sautée est replacée : elle suit sa sortie.
  // Une préparation sautée reste attachée à la sortie qui la suit.
  const sortieSuivante = i => {
    for (let k = i + 1; k < items.length; k++) if (!items[k].auto && !items[k].passe && estSortie(items[k])) return refs[k];
    return null;
  };
  const gardes = [];
  items.forEach((it, i) => {
    if (!it.auto || it.fait) { gardes.push(it); return; }
    const estPrep = (idsPreparation || []).includes(it.id);
    if (estPrep && it.passe) {
      const suivante = sortieSuivante(i);
      if (suivante && valides.has(suivante)) gardes.push(Object.assign({}, it, { pour: suivante }));
      return;
    }
    if (!estPrep && valides.has(it.pour)) gardes.push(it);
  });
  return placerPreparations(gardes, idsPreparation, estSortie, retirees);
}

// --- Reprise de la semaine type (une fois, par appareil) ---

function migrerVersTrame(semaineType, planningFutur, idsPreparation, estCoucher) {
  // Une semaine type abîmée (jour qui n'est pas une liste, élément vide)
  // est lue comme elle peut : ce qui n'a pas de type est ignoré.
  const propre = l => (Array.isArray(l) ? l.filter(it => it && typeof it === "object" && typeof it.type === "string") : []);
  const st = {};
  for (let j = 1; j <= 7; j++) st[String(j)] = propre((semaineType || {})[String(j)]);
  const jourItems = j => st[String(j)];
  const estPrep = it => it.type === "routine" && (idsPreparation || []).includes(it.id);
  const sansRythme = it => { const c = copieProfonde(it); delete c.rythme; return c; };
  const lundi = jourItems(1);
  const trame = lundi.filter(it => it.type !== "aventure" && !estPrep(it)).map(sansRythme);
  const aRegarder = [];

  // Activités : jours et rythme tels quels, une seule heure.
  const recurrences = {};
  const idsActivites = [];
  for (let j = 1; j <= 7; j++) jourItems(j).forEach(it => { if (it.type === "aventure" && !idsActivites.includes(it.id)) idsActivites.push(it.id); });
  idsActivites.forEach(id => {
    const q = quandDeLActivite(st, id);
    const heures = q.jours.map(j => (jourItems(j).find(it => it.type === "aventure" && it.id === id) || {}).heure).filter(Boolean);
    let heure = q.heure;
    if (!heure && heures.length) {
      const freq = {};
      heures.forEach(h => { freq[h] = (freq[h] || 0) + 1; });
      heure = Object.keys(freq).sort((a, b) => freq[b] - freq[a] || (a < b ? -1 : 1))[0];
      aRegarder.push({ genre: "heureChoisie", item: { type: "aventure", id }, detail: "heures différentes selon le jour : " + heure + " gardée" });
    }
    if (!heure) {
      // Heure provisoire : celle de l'élément qui la précède, le lundi ou son premier jour.
      const jour = q.jours.includes(1) ? 1 : q.jours[0];
      const items = jourItems(jour);
      const pos = items.findIndex(it => it.type === "aventure" && it.id === id);
      for (let p = pos - 1; p >= 0 && !heure; p--) if (items[p].heure) heure = items[p].heure;
      heure = heure || "09:00";
      aRegarder.push({ genre: "heureChoisie", item: { type: "aventure", id }, detail: "pas d'heure : " + heure + " proposée" });
    }
    recurrences[id] = { jours: q.jours, heure, rythme: q.rythme };
  });

  // Ce que la trame (le lundi) ne dit pas des autres jours.
  const clesTrame = trame.map(cleComparaison);
  const dejaSignale = new Set();
  for (let j = 2; j <= 7; j++) {
    jourItems(j).forEach(it => {
      if (it.type === "aventure" || estPrep(it)) return;
      const c = cleComparaison(it);
      const k = clesTrame.indexOf(c);
      if (k === -1) {
        if (dejaSignale.has("j:" + c)) return;
        dejaSignale.add("j:" + c);
        aRegarder.push({ genre: "certainsJours", item: sansRythme(it), detail: "absent du lundi" });
      } else if ((it.heure || "") !== (trame[k].heure || "") && !dejaSignale.has("h:" + c)) {
        dejaSignale.add("h:" + c);
        aRegarder.push({ genre: "heureDifferente", item: sansRythme(it), detail: NOMS_JOURS[j - 1] + " " + (it.heure || "sans heure") });
      }
    });
  }

  const retouches = {};
  Object.keys(planningFutur || {}).forEach(date => {
    const jour = propre(planningFutur[date]).filter(it => !estPrep(it));
    const r = retouchesDepuis(jour, jourDeBase(trame, recurrences, date, estCoucher));
    if (!retouchesVides(r)) retouches[date] = r;
  });
  return { trame, recurrences, retouches, aRegarder };
}

if (typeof module !== "undefined") {
  module.exports = { refsDe, jourDeBase, appliquerRetouches, retouchesDepuis, retouchesVides, nouvellesRetouches, heureMoins, placerPreparations, resynchroniserPreparations, migrerVersTrame };
}
