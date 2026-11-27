import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { generateKeyPairSync } from "node:crypto";

// Clés VAPID de test, générées à chaque lancement : aucun secret dans le dépôt
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = privateKey.export({ format: "jwk" });
const brut = publicKey.export({ format: "der", type: "spki" }).subarray(-65);
const VAPID_PUBLIQUE = Buffer.from(brut).toString("base64url");

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.toml" },
      // Origines de test, indépendantes du port de dev de wrangler.toml
      miniflare: { bindings: { JURIDICTION_LOCALE: "1", VAPID_PUBLIQUE, VAPID_PRIVEE: jwk.d, VAPID_SUJET: "mailto:test@exemple.test", HOTES_PUSH: "*.push.test,fcm.googleapis.com", ORIGINES: "http://localhost:8123,http://127.0.0.1:8123" } },
    }),
  ],
  test: { testTimeout: 15000 },
});
