export function CompanyLogo({
  url,
  name,
  missing,
  className,
}: {
  url: string | null;
  name: string;
  missing: boolean;
  className?: string;
}) {
  const frame = `flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-brand-200 dark:bg-fond dark:ring-white/20 ${className ?? "size-12"}`;
  if (!url || missing) {
    return (
      <span className={`${frame} font-heading text-lg text-ink`} aria-hidden>
        {name.trim().slice(0, 1).toUpperCase() || "·"}
      </span>
    );
  }
  return (
    <span className={frame}>
      {/* Logos are public files on htgf.de. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="h-full w-full object-contain p-1.5" />
    </span>
  );
}
