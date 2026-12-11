import content from "../../../legal/privacy-policy.md?raw";
import LegalPage from "../LegalPage";

export default function PrivacyPolicy() {
  return (
    <LegalPage
      content={content}
      title="Privacy Policy"
      description="Read the Pictobook privacy policy for details on how uploaded family photos are stored privately in Cloudflare R2, processed by Google Gemini solely for your coloring book, and deleted on request."
      path="/legal/privacy-policy"
    />
  );
}
