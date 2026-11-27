// Clé de famille K et chiffrement de bout en bout ; script classique (importScripts dans le service worker).
(function () {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const sub = () => globalThis.crypto.subtle;

  function versB64(octets) {
    let s = "";
    for (const o of octets) s += String.fromCharCode(o);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function depuisB64(texte) {
    if (typeof texte !== "string" || !/^[A-Za-z0-9_-]*$/.test(texte)) return null;
    const b = texte.replace(/-/g, "+").replace(/_/g, "/");
    try {
      const s = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
      return Uint8Array.from(s, c => c.charCodeAt(0));
    } catch (e) { return null; }
  }

  const aleatoire = n => globalThis.crypto.getRandomValues(new Uint8Array(n));
  const genererCleFamille = () => aleatoire(32);
  const genererFamilleId = () => versB64(aleatoire(16));

  async function deriverCles(K) {
    const base = await sub().importKey("raw", K, "HKDF", false, ["deriveBits", "deriveKey"]);
    const params = info => ({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(info) });
    const cleChiffrement = await sub().deriveKey(params("acolyte chiffrement"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const cleNoms = await sub().deriveKey(params("acolyte noms"), base, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]);
    const jeton = versB64(new Uint8Array(await sub().deriveBits(params("acolyte jeton"), base, 256)));
    return { cleChiffrement, cleNoms, jeton };
  }

  async function empreinte(jeton) {
    return versB64(new Uint8Array(await sub().digest("SHA-256", enc.encode(jeton))));
  }

  async function chiffrer(cle, objet) {
    const iv = aleatoire(12);
    const ct = new Uint8Array(await sub().encrypt({ name: "AES-GCM", iv }, cle, enc.encode(JSON.stringify(objet))));
    const tout = new Uint8Array(12 + ct.length);
    tout.set(iv);
    tout.set(ct, 12);
    return versB64(tout);
  }

  async function dechiffrer(cle, paquet) {
    const tout = depuisB64(paquet);
    if (!tout || tout.length < 13) throw new Error("paquet invalide");
    const clair = await sub().decrypt({ name: "AES-GCM", iv: tout.slice(0, 12) }, cle, tout.slice(12));
    return JSON.parse(dec.decode(clair));
  }

  async function idEnregistrement(cleNoms, nomCle) {
    return versB64(new Uint8Array(await sub().sign("HMAC", cleNoms, enc.encode(nomCle))));
  }

  const lienRelier = (base, familleId, K) => base + "#relier=" + familleId + "." + versB64(K);

  function lireLienRelier(texte) {
    if (typeof texte !== "string") return null;
    let t = texte.trim();
    const i = t.indexOf("#");
    if (i >= 0) t = t.slice(i + 1);
    if (t.startsWith("relier=")) t = t.slice(7);
    const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(t.trim());
    if (!m) return null;
    const K = depuisB64(m[2]);
    return K && K.length === 32 ? { familleId: m[1], K } : null;
  }

  // IndexedDB : touchée seulement à l'appel, pour que le chargement sous Node reste sans effet.
  function ouvrir() {
    return new Promise((ok, ko) => {
      const r = indexedDB.open("acolyte-synchro", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("cle");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  }

  async function operer(mode, action) {
    const db = await ouvrir();
    try {
      return await new Promise((ok, ko) => {
        const req = action(db.transaction("cle", mode).objectStore("cle"));
        req.onsuccess = () => ok(req.result);
        req.onerror = () => ko(req.error);
      });
    } finally { db.close(); }
  }

  const garderCle = ({ familleId, K }) => operer("readwrite", s => s.put({ familleId, K }, "famille")).then(() => undefined);
  const lireCle = () => operer("readonly", s => s.get("famille")).then(v => v || null);
  const oublierCle = () => operer("readwrite", s => s.delete("famille")).then(() => undefined);

  // 🆘 sur le téléphone : ce que le service worker affiche pour une alerte déchiffrée.
  // Sans alerte lisible, un titre sans détail : le parent sait seulement qu'il faut aller voir.
  const TITRE_AIDE_GENERIQUE = "🆘 Besoin d’aide sur la tablette";
  const texteNonVide = v => typeof v === "string" && v.length > 0;
  function contenuNotification(alerte) {
    // renotify : un deuxième 🆘 sonne de nouveau au lieu de remplacer le premier en silence.
    const options = { tag: "acolyte-aide", renotify: true, requireInteraction: true };
    const a = alerte && typeof alerte === "object" ? alerte : null;
    if (!a || a.type !== "aide" || !texteNonVide(a.prenom) || !texteNonVide(a.routine)) return { titre: TITRE_AIDE_GENERIQUE, options };
    const heure = typeof a.heure === "string" ? a.heure : "";
    options.body = [texteNonVide(a.tache) ? a.tache : "", heure].filter(Boolean).join(" · ");
    return { titre: "🆘 " + a.prenom + " a besoin d’aide — " + a.routine, options };
  }

  // Ne rejette jamais : le service worker doit toujours montrer une notification pour un push reçu.
  async function notificationDuPaquet(paquet, lire = lireCle) {
    try {
      const famille = await lire();
      if (!famille || !famille.K) return contenuNotification(null);
      const { cleChiffrement } = await deriverCles(famille.K);
      return contenuNotification(await dechiffrer(cleChiffrement, paquet));
    } catch (e) {
      return contenuNotification(null);
    }
  }

  const SynchroCle = { genererCleFamille, genererFamilleId, deriverCles, empreinte, chiffrer, dechiffrer, idEnregistrement, lienRelier, lireLienRelier, garderCle, lireCle, oublierCle, contenuNotification, notificationDuPaquet };
  globalThis.SynchroCle = SynchroCle;
  if (typeof module !== "undefined") module.exports = SynchroCle;
})();
