"use client";

import Link from "next/link";
import type { KeyboardEvent, MouseEvent } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { TileMeta } from "@/components/portfolio-tile";
import { STATUS_COLORS, type MapCompany } from "@/lib/portfolio";

export function PortfolioListItem({
  company,
  locale,
  selected = false,
  onSelect,
  viewProfileLabel = "View company",
  openProfileInNewTab = false,
}: {
  company: MapCompany;
  locale: string;
  selected?: boolean;
  onSelect?: (id: string) => void;
  viewProfileLabel?: string;
  openProfileInNewTab?: boolean;
}) {
  const color = STATUS_COLORS[company.status].map;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect?.(company.id)}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect?.(company.id);
        }
      }}
      className={`block border-b border-brand-200 px-4 py-4 transition dark:border-white/10 ${
        selected ? "border-l-4 bg-white dark:bg-white/5" : "border-l-4 border-l-transparent hover:bg-white/70 dark:hover:bg-white/5"
      }`}
      style={selected ? { borderLeftColor: color } : undefined}
    >
      <div className="flex items-start gap-3">
        <CompanyLogo
          url={company.logoUrl}
          name={company.name}
          missing={company.logoMissing}
          className="size-16 rounded-2xl"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-lg text-ink dark:text-fond">
            {company.name}
          </h3>
          <TileMeta company={company} />
          <Link
            href={`/${locale}/companies/${company.slug}`}
            {...(openProfileInNewTab
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            onClick={(event: MouseEvent<HTMLAnchorElement>) => event.stopPropagation()}
            className="mt-2 inline-flex font-heading text-sm text-berry hover:text-ink dark:hover:text-fond"
          >
            {viewProfileLabel} →
          </Link>
        </div>
      </div>
    </div>
  );
}
