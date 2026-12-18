/** Public origin of the website (e.g. https://apps.example.com), unset in dev. No trailing slash. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL ?? "").replace(/\/+$/, "");

/** Absolute URL for a site path when SITE_URL is set, else the path unchanged. */
export function siteUrl(path: string): string {
  return SITE_URL ? `${SITE_URL}${path}` : path;
}
