"use client";

import { CompanyLinks } from "@/components/company-links";
import { CompanyLogo } from "@/components/company-logo";
import { TileMeta } from "@/components/portfolio-tile";
import { useIsLgUp } from "@/lib/use-is-lg-up";
import { STATUS_COLORS, type CompanyStatus, type MapCompany } from "@/lib/portfolio";

export function PortfolioMapPopup({
  company,
  viewProfileLabel,
  mapsLabel,
}: {
  company: MapCompany;
  viewProfileLabel: string;
  mapsLabel?: string;
}) {
  const isLgUp = useIsLgUp();

  const hasLogo = Boolean(company.logoUrl) && !company.logoMissing;

  return (
    <article className={isLgUp ? "w-[min(100vw-2rem,20rem)] p-3 pr-7" : "w-[min(100vw-3rem,18rem)] p-3 pr-7"}>
      {company.status === "exited" || company.status === "ipo" ? (
        <div className="mb-2">
          <span
            className="inline-flex rounded-full px-2 py-0.5 font-heading text-[11px] uppercase tracking-wide text-white"
            style={{ backgroundColor: STATUS_COLORS[company.status].map }}
          >
            {company.status === "ipo" ? "IPO" : "Exit"}
          </span>
        </div>
      ) : null}
      <div className="min-w-0">
        {hasLogo ? (
          <CompanyLogo
            url={company.logoUrl}
            name={company.name}
            missing={company.logoMissing}
            decorative={false}
            className="h-16 w-full"
          />
        ) : (
          <h3 className="font-display text-base leading-snug text-ink dark:text-fond">{company.name}</h3>
        )}
        <TileMeta company={company} />
      </div>
      <CompanyLinks
        htgfUrl={company.htgfUrl}
        website={company.website}
        htgfLabel={viewProfileLabel}
        roundLabel={company.lastRound}
        roundUrl={company.lastRoundUrl}
        mapsQuery={company.mapsQuery}
        mapsLabel={mapsLabel}
      />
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
