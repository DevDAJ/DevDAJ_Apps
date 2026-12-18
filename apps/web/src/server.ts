/**
 * Cloudflare Worker entry (and TanStack Start's server entry). Static assets, including the Pantry
 * web export copied to `/pantry/app/` at deploy, are served before this runs.
 */
import handler from "@tanstack/react-start/server-entry";
import { app } from "./server/app";

// Workers allow `new Function` only during startup, so Elysia compiles every route now.
app.compile();

const pantryPrefix = "/pantry/app";

interface Env {
  ASSETS: { fetch(input: Request | URL | string): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      pathname.startsWith(`${pantryPrefix}/`)
    ) {
      // Missing files 404 so the service worker never caches the HTML shell as a script.
      if (pathname.slice(pathname.lastIndexOf("/")).includes(".")) {
        return new Response("Not found.", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      return env.ASSETS.fetch(new URL(`${pantryPrefix}/`, request.url));
    }
    return handler.fetch(request);
  },
};
