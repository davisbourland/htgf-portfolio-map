import type { Metadata } from "next";
import { Geist, League_Spartan, Lora } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { InlineScript } from "@/components/inline-script";
import { MapChrome } from "@/components/map-chrome";
import { ThemeProvider } from "@/components/theme-provider";
import { routing } from "@/i18n/routing";
import { themeInitScript } from "@/lib/theme";
import "../globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

const nav = League_Spartan({
  subsets: ["latin"],
  weight: "500",
  variable: "--font-nav",
});

const lora = Lora({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-lora",
});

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
    <html lang={locale} className={`${geist.variable} ${lora.variable} ${nav.variable} h-full`} suppressHydrationWarning>
      <head>
        <InlineScript html={themeInitScript} />
      </head>
      <body className="flex h-full min-h-dvh max-w-[100vw] flex-col overflow-x-hidden bg-fond text-ink antialiased dark:bg-ink dark:text-fond">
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
