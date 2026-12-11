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
      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-brand-200 bg-white text-ink shadow-sm transition hover:border-ink dark:border-brand-200 dark:bg-ink dark:text-fond"
      aria-label={isLight ? t("themeDark") : t("themeLight")}
      title={isLight ? t("themeDark") : t("themeLight")}
    >
      <LightIcon className="h-4 w-4" />
    </button>
  );
}
