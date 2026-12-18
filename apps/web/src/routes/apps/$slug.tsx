import { createFileRoute, notFound } from "@tanstack/react-router";
import { findApp } from "@/catalog";
import { FinancePage } from "@/components/apps/FinancePage";
import { FitnexxPage } from "@/components/apps/FitnexxPage";
import { PantryPage } from "@/components/apps/PantryPage";
import { SITE_URL, siteUrl } from "@/lib/site";

/*
 * Each app page is its own world with its own layout: the root shell sets [data-app=<slug>] so
 * app.css swaps ground, ink, shape and display face, and each slug gets its own page component.
 * Only the landing page uses the metro-line theme.
 */
export const Route = createFileRoute("/apps/$slug")({
  loader: ({ params }) => {
    const app = findApp(params.slug);
    if (!app) throw notFound();
    return app;
  },
  head: ({ loaderData: app }) => {
    if (!app) return {};
    const title = `${app.name} · Apps by DevDAJ`;
    const url = siteUrl(`/apps/${app.slug}`);
    return {
      meta: [
        { title },
        { name: "description", content: app.description },
        { property: "og:title", content: title },
        { property: "og:description", content: app.description },
        ...(app.shareImage
          ? [
              { property: "og:image", content: siteUrl(app.shareImage) },
              { name: "twitter:image", content: siteUrl(app.shareImage) },
            ]
          : []),
        ...(SITE_URL ? [{ property: "og:url", content: url }] : []),
      ],
      links: SITE_URL ? [{ rel: "canonical", href: url }] : [],
    };
  },
  component: AppPage,
});

function AppPage() {
  const app = Route.useLoaderData();
  if (app.slug === "fitnexx") return <FitnexxPage app={app} />;
  if (app.slug === "pantry") return <PantryPage app={app} />;
  return <FinancePage app={app} />;
}
