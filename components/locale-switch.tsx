"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

const circle =
  "flex h-[2.3rem] w-[2.3rem] items-center justify-center rounded-full font-nav text-[0.7rem] uppercase leading-none tracking-normal text-ink dark:text-fond";

export function LocaleSwitch({ locale }: { locale: string }) {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const search = useSearchParams();
  const query = search.toString();

  function href(next: string) {
    const stripped = pathname.replace(/^\/(de|en)(?=\/|$)/, `/${next}`);
    // Prefer the live address bar so client-side map filters stay on language switch.
    const live =
      typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : query;
    return live ? `${stripped}?${live}` : stripped;
  }

  return (
    <div className="flex items-center gap-[0.1rem]" aria-label={t("language")}>
      {(["de", "en"] as const).map((code) => {
        const active = locale === code;
        const label = code === "de" ? "Deutsch" : "English";
        return (
          <Link
            key={code}
            href={href(code)}
            hrefLang={code}
            lang={code}
            aria-current={active ? "true" : undefined}
            aria-label={label}
            title={label}
            className={
              active
                ? `${circle} pointer-events-none`
                : `${circle} shadow-[inset_0_0_0_1.5px_var(--color-ink)] hover:bg-[url('/brand/htgf-gradient.webp')] hover:bg-cover hover:shadow-none dark:shadow-[inset_0_0_0_1.5px_var(--color-fond)]`
            }
          >
            <span className="translate-y-px">{code}</span>
          </Link>
        );
      })}
    </div>
  );
}
