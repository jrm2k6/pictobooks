import { getLocaleFromPath } from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import contentEn from "../../../legal/dmca.md?raw";
import contentFr from "../../../legal/fr/dmca.md?raw";
import LegalPage from "../LegalPage";

export default function Dmca() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t } = useTranslation("legal");

  return (
    <LegalPage
      content={locale === "fr" ? contentFr : contentEn}
      title={t("dmca.title")}
      description={t("dmca.description")}
      path="/legal/dmca"
    />
  );
}
