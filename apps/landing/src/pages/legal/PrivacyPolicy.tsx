import { getLocaleFromPath } from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import contentEn from "../../../legal/privacy-policy.md?raw";
import contentFr from "../../../legal/fr/privacy-policy.md?raw";
import LegalPage from "../LegalPage";

export default function PrivacyPolicy() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t } = useTranslation("legal");

  return (
    <LegalPage
      content={locale === "fr" ? contentFr : contentEn}
      title={t("privacy.title")}
      description={t("privacy.description")}
      path="/legal/privacy-policy"
    />
  );
}
