export function CompanyLogo({
  url,
  name,
  missing,
  className,
  decorative = true,
}: {
  url: string | null;
  name: string;
  missing: boolean;
  className?: string;
  /** When false, the image name is the accessible name. Use that where no heading repeats it. */
  decorative?: boolean;
}) {
  const frame = `flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-2 ring-1 ring-brand-200 dark:bg-white dark:ring-brand-200 ${className ?? "size-12"}`;
  if (!url || missing) {
    return (
      <span className={`${frame} font-heading text-lg text-ink`} aria-hidden={decorative}>
        {name.trim().slice(0, 1).toUpperCase() || "·"}
      </span>
    );
  }
  return (
    <span className={frame}>
      {/* Logos are public files on htgf.de. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={decorative ? "" : name} className="h-full w-full object-contain" />
    </span>
  );
}
