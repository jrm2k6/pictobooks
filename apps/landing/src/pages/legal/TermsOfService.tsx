import { getLocaleFromPath } from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import contentEn from "../../../legal/terms-of-services.md?raw";
import contentFr from "../../../legal/fr/terms-of-services.md?raw";
import LegalPage from "../LegalPage";

export default function TermsOfService() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t } = useTranslation("legal");

  return (
    <LegalPage
      content={locale === "fr" ? contentFr : contentEn}
      title={t("terms.title")}
      description={t("terms.description")}
      path="/legal/terms-of-service"
    />
  );
}
