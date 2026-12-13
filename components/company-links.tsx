"use client";

import type { MouseEvent } from "react";
import { websiteHost } from "@/lib/portfolio";

export function CompanyLinks({
  htgfUrl,
  website,
  htgfLabel,
  roundLabel,
  roundUrl,
}: {
  htgfUrl?: string | null;
  website?: string | null;
  htgfLabel: string;
  roundLabel?: string | null;
  roundUrl?: string | null;
}) {
  const site = website?.trim() ?? "";
  const round = roundLabel?.trim() ?? "";
  const roundHref = roundUrl?.trim() || htgfUrl || "";
  if (!htgfUrl && !site && !(round && roundHref)) return null;

  function keepRow(event: MouseEvent<HTMLAnchorElement>) {
    event.stopPropagation();
  }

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
    </p>
  );
}
