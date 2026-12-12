import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

export default async function CompanyNotFound() {
  const t = await getTranslations("CompanyPage");
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <p>{t("notFound")}</p>
      <Link href={`/${locale}/map`} className="mt-4 inline-flex font-heading text-berry">
        ← {t("back")}
      </Link>
    </div>
  );
}
