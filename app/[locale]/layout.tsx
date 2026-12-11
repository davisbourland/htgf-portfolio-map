import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { InlineScript } from "@/components/inline-script";
import { MapChrome } from "@/components/map-chrome";
import { ThemeProvider } from "@/components/theme-provider";
import { routing } from "@/i18n/routing";
import { themeInitScript } from "@/lib/theme";
import "@fontsource/source-serif-4/400.css";
import "@fontsource/source-serif-4/400-italic.css";
import "@fontsource/source-serif-4/600.css";
import "@fontsource/source-serif-4/700.css";
import "@fontsource/league-spartan/700.css";
import "../globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "MapPage" });
  return {
    title: t("title"),
    description: t("description"),
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as "de" | "en")) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  const t = await getTranslations("MapPage");
  const footer = await getTranslations("Footer");

  return (
    <html lang={locale} className="h-full" suppressHydrationWarning>
      <head>
        <InlineScript html={themeInitScript} />
      </head>
      <body className="flex h-full min-h-dvh flex-col bg-fond text-ink antialiased dark:bg-ink dark:text-fond">
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider>
            <MapChrome
              locale={locale}
              title={t("title")}
              description={t("description")}
              footer={footer("note")}
            >
              {children}
            </MapChrome>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
