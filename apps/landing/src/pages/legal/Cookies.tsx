import content from "../../../legal/cookies.md?raw";
import LegalPage from "../LegalPage";

export default function Cookies() {
  return (
    <LegalPage
      content={content}
      title="Cookie Policy"
      description="See how Pictobook uses cookies and similar technologies across pictobook.app and studio.pictobook.app."
      path="/legal/cookies"
    />
  );
}
