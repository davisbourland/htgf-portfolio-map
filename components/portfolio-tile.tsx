import type { MapCompany } from "@/lib/portfolio";

export function TileMeta({ company }: { company: MapCompany }) {
  const bits = [
    company.foundedYear ? String(company.foundedYear) : null,
    company.stageLabel,
  ].filter(Boolean);
  return (
    <div className="mt-1 space-y-1">
      {company.shortDescription ? (
        <p className="line-clamp-3 text-sm leading-snug text-ink/80 dark:text-fond/80">
          {company.shortDescription}
        </p>
      ) : null}
      {bits.length > 0 ? (
        <p className="text-xs font-heading tracking-wide text-ink/70 dark:text-fond/70">
          {bits.join(" · ")}
        </p>
      ) : null}
      {company.sectors.length > 0 ? (
        <p className="line-clamp-2 text-xs leading-snug text-ink/70 dark:text-fond/70">
          {company.sectors.join(" · ")}
        </p>
      ) : null}
    </div>
  );
}
