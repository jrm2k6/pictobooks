import content from "../../../legal/terms-of-services.md?raw";
import LegalPage from "../LegalPage";

export default function TermsOfService() {
  return (
    <LegalPage
      content={content}
      title="Terms of Service"
      description="Review the Pictobook terms of service covering printable US Letter PDF coloring books, free 5-page previews, one-time pricing, and support."
      path="/legal/terms-of-service"
    />
  );
}
