import content from "../../../legal/refunds.md?raw";
import LegalPage from "../LegalPage";

export default function Refunds() {
  return (
    <LegalPage
      content={content}
      title="Refund Policy"
      description="Read the Pictobook refund policy for printable PDF coloring books, including our parent-friendly 14-day support and refund guarantee."
      path="/legal/refunds"
    />
  );
}
