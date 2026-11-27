import { DurableObject } from "cloudflare:workers";
import { encryptNotification, vapidHeaders } from "@block65/webcrypto-web-push";

const DELAI_AUTH_MS = 5000;
const SEPT_JOURS_MS = 7 * 24 * 3600 * 1000;
const MAX_MESSAGE = 512 * 1024;
const MAX_LOT = 200;
// Un paquet seul reste sous MAX_MESSAGE avec son id et l'enveloppe JSON
const MAX_PAQUET = 400000;
// Budget des éléments d'un message de connexion, avec de la marge pour l'enveloppe
const TAILLE_LOT = MAX_MESSAGE - 1024;
const MAX_PROPOSITIONS = 100;
const BASE64URL = /^[A-Za-z0-9_-]*$/;
const ID_ENREGISTREMENT = /^[A-Za-z0-9_.:-]{1,100}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ABONNEMENTS = 10;
// Mozilla relaie les push vers Android en base64 dans 4096 octets : le corps chiffré doit rester sous ~3070 octets.
// Corps = paquet + 104 octets (en-tête et tag), sans remplissage : la tablette remplit elle-même l'alerte à taille fixe.
const MAX_PAQUET_ALERTE = 2900;
const TTL_ALERTE_S = 300;
const DELAI_PUSH_MS = 8000;
const ID_APPAREIL = /^[A-Za-z0-9_-]{1,64}$/;
const ROLES = ["tablette", "telephone"];

const base64url = (octets) =>
  btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const empreinteDe = async (jeton) =>
  base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton)));

// Comparaison à temps constant des deux empreintes (même longueur, sinon faux)
const memeEmpreinte = (a, b) => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
};

const paquetValide = (p) => typeof p === "string" && p.length > 0 && p.length <= MAX_PAQUET && BASE64URL.test(p);

// Services de push connus ; `*.` couvre les sous-domaines. Remplaçable par la variable HOTES_PUSH (liste séparée par des virgules)
const HOTES_PUSH_DEFAUT = "fcm.googleapis.com,*.push.services.mozilla.com,web.push.apple.com,*.notify.windows.com";

const hoteAutorise = (hote, liste) =>
  liste.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean).some((h) =>
    h.startsWith("*.") ? hote.endsWith(h.slice(1)) && hote.length > h.length - 1 : hote === h);

// Abonnement Web Push accepté : endpoint https sur un hôte de la liste, port par défaut, borné, clés au format attendu (p256dh : point P-256 non compressé, auth : 16 octets)
const abonnementValide = (a, hotes) => {
  if (!a || typeof a !== "object" || typeof a.endpoint !== "string" || a.endpoint.length > 1024) return false;
  try {
    const u = new URL(a.endpoint);
    if (u.protocol !== "https:" || u.port !== "" || u.username || u.password) return false;
    if (!hoteAutorise(u.hostname, hotes)) return false;
  } catch {
    return false;
  }
  const k = a.keys;
  return !!k && typeof k.p256dh === "string" && typeof k.auth === "string" &&
    /^[A-Za-z0-9_-]{87}$/.test(k.p256dh) && /^[A-Za-z0-9_-]{22}$/.test(k.auth);
};

// Journal de diagnostic : l'hôte seul, jamais l'adresse complète d'un abonnement
const hoteDe = (endpoint) => { try { return new URL(endpoint).hostname; } catch { return "?"; } };
const formeCles = (k) => k && typeof k === "object"
  ? `p256dh ${typeof k.p256dh === "string" ? k.p256dh.length : typeof k.p256dh}, auth ${typeof k.auth === "string" ? k.auth.length : typeof k.auth}`
  : "sans clés";

export class Famille extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => this.#schema());
  }

  #schema() {
    const sql = this.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS famille (id INTEGER PRIMARY KEY CHECK (id = 1), empreinte TEXT NOT NULL, dernier INTEGER NOT NULL DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS enregistrements (id TEXT PRIMARY KEY, paquet TEXT NOT NULL, position INTEGER NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS propositions (id TEXT PRIMARY KEY, paquet TEXT NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS reponses (id TEXT PRIMARY KEY, paquet TEXT NOT NULL, position INTEGER NOT NULL, cree_le INTEGER NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS abonnements (appareil TEXT PRIMARY KEY, abonnement TEXT NOT NULL)");
  }

  #empreinte() {
    const l = this.sql.exec("SELECT empreinte FROM famille").toArray();
    return l.length ? l[0].empreinte : null;
  }

  async #jetonValide(jeton) {
    const attendue = this.#empreinte();
    if (!attendue || typeof jeton !== "string" || jeton.length > 200) return false;
    return memeEmpreinte(await empreinteDe(jeton), attendue);
  }

  // Une seule suite de positions, partagée par les enregistrements et les réponses
  #positionSuivante() {
    return this.sql.exec("UPDATE famille SET dernier = dernier + 1 RETURNING dernier").one().dernier;
  }

  async fetch(request) {
    const chemin = new URL(request.url).pathname;

    if (chemin === "/creer") {
      // Corps lu avant le contrôle : contrôle et insertion restent synchrones, sans entrelacement
      const { empreinte } = await request.json();
      if (this.#empreinte()) return new Response(null, { status: 409 });
      this.sql.exec("INSERT INTO famille (id, empreinte) VALUES (1, ?)", empreinte);
      return new Response(null, { status: 201 });
    }

    if (chemin === "/supprimer") {
      const jeton = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await this.#jetonValide(jeton))) return new Response(null, { status: 401 });
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.close(1000, "supprimee");
        } catch {
          // déjà fermée
        }
      }
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this.#schema();
      return new Response(null, { status: 204 });
    }

    if (chemin === "/abonner" || chemin === "/alerter" || chemin.startsWith("/desabonner/")) {
      const jeton = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await this.#jetonValide(jeton))) return new Response(null, { status: 401 });
      if (chemin === "/abonner") return this.#abonner(await request.json());
      if (chemin === "/alerter") return this.#alerter(await request.json());
      this.sql.exec("DELETE FROM abonnements WHERE appareil = ?", decodeURIComponent(chemin.slice("/desabonner/".length)));
      return new Response(null, { status: 204 });
    }

    if (chemin === "/flux") {
      const paire = new WebSocketPair();
      this.ctx.acceptWebSocket(paire[1]);
      paire[1].serializeAttachment({ auth: false, ouvert: Date.now() });
      // Une socket sans auth est fermée par l'alarme, même si le DO hiberne
      if ((await this.ctx.storage.getAlarm()) === null) {
        await this.ctx.storage.setAlarm(Date.now() + DELAI_AUTH_MS);
      }
      return new Response(null, { status: 101, webSocket: paire[0] });
    }

    return new Response(null, { status: 404 });
  }

  #abonner({ appareil, abonnement }) {
    if (typeof appareil !== "string" || !ID_APPAREIL.test(appareil) || !abonnementValide(abonnement, this.env.HOTES_PUSH || HOTES_PUSH_DEFAUT)) {
      // Diagnostic sans contenu : seulement l'hôte du service de push et la forme des clés
      console.log("abonnement refusé", hoteDe(abonnement?.endpoint), formeCles(abonnement?.keys));
      return new Response(null, { status: 400 });
    }
    // Sérialisation canonique : seuls les champs connus sont gardés
    const { endpoint, keys } = abonnement;
    const texte = JSON.stringify({ endpoint, expirationTime: null, keys: { p256dh: keys.p256dh, auth: keys.auth } });
    const connu = this.sql.exec("SELECT 1 FROM abonnements WHERE appareil = ?", appareil).toArray().length > 0;
    if (!connu && this.sql.exec("SELECT COUNT(*) AS n FROM abonnements").one().n >= MAX_ABONNEMENTS) {
      return new Response(null, { status: 409 });
    }
    this.sql.exec("INSERT OR REPLACE INTO abonnements (appareil, abonnement) VALUES (?, ?)", appareil, texte);
    return new Response(null, { status: 204 });
  }

  // Envoie le paquet tel quel à chaque abonnement ; un abonnement que le service dit mort (404, 410) est supprimé
  async #alerter({ paquet }) {
    if (!paquetValide(paquet) || paquet.length > MAX_PAQUET_ALERTE) return new Response(null, { status: 400 });
    const { VAPID_PUBLIQUE, VAPID_PRIVEE, VAPID_SUJET } = this.env;
    if (!VAPID_PUBLIQUE || !VAPID_PRIVEE || !VAPID_SUJET) return new Response(null, { status: 503 });
    const vapid = { publicKey: VAPID_PUBLIQUE, privateKey: VAPID_PRIVEE, subject: VAPID_SUJET };
    const lignes = this.sql.exec("SELECT appareil, abonnement FROM abonnements").toArray();
    await Promise.allSettled(
      lignes.map(async ({ appareil, abonnement }) => {
        try {
          const abo = JSON.parse(abonnement);
          const { headers } = await vapidHeaders(abo, vapid);
          // Sans le remplissage à 4096 octets de la bibliothèque, que Mozilla refuse (413) pour Android
          const body = await encryptNotification(abo, new TextEncoder().encode(paquet), { pad: false });
          const r = await fetch(abo.endpoint, {
            method: "POST",
            headers: {
              ...headers,
              ttl: String(TTL_ALERTE_S),
              urgency: "high",
              "content-encoding": "aes128gcm",
              "content-type": "application/octet-stream",
            },
            body,
            redirect: "manual",
            signal: AbortSignal.timeout(DELAI_PUSH_MS),
          });
          console.log("push", hoteDe(JSON.parse(abonnement).endpoint), r.status);
          if (r.status === 404 || r.status === 410) {
            this.sql.exec("DELETE FROM abonnements WHERE appareil = ?", appareil);
          }
        } catch (e) {
          // échec réseau ou de chiffrement : l'abonnement reste, la prochaine alerte réessaiera
          console.log("push échec", hoteDe(JSON.parse(abonnement).endpoint), e?.name || "erreur");
        }
      }),
    );
    return new Response(null, { status: 202 });
  }

  async alarm() {
    const maintenant = Date.now();
    let reste = false;
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a?.auth) continue;
      if (maintenant - a.ouvert >= DELAI_AUTH_MS) this.#fermer(ws);
      else reste = true;
    }
    if (reste) await this.ctx.storage.setAlarm(maintenant + 1000);
  }

  #fermer(ws) {
    try {
      ws.close(4001, "auth");
    } catch {
      // déjà fermée
    }
  }

  #envoyer(ws, message) {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // socket morte : la prochaine fermeture la retire
    }
  }

  // Diffuse aux sockets authentifiées du rôle voulu, sauf l'émetteur
  #diffuser(roles, message, sauf) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === sauf) continue;
      const a = ws.deserializeAttachment();
      if (a?.auth && roles.includes(a.role)) this.#envoyer(ws, message);
    }
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > MAX_MESSAGE) return ws.close(1009, "taille");
    let m;
    try {
      m = JSON.parse(message);
    } catch {
      return ws.close(1003, "format");
    }
    if (!m || typeof m !== "object") return ws.close(1003, "format");

    const a = ws.deserializeAttachment();
    if (!a?.auth) return this.#authentifier(ws, m);

    if (a.role === "tablette") {
      if (m.t === "publier") return this.#publier(ws, m);
      if (m.t === "repondre") return this.#repondre(m);
    } else if (m.t === "proposer") {
      return this.#proposer(m);
    }
  }

  async #authentifier(ws, m) {
    const ok =
      m.t === "auth" &&
      ROLES.includes(m.role) &&
      Number.isInteger(m.depuis) &&
      m.depuis >= 0 &&
      (await this.#jetonValide(m.jeton));
    if (!ok) return this.#fermer(ws);

    ws.serializeAttachment({ auth: true, role: m.role });
    const sql = this.sql;
    this.#envoyerParLots(ws, "enregistrements", sql.exec("SELECT id, paquet, position FROM enregistrements WHERE position > ? ORDER BY position", m.depuis).toArray());
    if (m.role === "telephone") {
      this.#envoyerParLots(ws, "reponses", sql.exec("SELECT id, paquet, position FROM reponses WHERE position > ? ORDER BY position", m.depuis).toArray());
    } else {
      this.#envoyerParLots(ws, "propositions", sql.exec("SELECT id, paquet FROM propositions ORDER BY rowid").toArray());
    }
  }

  // Découpe en messages du même type, chacun sous MAX_MESSAGE une fois sérialisé, dans l'ordre.
  // Un lot vide part quand même : le client y voit le signal de fin de ce type.
  #envoyerParLots(ws, t, items) {
    let lot = [];
    let taille = 0;
    for (const item of items) {
      const n = JSON.stringify(item).length + 1;
      if (lot.length && taille + n > TAILLE_LOT) {
        this.#envoyer(ws, { t, items: lot });
        lot = [];
        taille = 0;
      }
      lot.push(item);
      taille += n;
    }
    this.#envoyer(ws, { t, items: lot });
  }

  #publier(ws, m) {
    if (!Array.isArray(m.items) || m.items.length === 0 || m.items.length > MAX_LOT) return;
    const items = m.items.filter((i) => i && ID_ENREGISTREMENT.test(i.id) && paquetValide(i.paquet));
    if (items.length === 0) return;
    const publies = [];
    this.ctx.storage.transactionSync(() => {
      for (const { id, paquet } of items) {
        const position = this.#positionSuivante();
        this.sql.exec("INSERT OR REPLACE INTO enregistrements (id, paquet, position) VALUES (?, ?, ?)", id, paquet, position);
        publies.push({ id, paquet, position });
      }
    });
    this.#envoyer(ws, { t: "publie", ids: publies.map((i) => i.id) });
    this.#diffuser(ROLES, { t: "enregistrements", items: publies }, ws);
  }

  #proposer(m) {
    if (!UUID.test(m.id) || !paquetValide(m.paquet)) return;
    const n = this.sql.exec("SELECT COUNT(*) AS n FROM propositions").one().n;
    if (n >= MAX_PROPOSITIONS) return;
    const c = this.sql.exec("INSERT OR IGNORE INTO propositions (id, paquet) VALUES (?, ?)", m.id, m.paquet);
    if (c.rowsWritten > 0) this.#diffuser(["tablette"], { t: "propositions", items: [{ id: m.id, paquet: m.paquet }] });
  }

  #repondre(m) {
    if (!UUID.test(m.id) || !paquetValide(m.paquet)) return;
    const maintenant = Date.now();
    let position;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("DELETE FROM propositions WHERE id = ?", m.id);
      position = this.#positionSuivante();
      this.sql.exec("INSERT OR REPLACE INTO reponses (id, paquet, position, cree_le) VALUES (?, ?, ?, ?)", m.id, m.paquet, position, maintenant);
      this.sql.exec("DELETE FROM reponses WHERE cree_le < ?", maintenant - SEPT_JOURS_MS);
    });
    this.#diffuser(["telephone"], { t: "reponses", items: [{ id: m.id, paquet: m.paquet, position }] });
  }

  webSocketClose(ws, code) {
    try {
      ws.close(code >= 1000 && code < 5000 && ![1005, 1006, 1015].includes(code) ? code : 1000, "fin");
    } catch {
      // déjà fermée
    }
  }

  webSocketError() {}
}
