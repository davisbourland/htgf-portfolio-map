"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { LocaleSwitch } from "@/components/locale-switch";
import { ThemeToggle } from "@/components/theme-toggle";

export function MapChrome({
  locale,
  title,
  description,
  footer,
  children,
}: {
  locale: string;
  title: string;
  description: string;
  footer: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isMap = /\/map\/?$/.test(pathname);

  return (
    <>
      <header className="relative flex h-16 shrink-0 items-center justify-between gap-4 overflow-hidden border-b border-brand-200 bg-white px-4 lg:px-6 dark:border-white/10 dark:bg-ink">
        <div className="htgf-wash pointer-events-none absolute inset-y-0 right-0 w-[22rem] opacity-70" aria-hidden />
        <div className="relative flex min-w-0 items-center gap-4">
          <a href="https://www.htgf.de/" className="shrink-0">
            <img src="/brand/htgf-logo.svg" alt="HTGF" className="h-8 w-auto dark:invert" />
          </a>
          <h1 className="truncate font-display text-[1.65rem] leading-none text-ink dark:text-fond">
            {title}
          </h1>
          <p className="sr-only">{description}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Suspense
            fallback={
              <div className="h-9 w-[5.5rem] rounded-full border border-brand-200 bg-white dark:bg-ink" />
            }
          >
            <LocaleSwitch locale={locale} />
          </Suspense>
          <ThemeToggle />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <footer
        className={
          isMap
            ? "hidden h-[3.25rem] shrink-0 items-center border-t border-brand-200 bg-fond px-6 text-sm text-ink/70 lg:flex dark:border-white/10 dark:bg-ink dark:text-fond/70"
            : "flex shrink-0 items-center border-t border-brand-200 bg-fond px-6 py-4 text-sm text-ink/70 dark:border-white/10 dark:bg-ink dark:text-fond/70"
        }
      >
        {footer}
      </footer>
    </>
  );
}
