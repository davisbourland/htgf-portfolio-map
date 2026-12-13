// Archived company page. The map now links to the HTGF profile.
// This file is kept so the page can be restored without rewriting it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CompanyLogo } from "@/components/company-logo";
import {
  companyBySlug,
  sameCity,
  textFor,
  type CompanyStatus,
} from "@/lib/portfolio";

type CompanyPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

export async function generateMetadata({ params }: CompanyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const company = companyBySlug(slug);
  return { title: company ? `${company.name} · HTGF Portfolio` : "HTGF Portfolio" };
}

export default async function CompanyPage({ params }: CompanyPageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("CompanyPage");
  const tStatus = await getTranslations("Status");
  const tStage = await getTranslations("Stage");
  const tStates = await getTranslations("States");
  const company = companyBySlug(slug);
  if (!company) notFound();

  const description = textFor(locale, company.longDescription);
  const stageLabel = company.stage
    ? tStage.has(company.stage)
      ? tStage(company.stage)
      : company.stage
    : null;
  const statusLabel = tStatus(company.status as CompanyStatus);

  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-8 lg:px-6">
      <Link
        href={`/${locale}/map`}
        className="font-heading text-sm text-ink underline decoration-brand-200 underline-offset-4 dark:text-fond"
      >
        ← {t("back")}
      </Link>
      <div className="mt-6 flex items-start gap-4">
        <CompanyLogo
          url={company.logoUrl}
          name={company.name}
          missing={company.logoMissing}
          className="size-20 rounded-2xl"
        />
        <div className="min-w-0">
          <h2 className="font-heading text-3xl text-ink dark:text-fond">{company.name}</h2>
          <p className="mt-2 text-sm text-ink/70 dark:text-fond/70">
            {[statusLabel, stageLabel, company.foundedYear ? `${t("founded")} ${company.foundedYear}` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>

      {company.sectors.length > 0 ? (
        <p className="mt-6 text-sm text-ink/80 dark:text-fond/80">
          <span className="font-heading">{t("sectors")}: </span>
          {company.sectors.join(", ")}
          {company.sectorGuessed ? ` (${t("sectorGuess")})` : ""}
        </p>
      ) : null}

      {description ? (
        <section className="mt-8">
          <h3 className="font-heading text-xl text-ink dark:text-fond">{t("about")}</h3>
          <p className="mt-3 whitespace-pre-wrap text-ink/90 dark:text-fond/90">{description}</p>
        </section>
      ) : null}

      {company.website ? (
        <p className="mt-6">
          <a
            href={company.website}
            target="_blank"
            rel="noopener noreferrer"
            className="font-heading text-berry underline decoration-berry/40 underline-offset-4"
          >
            {t("website")}
          </a>
        </p>
      ) : null}

      {company.management.length > 0 ? (
        <section className="mt-8">
          <h3 className="font-heading text-xl text-ink dark:text-fond">{t("management")}</h3>
          <ul className="mt-3 space-y-1">
            {company.management.map((person) => (
              <li key={person.name}>{person.name}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {company.offices.length > 0 ? (
        <section className="mt-8">
          <h3 className="font-heading text-xl text-ink dark:text-fond">{t("offices")}</h3>
          <ul className="mt-3 space-y-3">
            {company.offices.map((office, index) => {
              const state =
                office.bundesland && tStates.has(office.bundesland)
                  ? tStates(office.bundesland)
                  : null;
              const line = [office.street, [office.postalCode, office.city].filter(Boolean).join(" "), state, office.country]
                .filter(Boolean)
                .join(", ");
              const hauptsitzCategory =
                office.role === "hq" && company.hqCity && office.city && !sameCity(company.hqCity, office.city)
                  ? company.hqCity
                  : null;
              return (
                <li key={`${office.city ?? "office"}-${index}`}>
                  <p className="font-heading text-sm text-ink/70 dark:text-fond/70">
                    {office.role === "hq" ? t("headquarters") : t("offices")}
                    {hauptsitzCategory ? ` · ${hauptsitzCategory}` : ""}
                  </p>
                  <p>{line || office.city}</p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
