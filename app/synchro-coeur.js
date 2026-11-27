// Cœur pur de la synchro : différences par chemin et application vérifiée (sans DOM ni réseau).
(function () {
  const estObjet = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const aCle = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // Égalité profonde, sans dépendre de Node pour rester chargeable dans la page.
  function egal(a, b) {
    if (a === b) return true;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => egal(x, b[i]));
    if (estObjet(a) && estObjet(b)) {
      const ka = Object.keys(a), kb = Object.keys(b);
      return ka.length === kb.length && ka.every(k => aCle(b, k) && egal(a[k], b[k]));
    }
    return false;
  }

  function estCleSynchronisee(nom, prefixe) {
    if (nom === "acolyte_profils_perso" || nom === "acolyte_code_parent") return true;
    return nom.startsWith(prefixe + "_") && nom !== prefixe + "_minuteurs_actifs";
  }

  function lire(texte) {
    if (typeof texte !== "string") return undefined;
    try {
      const v = JSON.parse(texte);
      return v !== null && typeof v === "object" ? v : undefined;
    } catch (e) { return undefined; }
  }

  function idsUniques(t) {
    if (!t.every(x => estObjet(x) && typeof x.id === "string")) return null;
    const ids = t.map(x => x.id);
    return new Set(ids).size === ids.length ? ids : null;
  }

  function comparer(a, b, chemin, sortie) {
    if (egal(a, b)) return;
    if (estObjet(a) && estObjet(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const c = chemin.concat([k]);
        if (!aCle(a, k)) sortie.push({ chemin: c, apres: b[k] });
        else if (!aCle(b, k)) sortie.push({ chemin: c, avant: a[k] });
        else comparer(a[k], b[k], c, sortie);
      }
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      const ia = idsUniques(a), ib = idsUniques(b);
      if (ia && ib && egal(ia, ib)) {
        a.forEach((x, i) => comparer(x, b[i], chemin.concat([{ id: x.id }]), sortie));
        return;
      }
      if (a.length === b.length && !(ia && ib)) {
        a.forEach((x, i) => comparer(x, b[i], chemin.concat([i]), sortie));
        return;
      }
    }
    sortie.push({ chemin, avant: a, apres: b });
  }

  function differences(avantTexte, apresTexte) {
    if (avantTexte === apresTexte) return [];
    const a = lire(avantTexte), b = lire(apresTexte);
    const racineStructuree = a !== undefined && b !== undefined && Array.isArray(a) === Array.isArray(b);
    if (racineStructuree) {
      const sortie = [];
      comparer(a, b, [], sortie);
      // La racine remplacée en bloc (un tableau qui change de longueur, par ex.
      // `historique` ou `aventures_perso`) : comparée au texte stocké, comme une
      // valeur non structurée (cf. appliquerChangements()), donc portée en texte.
      if (sortie.length === 1 && sortie[0].chemin.length === 0) return [{ chemin: [], avant: avantTexte, apres: apresTexte }];
      return sortie;
    }
    const c = { chemin: [] };
    if (typeof avantTexte === "string") c.avant = avantTexte;
    if (typeof apresTexte === "string") c.apres = apresTexte;
    return [c];
  }

  // Un pas du chemin appliqué à un conteneur : renvoie la clé ou l'indice, ou null si introuvable.
  function cle(conteneur, pas) {
    // Noms interdits : un chemin venu du réseau ne doit pas atteindre Object.prototype.
    if (typeof pas === "string") return estObjet(conteneur) && !["__proto__", "constructor", "prototype"].includes(pas) ? pas : null;
    if (typeof pas === "number") return Array.isArray(conteneur) ? pas : null;
    if (pas && typeof pas.id === "string" && Array.isArray(conteneur)) {
      const i = conteneur.findIndex(x => estObjet(x) && x.id === pas.id);
      return i < 0 ? null : i;
    }
    return null;
  }

  // Descend jusqu'au parent de la cible ; null si un pas intermédiaire est introuvable.
  function parentDe(racine, chemin) {
    let cur = racine;
    for (const pas of chemin.slice(0, -1)) {
      const k = cle(cur, pas);
      if (k === null || (estObjet(cur) && !aCle(cur, k)) || cur[k] === null || typeof cur[k] !== "object") return null;
      cur = cur[k];
    }
    return cur;
  }

  function appliquerChangements(texte, changements) {
    const brut = changements.find(c => c.chemin.length === 0);
    if (brut) {
      const actuel = typeof texte === "string" ? texte : undefined;
      if (changements.length !== 1 || actuel !== brut.avant) return { ok: false };
      return { ok: true, texte: typeof brut.apres === "string" ? brut.apres : null };
    }
    const racine = lire(texte);
    if (racine === undefined) return { ok: false };
    const cibles = [];
    for (const c of changements) {
      const parent = parentDe(racine, c.chemin);
      if (!parent) return { ok: false };
      const dernier = c.chemin[c.chemin.length - 1];
      const k = cle(parent, dernier);
      if (k === null) return { ok: false };
      const present = Array.isArray(parent) ? k < parent.length : aCle(parent, k);
      if ("avant" in c ? !present || !egal(parent[k], c.avant) : present) return { ok: false };
      cibles.push({ parent, k, c });
    }
    // Tout est vérifié : on écrit sur une copie.
    const copie = JSON.parse(texte);
    for (const { c } of cibles) {
      const parent = parentDe(copie, c.chemin);
      const k = cle(parent, c.chemin[c.chemin.length - 1]);
      if ("apres" in c) parent[k] = JSON.parse(JSON.stringify(c.apres));
      else if (Array.isArray(parent)) parent.splice(k, 1);
      else delete parent[k];
    }
    return { ok: true, texte: JSON.stringify(copie) };
  }

  function valeurPubliee(nom, texte, profilId) {
    if (nom !== "acolyte_profils_perso") return texte;
    const t = lire(texte);
    if (!Array.isArray(t)) return texte;
    return JSON.stringify(t.filter(p => p && p.id === profilId));
  }

  // Téléphone : la valeur reçue de la tablette, avec ses propositions encore en attente par-dessus.
  // Une proposition déjà appliquée par la tablette, ou devenue impossible, ne passe plus : ignorée.
  function reappliquer(texteTablette, propositions) {
    let texte = typeof texteTablette === "string" ? texteTablette : null;
    for (const changements of Array.isArray(propositions) ? propositions : []) {
      try {
        const r = appliquerChangements(texte, changements);
        if (r.ok) texte = r.texte;
      } catch (e) {}
    }
    return texte;
  }

  // Une proposition qui touche plusieurs clés : chaque clé est vérifiée (sur le résultat
  // de la précédente si elle revient), puis tout passe ou rien. `lire(cle)` rend le texte actuel.
  function appliquerTout(lire, items) {
    if (!Array.isArray(items) || !items.length) return { ok: false };
    const textes = {};
    for (const item of items) {
      if (!item || typeof item.cle !== "string" || !Array.isArray(item.changements) || !item.changements.length) return { ok: false };
      const actuel = aCle(textes, item.cle) ? textes[item.cle] : lire(item.cle);
      let r;
      try { r = appliquerChangements(actuel, item.changements); } catch (e) { return { ok: false }; }
      if (!r.ok) return { ok: false };
      textes[item.cle] = r.texte;
    }
    return { ok: true, textes };
  }

  const SynchroCoeur = { estCleSynchronisee, differences, appliquerChangements, valeurPubliee, reappliquer, appliquerTout };
  globalThis.SynchroCoeur = SynchroCoeur;
  if (typeof module !== "undefined") module.exports = SynchroCoeur;
})();
