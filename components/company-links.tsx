"use client";

import type { MouseEvent } from "react";
import { googleMapsSearchUrl, websiteHost } from "@/lib/portfolio";

function MapsMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path
        fill="#34A853"
        d="M12 22.2c-.4 0-.8-.2-1-.5C8.2 17.8 4.5 13.6 4.5 9.6 4.5 5.4 7.8 2 12 2s7.5 3.4 7.5 7.6c0 4-3.7 8.2-6.5 12.1-.2.3-.6.5-1 .5z"
      />
      <path
        fill="#FBBC04"
        d="M12 2c2.2 0 4.2.9 5.6 2.4L12 10.2 6.4 4.4C7.8 2.9 9.8 2 12 2z"
      />
      <path
        fill="#EA4335"
        d="M17.6 4.4A7.46 7.46 0 0 1 19.5 9.6c0 1.6-.7 3.3-1.7 4.9L12 10.2l5.6-5.8z"
      />
      <path
        fill="#4285F4"
        d="M4.5 9.6c0-2 .8-3.8 2-5.2L12 10.2 6.4 14.6C5.3 12.9 4.5 11.2 4.5 9.6z"
      />
      <circle cx="12" cy="9.6" r="2.6" fill="#fff" />
    </svg>
  );
}

export function CompanyLinks({
  htgfUrl,
  website,
  htgfLabel,
  roundLabel,
  roundUrl,
  mapsQuery,
  mapsLabel,
}: {
  htgfUrl?: string | null;
  website?: string | null;
  htgfLabel: string;
  roundLabel?: string | null;
  roundUrl?: string | null;
  mapsQuery?: string | null;
  mapsLabel?: string;
}) {
  const site = website?.trim() ?? "";
  const round = roundLabel?.trim() ?? "";
  const roundHref = roundUrl?.trim() || htgfUrl || "";
  const mapsHref = mapsQuery?.trim() ? googleMapsSearchUrl(mapsQuery.trim()) : "";
  if (!htgfUrl && !site && !(round && roundHref) && !mapsHref) return null;

  function keepRow(event: MouseEvent<HTMLAnchorElement>) {
    event.stopPropagation();
  }

  const hasTextLinks = Boolean(htgfUrl || site || (round && roundHref));
  const mapsTitle = mapsLabel || "Open in Google Maps";

  return (
    <p className="mt-2 text-sm">
      {htgfUrl ? (
        <a
          href={htgfUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={keepRow}
          className="font-heading text-berry hover:text-ink dark:hover:text-fond"
        >
          {htgfLabel}
        </a>
      ) : null}
      {htgfUrl && site ? (
        <span className="text-ink/35 dark:text-fond/40" aria-hidden>
          {" | "}
        </span>
      ) : null}
      {site ? (
        <a
          href={site}
          target="_blank"
          rel="noopener noreferrer"
          onClick={keepRow}
          className="text-ink/70 underline decoration-ink/25 underline-offset-2 hover:text-ink dark:text-fond/70 dark:decoration-fond/25 dark:hover:text-fond"
        >
          {websiteHost(site)}
        </a>
      ) : null}
      {(htgfUrl || site) && round && roundHref ? (
        <span className="text-ink/35 dark:text-fond/40" aria-hidden>
          {" | "}
        </span>
      ) : null}
      {round && roundHref ? (
        <a
          href={roundHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={keepRow}
          className="text-ink/70 underline decoration-ink/25 underline-offset-2 hover:text-ink dark:text-fond/70 dark:decoration-fond/25 dark:hover:text-fond"
        >
          {round}
        </a>
      ) : null}
      {mapsHref ? (
        <span className="whitespace-nowrap">
          {hasTextLinks ? (
            <span className="text-ink/35 dark:text-fond/40" aria-hidden>
              {" | "}
            </span>
          ) : null}
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={keepRow}
            aria-label={mapsTitle}
            title={mapsTitle}
            className="inline-flex align-middle hover:opacity-80"
          >
            <MapsMark className="size-4" />
          </a>
        </span>
      ) : null}
    </p>
  );
}
