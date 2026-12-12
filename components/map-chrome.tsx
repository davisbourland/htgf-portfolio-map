"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { LocaleSwitch } from "@/components/locale-switch";
import { ThemeToggle } from "@/components/theme-toggle";
import { clearMapViewState } from "@/lib/map-view-state";

const GITHUB_REPO = "https://github.com/davisbourland/htgf-portfolio-map";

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
  const mapHref = `/${locale}/map`;
  const isMap = /\/map\/?$/.test(pathname);

  function onLogoClick(event: React.MouseEvent<HTMLAnchorElement>) {
    clearMapViewState();
    if (pathname === mapHref || pathname === `${mapHref}/`) {
      event.preventDefault();
      window.location.assign(mapHref);
    }
  }

  const navLinks = (
    <>
      <Link
        href={mapHref}
        aria-current={isMap ? "page" : undefined}
        className={
          isMap
            ? "font-nav rounded-full bg-ink px-[1.1rem] py-[0.4rem] text-base text-white dark:bg-fond dark:text-ink"
            : "font-nav pt-[0.4rem] text-base text-ink hover:opacity-70 dark:text-fond"
        }
      >
        {title}
      </Link>
      <a
        href={GITHUB_REPO}
        target="_blank"
        rel="noopener noreferrer"
        className="font-nav pt-[0.4rem] text-base text-ink hover:opacity-70 dark:text-fond"
      >
        Github Repo
      </a>
    </>
  );

  return (
    <>
      <header className="relative shrink-0 border-b border-ink/20 bg-fond/60 px-4 backdrop-blur-[60px] sm:px-10 dark:border-white/15 dark:bg-ink/75">
        <div className="flex h-14 items-center justify-between gap-3 sm:h-[3.75rem]">
          <div className="flex min-w-0 items-center gap-4 sm:gap-10">
            <Link href={mapHref} onClick={onLogoClick} className="shrink-0" aria-label="HTGF">
              <img src="/brand/htgf-logo.svg" alt="HTGF" className="h-5 w-auto dark:invert" />
            </Link>
            <nav aria-label={title} className="hidden items-center gap-6 min-[540px]:flex sm:gap-10">
              {navLinks}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <Suspense fallback={<div className="h-[2.3rem] w-[4.7rem]" />}>
              <LocaleSwitch locale={locale} />
            </Suspense>
            <ThemeToggle />
          </div>
        </div>
        <nav aria-label={title} className="flex items-center gap-6 pb-3 min-[540px]:hidden">
          {navLinks}
        </nav>
        <p className="sr-only">{description}</p>
      </header>
      <div className="flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col">{children}</div>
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
