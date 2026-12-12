import type { MapCompany } from "@/lib/portfolio";

export function TileMeta({ company }: { company: MapCompany }) {
  if (!company.shortDescription) return null;
  return (
    <p className="mt-1 line-clamp-3 text-sm leading-snug text-ink/80 dark:text-fond/80">
      {company.shortDescription}
    </p>
  );
}
