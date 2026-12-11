"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

export function LocaleSwitch({ locale }: { locale: string }) {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const search = useSearchParams();
  const query = search.toString();

  function href(next: string) {
    const stripped = pathname.replace(/^\/(de|en)(?=\/|$)/, `/${next}`);
    return query ? `${stripped}?${query}` : stripped;
  }

  return (
    <div
      className="inline-flex items-center rounded-full border border-brand-200 bg-white p-0.5 text-sm dark:border-brand-200 dark:bg-ink"
      aria-label={t("language")}
    >
      {(["de", "en"] as const).map((code) => {
        const active = locale === code;
        return (
          <Link
            key={code}
            href={href(code)}
            hrefLang={code}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "rounded-full bg-ink px-3 py-1 font-heading text-sm text-white dark:bg-fond dark:text-ink"
                : "rounded-full px-3 py-1 font-heading text-sm text-ink hover:bg-brand-100 dark:text-fond dark:hover:bg-white/10"
            }
          >
            {code.toUpperCase()}
          </Link>
        );
      })}
    </div>
  );
}
