"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "@/components/theme-provider";

function LightIcon({ className }: { className?: string }) {
  return (
    <svg
      className={`fill-current dark:fill-none ${className ?? ""}`}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="4" />
      <path
        d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77"
        fill="none"
      />
    </svg>
  );
}

export function ThemeToggle() {
  const t = useTranslations("Nav");
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isLight}
      className="inline-flex h-[2.3rem] w-[2.3rem] items-center justify-center rounded-full text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)] transition hover:bg-[url('/brand/htgf-gradient.webp')] hover:bg-cover hover:shadow-none dark:text-fond dark:shadow-[inset_0_0_0_1.5px_var(--color-fond)]"
      aria-label={isLight ? t("themeDark") : t("themeLight")}
      title={isLight ? t("themeDark") : t("themeLight")}
    >
      <LightIcon className="h-4 w-4" />
    </button>
  );
}
