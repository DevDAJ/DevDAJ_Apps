import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/server.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "devdaj-web",
    entrypoint,
    compatibilityDate: "2026-12-18",
    compatibilityFlags: ["nodejs_compat"],
    env: {
      ASSETS: bindings.assets(),
      // Required Worker secrets: deploy fails until they are set. Optional ones are in README.md.
      SUPABASE_URL: bindings.secret(),
      SUPABASE_ANON_KEY: bindings.secret(),
      SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
      OPENROUTER_API_KEY: bindings.secret(),
    },
    observability: { logs: { enabled: true }, traces: { enabled: true } },
  },
});
