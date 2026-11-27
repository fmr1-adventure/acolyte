import { SELF, env, runInDurableObject } from "cloudflare:test";
import { describe, it, expect, vi, afterEach } from "vitest";

const ORIGINE = "http://localhost:8123";
const BASE = "http://serveur.test";

const b64url = (octets) =>
  btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const empreinteDe = async (jeton) =>
  b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton)));

let compteur = 0;
const nouvelleFamille = async () => {
  const familleId = `famille-test-${Date.now()}-${++compteur}-abcdef`;
  const jeton = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const r = await SELF.fetch(`${BASE}/familles`, {
    method: "POST",
    headers: { Origin: ORIGINE, "Content-Type": "application/json" },
    body: JSON.stringify({ familleId, empreinte: await empreinteDe(jeton) }),
  });
  expect(r.status).toBe(201);
  return { familleId, jeton };
};

const attendre = async (cond, ms = 2000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const v = cond();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 10));
  }
  return null;
};

// Ouvre une socket ; `recevoir(t)` retire et renvoie le premier message de ce type
const ouvrir = async (familleId, origine = ORIGINE) => {
  const r = await SELF.fetch(`${BASE}/familles/${familleId}/flux`, {
    headers: { Upgrade: "websocket", Origin: origine },
  });
  const ws = r.webSocket;
  ws.accept();
  const file = [];
  let fermeture = null;
  ws.addEventListener("message", (e) => { file.push(JSON.parse(e.data)); });
  ws.addEventListener("close", (e) => { fermeture = e; });
  return {
    ws,
    file,
    envoyer: (m) => ws.send(JSON.stringify(m)),
    recevoir: async (t) => {
      const m = await attendre(() => {
        const i = file.findIndex((x) => x.t === t);
        return i >= 0 ? file.splice(i, 1)[0] : null;
      });
      if (!m) throw new Error(`message "${t}" non reçu`);
      return m;
    },
    fermee: (ms) => attendre(() => fermeture, ms),
  };
};

const connecter = async (f, role, depuis = 0) => {
  const c = await ouvrir(f.familleId);
  c.envoyer({ t: "auth", jeton: f.jeton, role, depuis });
  return c;
};

const uuid = () => crypto.randomUUID();

afterEach(() => vi.restoreAllMocks());

describe("création et accès", () => {
  it("POST /familles deux fois : 201 puis 409", async () => {
    const f = await nouvelleFamille();
    const r = await SELF.fetch(`${BASE}/familles`, {
      method: "POST",
      headers: { Origin: ORIGINE },
      body: JSON.stringify({ familleId: f.familleId, empreinte: await empreinteDe("autre") }),
    });
    expect(r.status).toBe(409);
  });

  it("mauvais jeton : socket fermée en 4001", async () => {
    const f = await nouvelleFamille();
    const c = await ouvrir(f.familleId);
    c.envoyer({ t: "auth", jeton: "faux", role: "telephone", depuis: 0 });
    const e = await c.fermee();
    expect(e.code).toBe(4001);
  });

  it("pas d'auth au bout de 5 s : fermée en 4001", async () => {
    const f = await nouvelleFamille();
    const c = await ouvrir(f.familleId);
    const e = await c.fermee(8000);
    expect(e.code).toBe(4001);
  });

  it("famille inconnue : fermée en 4001", async () => {
    const c = await ouvrir("famille-qui-nexiste-pas-1234");
    c.envoyer({ t: "auth", jeton: "x", role: "telephone", depuis: 0 });
    expect((await c.fermee()).code).toBe(4001);
  });
});

describe("publication et reprise", () => {
  it("publier deux fois le même id : le téléphone reçoit les deux, positions croissantes", async () => {
    const f = await nouvelleFamille();
    const tab = await connecter(f, "tablette");
    const tel = await connecter(f, "telephone");
    await tab.recevoir("enregistrements");
    await tel.recevoir("enregistrements");

    tab.envoyer({ t: "publier", items: [{ id: "a", paquet: "AAAA" }] });
    const ack1 = await tab.recevoir("publie");
    expect(ack1.ids).toEqual(["a"]);
    tab.envoyer({ t: "publier", items: [{ id: "a", paquet: "BBBB" }] });
    await tab.recevoir("publie");

    const m1 = await tel.recevoir("enregistrements");
    const m2 = await tel.recevoir("enregistrements");
    expect(m1.items[0]).toMatchObject({ id: "a", paquet: "AAAA" });
    expect(m2.items[0]).toMatchObject({ id: "a", paquet: "BBBB" });
    expect(m2.items[0].position).toBeGreaterThan(m1.items[0].position);
  });

  it("un téléphone avec depuis = première position ne reçoit que la seconde", async () => {
    const f = await nouvelleFamille();
    const tab = await connecter(f, "tablette");
    await tab.recevoir("enregistrements");
    tab.envoyer({ t: "publier", items: [{ id: "a", paquet: "AAAA" }] });
    await tab.recevoir("publie");
    tab.envoyer({ t: "publier", items: [{ id: "b", paquet: "BBBB" }] });
    await tab.recevoir("publie");

    const tout = await connecter(f, "telephone", 0);
    const lot = await tout.recevoir("enregistrements");
    expect(lot.items.map((i) => i.id)).toEqual(["a", "b"]);

    const tel = await connecter(f, "telephone", lot.items[0].position);
    const reste = await tel.recevoir("enregistrements");
    expect(reste.items.map((i) => i.id)).toEqual(["b"]);
  });

  it("un paquet de 400 000 caractères passe, un de 400 001 est ignoré", async () => {
    const f = await nouvelleFamille();
    const tab = await connecter(f, "tablette");
    await tab.recevoir("enregistrements");
    tab.envoyer({ t: "publier", items: [{ id: "gros", paquet: "A".repeat(400000) }] });
    expect((await tab.recevoir("publie")).ids).toEqual(["gros"]);
    tab.envoyer({ t: "publier", items: [{ id: "trop", paquet: "A".repeat(400001) }] });
    tab.envoyer({ t: "publier", items: [{ id: "petit", paquet: "BBBB" }] });
    expect((await tab.recevoir("publie")).ids).toEqual(["petit"]);
    const tel = await connecter(f, "telephone", 0);
    const lot = await tel.recevoir("enregistrements");
    expect(lot.items.map((i) => i.id)).toEqual(["gros", "petit"]);
  });
});

describe("connexion : messages découpés", () => {
  it("trois enregistrements de 400 Ko : plusieurs messages sous 512 Ko, dans l'ordre, puis les réponses", async () => {
    const f = await nouvelleFamille();
    const tab = await connecter(f, "tablette");
    await tab.recevoir("enregistrements");
    for (const [id, c] of [["un", "A"], ["deux", "B"], ["trois", "C"]]) {
      tab.envoyer({ t: "publier", items: [{ id, paquet: c.repeat(400000) }] });
      await tab.recevoir("publie");
    }
    const tel = await connecter(f, "telephone", 0);
    await attendre(() => tel.file.some((m) => m.t === "reponses"));
    const messages = [];
    await new Promise((r) => setTimeout(r, 100));
    const brut = tel.file.slice();
    for (const m of brut) messages.push(m);
    const enr = messages.filter((m) => m.t === "enregistrements");
    expect(enr.length).toBeGreaterThanOrEqual(2);
    for (const m of enr) expect(JSON.stringify(m).length).toBeLessThanOrEqual(512 * 1024);
    expect(enr.flatMap((m) => m.items.map((i) => i.id))).toEqual(["un", "deux", "trois"]);
    const dernierEnr = messages.map((m) => m.t).lastIndexOf("enregistrements");
    expect(messages.findIndex((m) => m.t === "reponses")).toBeGreaterThan(dernierEnr);
  });
});

describe("connexion de la tablette : propositions découpées", () => {
  it("trois propositions de 400 Ko : plusieurs messages sous 512 Ko, dans l'ordre de dépôt", async () => {
    const f = await nouvelleFamille();
    const tel = await connecter(f, "telephone");
    await tel.recevoir("reponses");
    const ids = ["a", "b", "c"].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`);
    for (const id of ids) tel.envoyer({ t: "proposer", id, paquet: id[0].toUpperCase().repeat(400000) });
    await attendre(() => false, 300);
    const tab = await connecter(f, "tablette");
    await attendre(() => tab.file.filter((m) => m.t === "propositions").length >= 2);
    await new Promise((r) => setTimeout(r, 100));
    const props = tab.file.filter((m) => m.t === "propositions");
    expect(props.length).toBeGreaterThanOrEqual(2);
    for (const m of props) expect(JSON.stringify(m).length).toBeLessThanOrEqual(512 * 1024);
    expect(props.flatMap((m) => m.items.map((i) => i.id))).toEqual(ids);
  });
});

describe("propositions qui attendent", () => {
  it("déposée sans tablette, envoyée à la connexion, puis répondue", async () => {
    const f = await nouvelleFamille();
    const tel = await connecter(f, "telephone");
    await tel.recevoir("enregistrements");
    await tel.recevoir("reponses"); // lot initial, vide
    const id = uuid();
    tel.envoyer({ t: "proposer", id, paquet: "PROP" });
    tel.envoyer({ t: "proposer", id, paquet: "PROP" }); // doublon
    await new Promise((r) => setTimeout(r, 100));

    const tab = await connecter(f, "tablette");
    const p = await tab.recevoir("propositions");
    expect(p.items).toEqual([{ id, paquet: "PROP" }]);

    tab.envoyer({ t: "repondre", id, paquet: "REP" });
    const r = await tel.recevoir("reponses");
    expect(r.items[0]).toMatchObject({ id, paquet: "REP" });
    expect(r.items[0].position).toBeGreaterThan(0);

    const tab2 = await connecter(f, "tablette");
    const p2 = await tab2.recevoir("propositions");
    expect(p2.items).toEqual([]);

    // un téléphone qui arrive après retrouve la réponse
    const tel2 = await connecter(f, "telephone", 0);
    const reps = await tel2.recevoir("reponses");
    expect(reps.items.map((i) => i.id)).toEqual([id]);
  });

  it("plusieurs propositions en attente : envoyées dans l'ordre de dépôt", async () => {
    const f = await nouvelleFamille();
    const tel = await connecter(f, "telephone");
    await tel.recevoir("reponses");
    // Ids dans l'ordre inverse de l'alphabet : l'ordre ne vient pas de la clé primaire
    const ids = ["f", "e", "d", "c", "b", "a"].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`);
    for (const id of ids) tel.envoyer({ t: "proposer", id, paquet: "P" + id[0] });
    await new Promise((r) => setTimeout(r, 100));
    const tab = await connecter(f, "tablette");
    const p = await tab.recevoir("propositions");
    expect(p.items.map((i) => i.id)).toEqual(ids);
  });

  it("proposition en direct vers une tablette connectée", async () => {
    const f = await nouvelleFamille();
    const tab = await connecter(f, "tablette");
    await tab.recevoir("propositions");
    const tel = await connecter(f, "telephone");
    const id = uuid();
    tel.envoyer({ t: "proposer", id, paquet: "PROP" });
    const p = await tab.recevoir("propositions");
    expect(p.items).toEqual([{ id, paquet: "PROP" }]);
  });

  it("une réponse de plus de 7 jours est purgée à la réponse suivante", async () => {
    const f = await nouvelleFamille();
    const tab = await connecter(f, "tablette");
    await tab.recevoir("propositions");
    const vieux = uuid();
    // JURIDICTION_LOCALE (vitest.config) : workerd local ignore la juridiction
    const stub = env.FAMILLE.get(env.FAMILLE.idFromName(f.familleId));
    tab.envoyer({ t: "repondre", id: vieux, paquet: "VIEUX" });
    await new Promise((r) => setTimeout(r, 100));
    await runInDurableObject(stub, (_i, etat) => {
      etat.storage.sql.exec("UPDATE reponses SET cree_le = ? WHERE id = ?", Date.now() - 8 * 86400000, vieux);
    });
    tab.envoyer({ t: "repondre", id: uuid(), paquet: "NEUF" });
    await new Promise((r) => setTimeout(r, 100));
    const n = await runInDurableObject(stub, (_i, etat) =>
      etat.storage.sql.exec("SELECT COUNT(*) AS n FROM reponses WHERE id = ?", vieux).one().n);
    expect(n).toBe(0);
  });
});

describe("création concurrente", () => {
  it("deux POST simultanés : un 201 et un 409, la publication fonctionne ensuite", async () => {
    const familleId = `famille-course-${Date.now()}-abcdef`;
    const jeton = "jeton-course";
    const post = async () =>
      (await SELF.fetch(`${BASE}/familles`, {
        method: "POST",
        headers: { Origin: ORIGINE },
        body: JSON.stringify({ familleId, empreinte: await empreinteDe(jeton) }),
      })).status;
    const codes = (await Promise.all([post(), post(), post()])).sort();
    expect(codes).toEqual([201, 409, 409]);
    const tab = await connecter({ familleId, jeton }, "tablette");
    await tab.recevoir("propositions");
    tab.envoyer({ t: "publier", items: [{ id: "a", paquet: "AAAA" }] });
    expect((await tab.recevoir("publie")).ids).toEqual(["a"]);
  });
});

describe("suppression", () => {
  it("DELETE avec le bon jeton : 204, puis l'auth échoue", async () => {
    const f = await nouvelleFamille();
    const mauvais = await SELF.fetch(`${BASE}/familles/${f.familleId}`, {
      method: "DELETE",
      headers: { Origin: ORIGINE, Authorization: "Bearer faux" },
    });
    expect(mauvais.status).toBe(401);
    const r = await SELF.fetch(`${BASE}/familles/${f.familleId}`, {
      method: "DELETE",
      headers: { Origin: ORIGINE, Authorization: `Bearer ${f.jeton}` },
    });
    expect(r.status).toBe(204);
    const c = await connecter(f, "tablette");
    expect((await c.fermee()).code).toBe(4001);
  });
});

describe("origines", () => {
  it("une origine inconnue reçoit 403", async () => {
    const r = await SELF.fetch(`${BASE}/familles`, {
      method: "POST",
      headers: { Origin: "https://ailleurs.test" },
      body: JSON.stringify({ familleId: "x".repeat(20), empreinte: "y".repeat(43) }),
    });
    expect(r.status).toBe(403);
    const ws = await SELF.fetch(`${BASE}/familles/abc/flux`, {
      headers: { Upgrade: "websocket", Origin: "https://ailleurs.test" },
    });
    expect(ws.status).toBe(403);
  });

  it("le CORS ne s'ouvre qu'aux origines autorisées", async () => {
    const r = await SELF.fetch(`${BASE}/familles`, {
      method: "OPTIONS",
      headers: { Origin: ORIGINE, "Access-Control-Request-Method": "POST" },
    });
    expect(r.status).toBe(204);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(ORIGINE);
  });
});

describe("journal", () => {
  it("rien de ce qui passe dans console ne contient un paquet ou un jeton", async () => {
    const espions = ["log", "info", "warn", "error", "debug"].map((m) => vi.spyOn(console, m));
    const f = await nouvelleFamille();
    const tab = await connecter(f, "tablette");
    const tel = await connecter(f, "telephone");
    tab.envoyer({ t: "publier", items: [{ id: "a", paquet: "PAQUET-SECRET" }] });
    await tab.recevoir("publie");
    const mauvais = await ouvrir(f.familleId);
    mauvais.envoyer({ t: "auth", jeton: "JETON-SECRET", role: "tablette", depuis: 0 });
    await mauvais.fermee();
    tel.envoyer({ t: "proposer", id: uuid(), paquet: "PAQUET-SECRET" });
    tel.envoyer("pas du json");
    await new Promise((r) => setTimeout(r, 100));
    const tout = JSON.stringify(espions.flatMap((e) => e.mock.calls));
    expect(tout).not.toContain("PAQUET-SECRET");
    expect(tout).not.toContain("JETON-SECRET");
    expect(tout).not.toContain(f.jeton);
  });
});

// Abonnement Web Push factice mais valide : vraie clé P-256 et secret d'authentification de 16 octets
const faussAbonnement = async (service) => {
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const paire = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const brut = await crypto.subtle.exportKey("raw", paire.publicKey);
  return {
    endpoint: `https://${service}.push.test/envoi/${b64url(crypto.getRandomValues(new Uint8Array(12)))}`,
    expirationTime: null,
    keys: { p256dh: b64url(brut), auth: b64url(auth) },
    // Côté récepteur, pour déchiffrer ce que le serveur envoie
    prive: paire.privateKey,
    secretAuth: auth,
    publicBrut: new Uint8Array(brut),
  };
};

const deB64url = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const concat = (...t) => {
  const r = new Uint8Array(t.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of t) { r.set(x, i); i += x.length; }
  return r;
};
const hkdf = async (sel, ikm, info, n) => {
  const cle = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info }, cle, n * 8));
};

// Déchiffre un corps aes128gcm (RFC 8188 et RFC 8291) avec la clé privée du récepteur
const dechiffrerPush = async (corps, abo) => {
  const c = new Uint8Array(corps);
  const sel = c.slice(0, 16);
  const tailleCle = c[20];
  const cleServeur = c.slice(21, 21 + tailleCle);
  const chiffre = c.slice(21 + tailleCle);
  const pubServeur = await crypto.subtle.importKey("raw", cleServeur, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const partage = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pubServeur }, abo.prive, 256));
  const enc = new TextEncoder();
  const prk = await hkdf(abo.secretAuth, partage, concat(enc.encode("WebPush: info\0"), abo.publicBrut, cleServeur), 32);
  const cek = await hkdf(sel, prk, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sel, prk, enc.encode("Content-Encoding: nonce\0"), 12);
  const cleAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const clair = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, cleAes, chiffre));
  let fin = clair.length;
  while (fin > 0 && clair[fin - 1] === 0) fin--;
  expect(clair[fin - 1]).toBe(2); // délimiteur du dernier enregistrement
  return new TextDecoder().decode(clair.slice(0, fin - 1));
};

const api = (f, chemin, methode = "GET", corps, jeton = f.jeton) =>
  SELF.fetch(`${BASE}/familles/${f.familleId}${chemin}`, {
    method: methode,
    headers: { Origin: ORIGINE, ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });

// Faux service de push : note les appels, répond avec le statut choisi par endpoint
const fauxPush = (statuts = {}) => {
  const appels = [];
  const reel = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (entree, init) => {
    const url = typeof entree === "string" ? entree : entree.url;
    if (!url.includes(".push.test/")) return reel(entree, init);
    appels.push({ url, init });
    return new Response(null, { status: statuts[url] ?? 201 });
  });
  return appels;
};

describe("alertes Web Push", () => {
  it("GET /cle-vapid renvoie la clé publique", async () => {
    const r = await SELF.fetch(`${BASE}/cle-vapid`, { headers: { Origin: ORIGINE } });
    expect(r.status).toBe(200);
    expect((await r.json()).cle).toBe(env.VAPID_PUBLIQUE);
    const refus = await SELF.fetch(`${BASE}/cle-vapid`, { headers: { Origin: "https://ailleurs.test" } });
    expect(refus.status).toBe(403);
  });

  it("deux abonnements puis une alerte : deux envois, paquet tel quel, TTL 300 s, urgence haute", async () => {
    const f = await nouvelleFamille();
    const a = await faussAbonnement("un");
    const b = await faussAbonnement("deux");
    expect((await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: a })).status).toBe(204);
    expect((await api(f, "/abonnements", "POST", { appareil: "tel-b", abonnement: b })).status).toBe(204);
    const appels = fauxPush();
    const r = await api(f, "/alertes", "POST", { paquet: "PAQUET-ALERTE" });
    expect(r.status).toBe(202);
    expect(appels.map((x) => x.url).sort()).toEqual([a.endpoint, b.endpoint].sort());
    for (const x of appels) {
      const h = new Headers(x.init.headers);
      expect(h.get("ttl")).toBe("300");
      expect(h.get("urgency")).toBe("high");
      expect(h.get("content-encoding")).toBe("aes128gcm");
      expect(h.get("authorization")).toMatch(/^vapid t=.+, k=/);
    }
    // Le paquet arrive inchangé : on déchiffre le corps avec la clé de chaque récepteur
    for (const abo of [a, b]) {
      const x = appels.find((y) => y.url === abo.endpoint);
      expect(await dechiffrerPush(x.init.body, abo)).toBe("PAQUET-ALERTE");
    }
  });

  it("le plus gros paquet permis donne un corps accepté par Mozilla pour Android (≤ 3070 octets), sans remplissage", async () => {
    const f = await nouvelleFamille();
    const a = await faussAbonnement("un");
    expect((await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: a })).status).toBe(204);
    const appels = fauxPush();
    const paquet = "A".repeat(2900);
    expect((await api(f, "/alertes", "POST", { paquet })).status).toBe(202);
    expect(appels).toHaveLength(1);
    const corps = new Uint8Array(appels[0].init.body);
    expect(corps.byteLength).toBeLessThanOrEqual(3070);
    expect(await dechiffrerPush(appels[0].init.body, a)).toBe(paquet);
    // Un petit paquet n'est pas gonflé à 4096 octets
    const petits = fauxPush();
    await api(f, "/alertes", "POST", { paquet: "PETIT" });
    expect(new Uint8Array(petits[0].init.body).byteLength).toBeLessThan(200);
  });

  it("le même appareil remplace son abonnement", async () => {
    const f = await nouvelleFamille();
    const ancien = await faussAbonnement("un");
    const nouveau = await faussAbonnement("deux");
    await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: ancien });
    await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: nouveau });
    const appels = fauxPush();
    await api(f, "/alertes", "POST", { paquet: "P" });
    expect(appels.map((x) => x.url)).toEqual([nouveau.endpoint]);
  });

  it("DELETE d'un abonnement : plus d'envoi vers cet appareil", async () => {
    const f = await nouvelleFamille();
    const a = await faussAbonnement("un");
    await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: a });
    expect((await api(f, "/abonnements/tel-a", "DELETE")).status).toBe(204);
    const appels = fauxPush();
    await api(f, "/alertes", "POST", { paquet: "P" });
    expect(appels).toHaveLength(0);
  });

  it("un service qui répond 410 ou 404 : l'abonnement disparaît, un 500 le garde", async () => {
    const f = await nouvelleFamille();
    const mort = await faussAbonnement("un");
    const absent = await faussAbonnement("deux");
    const panne = await faussAbonnement("trois");
    await api(f, "/abonnements", "POST", { appareil: "mort", abonnement: mort });
    await api(f, "/abonnements", "POST", { appareil: "absent", abonnement: absent });
    await api(f, "/abonnements", "POST", { appareil: "panne", abonnement: panne });
    fauxPush({ [mort.endpoint]: 410, [absent.endpoint]: 404, [panne.endpoint]: 500 });
    expect((await api(f, "/alertes", "POST", { paquet: "P" })).status).toBe(202);
    vi.restoreAllMocks();
    const appels = fauxPush();
    await api(f, "/alertes", "POST", { paquet: "P" });
    expect(appels.map((x) => x.url)).toEqual([panne.endpoint]);
  });

  it("sans Bearer valide : 401 et aucun envoi", async () => {
    const f = await nouvelleFamille();
    const a = await faussAbonnement("un");
    await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: a });
    const appels = fauxPush();
    expect((await api(f, "/alertes", "POST", { paquet: "P" }, null)).status).toBe(401);
    expect((await api(f, "/alertes", "POST", { paquet: "P" }, "mauvais")).status).toBe(401);
    expect((await api(f, "/abonnements", "POST", { appareil: "x", abonnement: a }, "mauvais")).status).toBe(401);
    expect((await api(f, "/abonnements/tel-a", "DELETE", undefined, "mauvais")).status).toBe(401);
    expect(appels).toHaveLength(0);
  });

  it("hôtes hors liste, port, IP ou localhost : 400 ; un hôte fcm est accepté", async () => {
    const f = await nouvelleFamille();
    const a = await faussAbonnement("un");
    for (const endpoint of [
      "https://localhost/x",
      "https://127.0.0.1/x",
      "https://fcm.googleapis.com:8443/x",
      "https://evil.example/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://user:mdp@fcm.googleapis.com/x",
    ]) {
      expect((await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: { ...a, endpoint } })).status).toBe(400);
    }
    const ok = { ...a, endpoint: "https://fcm.googleapis.com/fcm/send/abc" };
    expect((await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: ok })).status).toBe(204);
  });

  it("entrées invalides : 400 ; corps trop gros : 413", async () => {
    const f = await nouvelleFamille();
    const a = await faussAbonnement("un");
    const http = { ...a, endpoint: "http://un.push.test/x" };
    expect((await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: http })).status).toBe(400);
    expect((await api(f, "/abonnements", "POST", { appareil: "pas valide!", abonnement: a })).status).toBe(400);
    expect((await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: { ...a, keys: { auth: "x", p256dh: "y" } } })).status).toBe(400);
    expect((await api(f, "/alertes", "POST", { paquet: "pas du base64url !" })).status).toBe(400);
    expect((await api(f, "/alertes", "POST", { paquet: "A".repeat(2901) })).status).toBe(400);
    expect((await api(f, "/alertes", "POST", { paquet: "A".repeat(20000) })).status).toBe(413);
  });

  it("un abonnement dont l'envoi échoue en réseau ne bloque pas les autres", async () => {
    const f = await nouvelleFamille();
    const a = await faussAbonnement("un");
    const b = await faussAbonnement("deux");
    await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: a });
    await api(f, "/abonnements", "POST", { appareil: "tel-b", abonnement: b });
    const reel = globalThis.fetch;
    const vus = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (e, init) => {
      const url = typeof e === "string" ? e : e.url;
      if (!url.includes(".push.test/")) return reel(e, init);
      vus.push(url);
      if (url === a.endpoint) throw new Error("réseau coupé");
      return new Response(null, { status: 201 });
    });
    expect((await api(f, "/alertes", "POST", { paquet: "P" })).status).toBe(202);
    expect(vus).toHaveLength(2);
  });

  it("ni paquet ni endpoint dans la console", async () => {
    const espions = ["log", "info", "warn", "error", "debug"].map((m) => vi.spyOn(console, m));
    const f = await nouvelleFamille();
    const a = await faussAbonnement("secret");
    await api(f, "/abonnements", "POST", { appareil: "tel-a", abonnement: a });
    fauxPush({ [a.endpoint]: 410 });
    await api(f, "/alertes", "POST", { paquet: "PAQUET-SECRET" });
    const tout = JSON.stringify(espions.flatMap((e) => e.mock.calls));
    expect(tout).not.toContain("PAQUET-SECRET");
    expect(tout).not.toContain(a.endpoint);
    expect(tout).not.toContain(f.jeton);
  });
});
