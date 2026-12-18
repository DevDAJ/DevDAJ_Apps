import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  ChevronRight,
  ClipboardList,
  Droplet,
  Dumbbell,
  MapPin,
  UtensilsCrossed,
} from "lucide-react";
import type { ComponentType } from "react";
import type { AppEntry } from "@/catalog";
import { SERVICE } from "@/components/transit/lines";
import { cn } from "@/lib/utils";
import { BackLink, otherApps, PartnerName, StoreButtons } from "./shared";

/*
 * Fitnexx looks like the app itself (apps/fitnexx/lib/theme.ts): navy ground, rounded cards with a
 * thin border, pill buttons, small tracked uppercase labels, blue as the action colour, and the
 * app's green and amber pills for state.
 */

type Icon = ComponentType<{ className?: string }>;
const STOP_ICON: Record<string, Icon> = {
  Workouts: Dumbbell,
  Meals: UtensilsCrossed,
  "Body & water": Droplet,
};
const HIGHLIGHT_ICONS: Icon[] = [ClipboardList, Activity, MapPin];

const card = "rounded-[1.5rem] border border-border bg-surface";
const label = "text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase";
const heading = "text-3xl font-bold tracking-tight sm:text-4xl";
const pill =
  "inline-flex h-12 items-center gap-2 rounded-full px-6 text-[0.95rem] font-semibold no-underline transition-colors";

/** A phone screen in a rounded frame, in the app's dark or light mode to match the site. */
function Screen({
  shot,
  alt,
  eager,
}: {
  shot: { src: string; srcLight: string };
  alt: string;
  eager?: boolean;
}) {
  const frame = "h-auto w-full rounded-[1.75rem] border border-border bg-background";
  const loading = eager ? "eager" : "lazy";
  // The hidden one is display:none, so a lazy image in the other mode is never downloaded.
  return (
    <>
      <img
        src={shot.src}
        alt={alt}
        width={360}
        height={768}
        loading={loading}
        className={cn(frame, "hidden dark:block")}
      />
      <img
        src={shot.srcLight}
        alt={alt}
        width={360}
        height={768}
        loading={loading}
        className={cn(frame, "block dark:hidden")}
      />
    </>
  );
}

export function FitnexxPage({ app }: { app: AppEntry }) {
  const running = !SERVICE[app.status].planned;
  const [hero, ...screens] = app.screenshots ?? [];
  return (
    <main>
      <section className="mx-auto max-w-[72rem] px-4 pt-8 sm:px-8">
        <BackLink />

        {/* Hero: the pitch beside the app's own dashboard. */}
        <div className="mt-8 grid items-center gap-12 lg:grid-cols-[1fr_20rem]">
          <div>
            <div className="flex items-center gap-4">
              {app.logo && (
                <img
                  src={app.logo.src}
                  alt={app.logo.alt}
                  width={64}
                  height={64}
                  className="size-16 shrink-0 rounded-2xl"
                />
              )}
              <span
                className={cn(
                  "inline-flex h-7 items-center gap-2 rounded-full border px-3 text-xs font-semibold",
                  running
                    ? "border-brand/40 bg-accent text-brand"
                    : "border-[var(--warning)]/40 text-[var(--warning)]",
                )}
              >
                <span aria-hidden className="size-1.5 rounded-full bg-current" />
                {SERVICE[app.status].label}
              </span>
            </div>
            <h1 className="mt-8 text-[clamp(3.25rem,8vw,5.5rem)] leading-[0.95] font-bold tracking-[-0.04em]">
              {app.name}
            </h1>
            <p className="mt-4 max-w-[24ch] text-[clamp(1.4rem,2.6vw,1.9rem)] leading-tight font-semibold tracking-tight">
              {app.tagline}
            </p>
            <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">
              {app.description}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <StoreButtons
                app={app}
                buttonClass={cn(pill, "bg-brand text-brand-foreground hover:bg-brand/90")}
                emptyClass={cn(
                  pill,
                  "border border-dashed border-input font-medium text-muted-foreground",
                )}
              />
              <a
                href="#works-with"
                className={cn(pill, "border border-input text-foreground hover:bg-muted")}
              >
                Works with
                <ArrowRight className="size-4" aria-hidden />
              </a>
            </div>
          </div>
          {hero && (
            <div className="mx-auto w-full max-w-60 lg:max-w-none">
              <Screen shot={hero} alt={`${app.name} ${hero.caption.toLowerCase()} screen`} eager />
            </div>
          )}
        </div>

        {/* What it tracks: rows like the app's Today card. */}
        <div className={cn(card, "mt-16 p-6 sm:p-8")}>
          <h2 className={label}>What it tracks</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {app.stops.map((stop) => {
              const Icon = STOP_ICON[stop] ?? Dumbbell;
              return (
                <li key={stop} className="flex items-center gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-brand">
                    <Icon className="size-6" />
                  </span>
                  <span className="text-xl font-semibold">{stop}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* The rest of the app's screens. */}
      {screens.length > 0 && (
        <section className="mx-auto max-w-[72rem] px-4 pt-24 sm:px-8">
          <h2 className={heading}>Inside the app</h2>
          <p className="mt-3 max-w-[56ch] text-lg text-muted-foreground">
            Real screens from the Android app, filled with generated demo data.
          </p>
          <ul className="mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 md:grid md:grid-cols-4 md:overflow-visible md:pb-0">
            {screens.map((shot) => (
              <li
                key={shot.src}
                className="w-[62vw] max-w-64 shrink-0 snap-start md:w-auto md:max-w-none"
              >
                <figure>
                  <Screen shot={shot} alt={`${app.name} ${shot.caption.toLowerCase()} screen`} />
                  <figcaption className={cn(label, "mt-3 text-center")}>{shot.caption}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Highlights: one card each. */}
      <section className="mx-auto max-w-[72rem] px-4 pt-24 sm:px-8">
        <h2 className={heading}>Built for the gym floor</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {app.highlights.map((highlight, i) => {
            const Icon = HIGHLIGHT_ICONS[i % HIGHLIGHT_ICONS.length];
            return (
              <li key={highlight} className={cn(card, "flex flex-col gap-6 p-6")}>
                <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-brand">
                  <Icon className="size-6" />
                </span>
                <p className="text-lg leading-snug font-semibold">{highlight}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* How it works with the other apps: a list card with the app's state pills. */}
      <section id="works-with" className="mx-auto max-w-[72rem] scroll-mt-24 px-4 pt-24 sm:px-8">
        <h2 className={heading}>Works with</h2>
        <p className="mt-3 max-w-[56ch] text-lg text-muted-foreground">
          Everything passes through an encrypted folder on your phone, never through a server.
        </p>
        <ul className={cn(card, "mt-8 divide-y divide-border")}>
          {app.transfers.map((t) => {
            const planned = t.status === "planned";
            return (
              <li
                key={`${t.with}-${t.carries}`}
                className="flex flex-col gap-2 p-6 sm:flex-row sm:items-center sm:gap-6"
              >
                <div className="flex-1">
                  <p className={label}>{t.direction === "in" ? "From" : "To"}</p>
                  <p className="mt-1 text-lg font-semibold">
                    <PartnerName transfer={t} />
                  </p>
                  <p className="mt-1 text-muted-foreground">{t.carries}</p>
                </div>
                <span
                  className={cn(
                    "inline-flex h-7 w-fit items-center rounded-lg px-2.5 text-xs font-semibold",
                    planned
                      ? "bg-[var(--warning)] text-[#07111f]"
                      : "border border-[var(--success)]/50 text-[var(--success)]",
                  )}
                >
                  {planned ? "Planned" : "Running"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Other apps. */}
      <section className="mx-auto max-w-[72rem] px-4 pt-24 pb-24 sm:px-8">
        <h2 className={heading}>Other DevDAJ apps</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {otherApps(app).map((other) => (
            <li key={other.slug}>
              <Link
                to="/$slug"
                params={{ slug: other.slug }}
                className={cn(
                  card,
                  "group flex items-center justify-between gap-4 p-6 text-foreground no-underline transition-colors hover:border-input hover:bg-card",
                )}
              >
                <span>
                  <span className="block text-xl font-semibold">{other.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{other.tagline}</span>
                </span>
                <ChevronRight
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
