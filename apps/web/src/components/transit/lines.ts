import type { AppStatus, LineColor } from "@/catalog";

/** CSS colour for each line ink (tokens live in app.css). */
export const LINE_INK: Record<LineColor | "purple" | "cobalt" | "porcelain", string> = {
  blue: "var(--line-blue)",
  amber: "var(--line-amber)",
  green: "var(--line-green)",
  purple: "var(--line-purple)",
  cobalt: "var(--line-cobalt)",
  porcelain: "var(--foreground)",
};

/** Service state in the network's own words. */
export const SERVICE: Record<AppStatus, { label: string; planned: boolean }> = {
  live: { label: "In service", planned: false },
  beta: { label: "Trial service", planned: false },
  coming_soon: { label: "Under construction", planned: true },
};
