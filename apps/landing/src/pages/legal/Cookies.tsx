import { getLocaleFromPath } from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import contentEn from "../../../legal/cookies.md?raw";
import contentFr from "../../../legal/fr/cookies.md?raw";
import LegalPage from "../LegalPage";

export default function Cookies() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t } = useTranslation("legal");

  return (
    <LegalPage
      content={locale === "fr" ? contentFr : contentEn}
      title={t("cookies.title")}
      description={t("cookies.description")}
      path="/legal/cookies"
    />
  );
}
