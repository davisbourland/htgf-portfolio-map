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
      <header className="flex h-[4.5rem] shrink-0 items-center justify-between gap-4 border-b border-brand-200 bg-fond px-4 lg:px-6 dark:border-white/10 dark:bg-ink">
        <div className="min-w-0">
          <h1 className="truncate font-heading text-xl leading-none text-ink dark:text-fond">
            {title}
          </h1>
          <p className="mt-1 truncate text-sm leading-tight text-ink/75 dark:text-fond/75">
            {description}
          </p>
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
