"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { LocaleSwitch } from "@/components/locale-switch";
import { ThemeToggle } from "@/components/theme-toggle";
import { clearMapViewState } from "@/lib/map-view-state";

const GITHUB_REPO = "https://github.com/davisbourland/htgf-portfolio-map";

function MapIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 18l-6 3V6l6-3" />
      <path d="M9 3v15" />
      <path d="M15 21V6" />
      <path d="M9 3l6 3 6-3v15l-6 3-6-3" />
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export function MapChrome({
  locale,
  title,
  description,
  children,
}: {
  locale: string;
  title: string;
  description: string;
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

  return (
    <>
      <header className="relative isolate shrink-0 overflow-hidden border-b border-ink/10 dark:border-white/10">
        <div className="pointer-events-none absolute inset-0 bg-fond/92 backdrop-blur-[60px] dark:bg-ink/92" aria-hidden />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#fa6446]/8 from-0% via-[#f6dcc8]/5 via-[18%] to-transparent to-[42%] dark:from-[#fa6446]/10 dark:via-transparent dark:to-[36%]"
          aria-hidden
        />
        <div className="relative flex h-14 items-center justify-between gap-2 px-3 sm:h-[3.75rem] sm:gap-4 sm:px-10">
          <div className="flex min-w-0 items-center gap-2 sm:gap-10">
            <Link href={mapHref} onClick={onLogoClick} className="shrink-0" aria-label="HTGF">
              <img src="/brand/htgf-logo.svg" alt="HTGF" className="h-5 w-auto dark:invert" />
            </Link>
            <nav aria-label={title} className="flex items-center gap-1 sm:gap-10">
              <Link
                href={mapHref}
                aria-current={isMap ? "page" : undefined}
                aria-label={title}
                title={title}
                className="inline-flex size-9 items-center justify-center text-berry sm:hidden"
              >
                <MapIcon className="size-5" />
              </Link>
              <Link
                href={mapHref}
                aria-current={isMap ? "page" : undefined}
                className={
                  isMap
                    ? "font-nav hidden rounded-full bg-ink px-[1.1rem] py-[0.4rem] text-base text-white sm:inline dark:bg-fond dark:text-ink"
                    : "font-nav hidden pt-[0.4rem] text-base text-ink hover:opacity-70 sm:inline dark:text-fond"
                }
              >
                {title}
              </Link>
              <a
                href={GITHUB_REPO}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Github Repo"
                title="Github Repo"
                className="inline-flex size-9 items-center justify-center text-ink sm:hidden dark:text-fond"
              >
                <GithubIcon className="size-5" />
              </a>
              <a
                href={GITHUB_REPO}
                target="_blank"
                rel="noopener noreferrer"
                className="font-nav hidden pt-[0.4rem] text-base text-ink hover:opacity-70 sm:inline dark:text-fond"
              >
                Github Repo
              </a>
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <Suspense fallback={<div className="h-[2.3rem] w-[4.7rem]" />}>
              <LocaleSwitch locale={locale} />
            </Suspense>
            <ThemeToggle />
          </div>
        </div>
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
        Fully AI-developed with Cursor, Venice.ai, Github, Vercel, Neon, Next.js. Check out the{"\u00a0"}
        <a href={GITHUB_REPO} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink dark:hover:text-fond">
          Github
        </a>
      </footer>
    </>
  );
}
