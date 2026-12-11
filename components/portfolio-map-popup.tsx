"use client";

import Link from "next/link";
import { CompanyLogo } from "@/components/company-logo";
import { TileMeta } from "@/components/portfolio-tile";
import { useIsLgUp } from "@/lib/use-is-lg-up";
import { STATUS_COLORS, type CompanyStatus, type MapCompany } from "@/lib/portfolio";

function ProfileArrowIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14" />
      <path d="M13 6l6 6-6 6" />
    </svg>
  );
}

export function PortfolioMapPopup({
  company,
  locale,
  viewProfileLabel,
}: {
  company: MapCompany;
  locale: string;
  viewProfileLabel: string;
}) {
  const isLgUp = useIsLgUp();
  const profileHref = `/${locale}/companies/${company.slug}`;
  const openInNewTab = isLgUp ? ({ target: "_blank", rel: "noopener noreferrer" } as const) : {};

  return (
    <article className={isLgUp ? "w-[min(100vw-2rem,18rem)] p-3" : "w-[min(100vw-3rem,16rem)] p-2.5 pr-7"}>
      <div className="flex items-start gap-2">
        <CompanyLogo
          url={company.logoUrl}
          name={company.name}
          missing={company.logoMissing}
          className="size-10"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-sm leading-snug text-ink dark:text-fond">
            {company.name}
          </h3>
          <TileMeta company={company} />
        </div>
        {!isLgUp ? (
          <Link
            href={profileHref}
            aria-label={viewProfileLabel}
            title={viewProfileLabel}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-ink text-white"
          >
            <ProfileArrowIcon className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {isLgUp ? (
        <Link
          href={profileHref}
          {...openInNewTab}
          className="mt-2 inline-flex font-heading text-sm text-berry"
        >
          {viewProfileLabel} →
        </Link>
      ) : null}
    </article>
  );
}

export function PortfolioMapStackPopup({
  members,
  chooseLabel,
  onChoose,
}: {
  members: MapCompany[];
  chooseLabel: string;
  onChoose: (id: string) => void;
}) {
  return (
    <article className="w-[min(100vw-2rem,18rem)] p-3 pr-8">
      <p className="font-heading text-sm text-ink dark:text-fond">{chooseLabel}</p>
      <ul className="mt-2 max-h-64 space-y-1 overflow-auto">
        {members.map((member) => (
          <li key={member.id}>
            <button
              type="button"
              onClick={() => onChoose(member.id)}
              className="flex w-full items-center gap-2 rounded-2xl border border-brand-200 px-2 py-1.5 text-left hover:bg-fond dark:border-white/15 dark:hover:bg-white/5"
            >
              <span
                className="inline-block size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: STATUS_COLORS[member.status as CompanyStatus].map }}
                aria-hidden
              />
              <CompanyLogo
                url={member.logoUrl}
                name={member.name}
                missing={member.logoMissing}
                className="size-8 rounded-lg"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-heading text-sm text-ink dark:text-fond">
                  {member.name}
                </span>
                <span className="block truncate text-xs text-ink/70 dark:text-fond/70">
                  {[member.foundedYear ? String(member.foundedYear) : null, member.stageLabel, member.sectors[0]]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
}
