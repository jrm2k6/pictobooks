import { getLocaleFromPath } from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import contentEn from "../../../legal/acceptable-use.md?raw";
import contentFr from "../../../legal/fr/acceptable-use.md?raw";
import LegalPage from "../LegalPage";

export default function AcceptableUse() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t } = useTranslation("legal");

  return (
    <LegalPage
      content={locale === "fr" ? contentFr : contentEn}
      title={t("acceptableUse.title")}
      description={t("acceptableUse.description")}
      path="/legal/acceptable-use"
    />
  );
}
