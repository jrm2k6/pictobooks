import type { CheckoutCurrency, CheckoutLocale } from "./pricing.js";

export type EmailMessageInput = {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

export type EmailSendOutcome = {
  messageId: string;
};

export interface EmailClient {
  sendEmail(message: EmailMessageInput): Promise<EmailSendOutcome>;
}

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

export type BuyerGiftConfirmationEmailInput = {
  locale: CheckoutLocale;
  buyerName?: string | null;
  recipientName?: string | null;
  recipientEmail?: string | null;
  pageCount: number;
  totalCents: number;
  currency: CheckoutCurrency;
  voucherCode: string;
  redeemUrl: string;
  manageUrl: string;
};

export type RecipientGiftEmailInput = {
  locale: CheckoutLocale;
  buyerName?: string | null;
  recipientName?: string | null;
  giftMessage?: string | null;
  pageCount: number;
  voucherCode: string;
  redeemUrl: string;
};

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, char => HTML_ESCAPE_MAP[char] ?? char);

/**
 * Strips CR, LF, NUL, and other ASCII control characters to prevent email
 * header injection in subjects, display names, and address fields.
 */
export const sanitizeEmailHeader = (value: string): string => {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? " " : value[i];
  }
  return out.replace(/\s+/g, " ").trim();
};

export const sanitizeEmailUrl = (value: string): string => {
  const cleaned = sanitizeEmailHeader(value);
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error("invalid_email_url");
  }
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error("invalid_email_url");
  }
  return parsed.toString();
};

export const sanitizeEmailError = (error: unknown, maxLength = 240): string => {
  const raw =
    error instanceof Error
      ? error.message || error.name
      : typeof error === "string"
        ? error
        : "email_send_failed";
  const cleaned = sanitizeEmailHeader(raw);
  if (!cleaned) return "email_send_failed";
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
};

const formatGiftPrice = (
  totalCents: number,
  currency: CheckoutCurrency,
  locale: CheckoutLocale
): string => {
  const amount = (totalCents / 100).toFixed(2);
  const symbol = currency === "eur" ? "€" : "$";
  if (locale === "fr") {
    return `${amount.replace(".", ",")} ${symbol}`;
  }
  return `${symbol}${amount}`;
};

const renderHtmlShell = (params: {
  lang: CheckoutLocale;
  preheader: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  footerHtml: string;
}): string => `<!DOCTYPE html>
<html lang="${params.lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#faf8f5;color:#1f2937;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf8f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:16px;border:1px solid #ece7df;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px 32px;background-color:#1e2638;color:#faf8f5;">
              <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#f4c56a;font-weight:700;margin-bottom:8px;">${escapeHtml(params.eyebrow)}</div>
              <h1 style="margin:0;font-size:24px;line-height:1.3;font-weight:700;color:#ffffff;">${escapeHtml(params.heading)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;font-size:15px;line-height:1.6;color:#2b3445;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 28px 32px;border-top:1px solid #f0ece4;font-size:12px;line-height:1.5;color:#6b7280;">
              ${params.footerHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

export const renderBuyerGiftConfirmationEmail = (
  input: BuyerGiftConfirmationEmailInput
): RenderedEmail => {
  const price = formatGiftPrice(input.totalCents, input.currency, input.locale);
  const safeBuyerName = input.buyerName
    ? sanitizeEmailHeader(input.buyerName)
    : "";
  const safeRecipientName = input.recipientName
    ? sanitizeEmailHeader(input.recipientName)
    : "";
  const safeRecipientEmail = input.recipientEmail
    ? sanitizeEmailHeader(input.recipientEmail)
    : "";
  const safeCode = sanitizeEmailHeader(input.voucherCode);
  const safeRedeemUrl = sanitizeEmailUrl(input.redeemUrl);
  const safeManageUrl = sanitizeEmailUrl(input.manageUrl);

  if (input.locale === "fr") {
    const subject = sanitizeEmailHeader(
      `Votre cadeau Pictobook est prêt (${input.pageCount} pages à colorier)`
    );
    const greeting = safeBuyerName ? `Bonjour ${safeBuyerName},` : "Bonjour,";
    const recipientLineText = safeRecipientEmail
      ? safeRecipientName
        ? `Nous avons également envoyé le cadeau par e-mail à ${safeRecipientName} (${safeRecipientEmail}).`
        : `Nous avons également envoyé le cadeau par e-mail à ${safeRecipientEmail}.`
      : "Vous pouvez partager le lien ou le code ci-dessous directement, ou imprimer la carte cadeau depuis votre espace.";
    const recipientLineHtml = safeRecipientEmail
      ? safeRecipientName
        ? `Nous avons également envoyé le cadeau par e-mail à <strong>${escapeHtml(safeRecipientName)}</strong> (${escapeHtml(safeRecipientEmail)}).`
        : `Nous avons également envoyé le cadeau par e-mail à <strong>${escapeHtml(safeRecipientEmail)}</strong>.`
      : "Vous pouvez partager le lien ou le code ci-dessous directement, ou imprimer la carte cadeau depuis votre espace.";

    const bodyHtml = `
      <p style="margin:0 0 16px 0;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 16px 0;">Merci pour votre commande ! Votre bon cadeau Pictobook pour un livre à colorier personnalisé jusqu'à <strong>${input.pageCount} pages</strong> (${escapeHtml(price)}) est maintenant actif.</p>
      <p style="margin:0 0 20px 0;">${recipientLineHtml}</p>
      <div style="background-color:#faf8f5;border:1px solid #e6dfd5;border-radius:12px;padding:18px 20px;margin:0 0 22px 0;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;margin-bottom:6px;">Code cadeau</div>
        <div style="font-size:20px;font-weight:700;letter-spacing:0.08em;color:#1e2638;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;margin-bottom:12px;">${escapeHtml(safeCode)}</div>
        <div style="font-size:13px;color:#4b5563;word-break:break-all;">Lien de partage : <a href="${escapeHtml(safeRedeemUrl)}" style="color:#d95d39;text-decoration:underline;">${escapeHtml(safeRedeemUrl)}</a></div>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="${escapeHtml(safeManageUrl)}" style="display:inline-block;background-color:#e06341;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:10px;">Voir le cadeau et imprimer la carte</a>
      </div>
    `;
    const footerHtml =
      "Les bons cadeaux Pictobook sont remboursables uniquement tant qu'ils n'ont pas été utilisés et n'ont aucune valeur monétaire.";
    const html = renderHtmlShell({
      lang: "fr",
      preheader: `Votre bon cadeau Pictobook (${input.pageCount} pages) est actif.`,
      eyebrow: "Pictobook • Confirmation cadeau",
      heading: "Votre cadeau Pictobook est prêt",
      bodyHtml,
      footerHtml,
    });
    const text = [
      greeting,
      "",
      `Merci pour votre commande ! Votre bon cadeau Pictobook pour un livre à colorier personnalisé jusqu'à ${input.pageCount} pages (${price}) est maintenant actif.`,
      "",
      recipientLineText,
      "",
      `Code cadeau : ${safeCode}`,
      `Lien de partage : ${safeRedeemUrl}`,
      `Voir le cadeau et imprimer la carte : ${safeManageUrl}`,
      "",
      "Les bons cadeaux Pictobook sont remboursables uniquement tant qu'ils n'ont pas été utilisés et n'ont aucune valeur monétaire.",
    ].join("\n");

    return { subject, html, text };
  }

  const subject = sanitizeEmailHeader(
    `Your Pictobook gift is ready (${input.pageCount} coloring pages)`
  );
  const greeting = safeBuyerName ? `Hi ${safeBuyerName},` : "Hi there,";
  const recipientLineText = safeRecipientEmail
    ? safeRecipientName
      ? `We are also emailing the gift directly to ${safeRecipientName} (${safeRecipientEmail}).`
      : `We are also emailing the gift directly to ${safeRecipientEmail}.`
    : "You can share the redemption link or code below directly, or open your gift page to print a gift card.";
  const recipientLineHtml = safeRecipientEmail
    ? safeRecipientName
      ? `We are also emailing the gift directly to <strong>${escapeHtml(safeRecipientName)}</strong> (${escapeHtml(safeRecipientEmail)}).`
      : `We are also emailing the gift directly to <strong>${escapeHtml(safeRecipientEmail)}</strong>.`
    : "You can share the redemption link or code below directly, or open your gift page to print a gift card.";

  const bodyHtml = `
    <p style="margin:0 0 16px 0;">${escapeHtml(greeting)}</p>
    <p style="margin:0 0 16px 0;">Thank you for your order! Your Pictobook gift voucher for a personalized coloring book of up to <strong>${input.pageCount} pages</strong> (${escapeHtml(price)}) is now active.</p>
    <p style="margin:0 0 20px 0;">${recipientLineHtml}</p>
    <div style="background-color:#faf8f5;border:1px solid #e6dfd5;border-radius:12px;padding:18px 20px;margin:0 0 22px 0;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;margin-bottom:6px;">Gift code</div>
      <div style="font-size:20px;font-weight:700;letter-spacing:0.08em;color:#1e2638;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;margin-bottom:12px;">${escapeHtml(safeCode)}</div>
      <div style="font-size:13px;color:#4b5563;word-break:break-all;">Shareable link: <a href="${escapeHtml(safeRedeemUrl)}" style="color:#d95d39;text-decoration:underline;">${escapeHtml(safeRedeemUrl)}</a></div>
    </div>
    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(safeManageUrl)}" style="display:inline-block;background-color:#e06341;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:10px;">View gift &amp; print card</a>
    </div>
  `;
  const footerHtml =
    "Pictobook gift vouchers are refundable only while unredeemed and have no cash value.";
  const html = renderHtmlShell({
    lang: "en",
    preheader: `Your Pictobook gift voucher (${input.pageCount} pages) is active.`,
    eyebrow: "Pictobook • Gift Confirmation",
    heading: "Your Pictobook gift is ready",
    bodyHtml,
    footerHtml,
  });
  const text = [
    greeting,
    "",
    `Thank you for your order! Your Pictobook gift voucher for a personalized coloring book of up to ${input.pageCount} pages (${price}) is now active.`,
    "",
    recipientLineText,
    "",
    `Gift code: ${safeCode}`,
    `Shareable link: ${safeRedeemUrl}`,
    `View gift & print card: ${safeManageUrl}`,
    "",
    "Pictobook gift vouchers are refundable only while unredeemed and have no cash value.",
  ].join("\n");

  return { subject, html, text };
};

export const renderRecipientGiftEmail = (
  input: RecipientGiftEmailInput
): RenderedEmail => {
  const safeBuyerName = input.buyerName
    ? sanitizeEmailHeader(input.buyerName)
    : "";
  const safeRecipientName = input.recipientName
    ? sanitizeEmailHeader(input.recipientName)
    : "";
  const rawMessage = input.giftMessage?.trim() ?? "";
  const safeCode = sanitizeEmailHeader(input.voucherCode);
  const safeRedeemUrl = sanitizeEmailUrl(input.redeemUrl);

  const escapedMessageHtml = rawMessage
    ? `<blockquote style="margin:0 0 22px 0;padding:16px 20px;background-color:#fff8ed;border-left:4px solid #f0b44c;border-radius:8px;color:#2b3445;font-style:italic;">${escapeHtml(rawMessage).replace(/\r\n|\r|\n/g, "<br />")}</blockquote>`
    : "";

  if (input.locale === "fr") {
    const subject = sanitizeEmailHeader(
      safeBuyerName
        ? `${safeBuyerName} vous a offert un livre à colorier Pictobook !`
        : "Vous avez reçu un livre à colorier Pictobook en cadeau !"
    );
    const greeting = safeRecipientName
      ? `Bonjour ${safeRecipientName},`
      : "Bonjour,";
    const introHtml = safeBuyerName
      ? `<strong>${escapeHtml(safeBuyerName)}</strong> vous a offert un livre à colorier personnalisé Pictobook pouvant contenir jusqu'à <strong>${input.pageCount} pages</strong> à partir de vos propres photos.`
      : `Quelqu'un vous a offert un livre à colorier personnalisé Pictobook pouvant contenir jusqu'à <strong>${input.pageCount} pages</strong> à partir de vos propres photos.`;
    const introText = safeBuyerName
      ? `${safeBuyerName} vous a offert un livre à colorier personnalisé Pictobook pouvant contenir jusqu'à ${input.pageCount} pages à partir de vos propres photos.`
      : `Quelqu'un vous a offert un livre à colorier personnalisé Pictobook pouvant contenir jusqu'à ${input.pageCount} pages à partir de vos propres photos.`;

    const bodyHtml = `
      <p style="margin:0 0 16px 0;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 18px 0;">${introHtml}</p>
      ${escapedMessageHtml}
      <div style="text-align:center;margin:24px 0;">
        <a href="${escapeHtml(safeRedeemUrl)}" style="display:inline-block;background-color:#e06341;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:10px;">Réclamer votre livre à colorier</a>
      </div>
      <div style="background-color:#faf8f5;border:1px solid #e6dfd5;border-radius:12px;padding:16px 20px;margin:20px 0 0 0;text-align:center;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;margin-bottom:6px;">Ou saisissez votre code cadeau</div>
        <div style="font-size:20px;font-weight:700;letter-spacing:0.08em;color:#1e2638;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">${escapeHtml(safeCode)}</div>
      </div>
    `;
    const footerHtml =
      "Votre cadeau couvre l'intégralité du livre jusqu'au nombre de pages offert, sans aucun frais supplémentaire.";
    const html = renderHtmlShell({
      lang: "fr",
      preheader: `Un livre à colorier Pictobook jusqu'à ${input.pageCount} pages vous attend !`,
      eyebrow: "Pictobook • Cadeau",
      heading: "Vous avez reçu un cadeau Pictobook !",
      bodyHtml,
      footerHtml,
    });
    const textLines = [greeting, "", introText];
    if (rawMessage) {
      textLines.push("", `« ${rawMessage} »`);
    }
    textLines.push(
      "",
      `Réclamer votre livre à colorier : ${safeRedeemUrl}`,
      `Code cadeau : ${safeCode}`,
      "",
      "Votre cadeau couvre l'intégralité du livre jusqu'au nombre de pages offert, sans aucun frais supplémentaire."
    );
    return { subject, html, text: textLines.join("\n") };
  }

  const subject = sanitizeEmailHeader(
    safeBuyerName
      ? `${safeBuyerName} sent you a Pictobook coloring book gift!`
      : "You received a Pictobook coloring book gift!"
  );
  const greeting = safeRecipientName ? `Hi ${safeRecipientName},` : "Hi there,";
  const introHtml = safeBuyerName
    ? `<strong>${escapeHtml(safeBuyerName)}</strong> sent you a personalized Pictobook coloring book gift for up to <strong>${input.pageCount} coloring pages</strong> made from your own photos.`
    : `Someone special sent you a personalized Pictobook coloring book gift for up to <strong>${input.pageCount} coloring pages</strong> made from your own photos.`;
  const introText = safeBuyerName
    ? `${safeBuyerName} sent you a personalized Pictobook coloring book gift for up to ${input.pageCount} coloring pages made from your own photos.`
    : `Someone special sent you a personalized Pictobook coloring book gift for up to ${input.pageCount} coloring pages made from your own photos.`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;">${escapeHtml(greeting)}</p>
    <p style="margin:0 0 18px 0;">${introHtml}</p>
    ${escapedMessageHtml}
    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(safeRedeemUrl)}" style="display:inline-block;background-color:#e06341;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:10px;">Claim Your Coloring Book</a>
    </div>
    <div style="background-color:#faf8f5;border:1px solid #e6dfd5;border-radius:12px;padding:16px 20px;margin:20px 0 0 0;text-align:center;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;margin-bottom:6px;">Or enter your gift code</div>
      <div style="font-size:20px;font-weight:700;letter-spacing:0.08em;color:#1e2638;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">${escapeHtml(safeCode)}</div>
    </div>
  `;
  const footerHtml =
    "Your gift covers your finished coloring book up to the gifted page count, at no cost to you.";
  const html = renderHtmlShell({
    lang: "en",
    preheader: `A Pictobook coloring book gift (up to ${input.pageCount} pages) is waiting for you!`,
    eyebrow: "Pictobook • Gift",
    heading: "You received a Pictobook gift!",
    bodyHtml,
    footerHtml,
  });
  const textLines = [greeting, "", introText];
  if (rawMessage) {
    textLines.push("", `"${rawMessage}"`);
  }
  textLines.push(
    "",
    `Claim Your Coloring Book: ${safeRedeemUrl}`,
    `Gift code: ${safeCode}`,
    "",
    "Your gift covers your finished coloring book up to the gifted page count, at no cost to you."
  );
  return { subject, html, text: textLines.join("\n") };
};

export class CloudflareEmailClient implements EmailClient {
  constructor(
    private readonly binding: SendEmail,
    private readonly fromEmail = "gifts@pictobook.app",
    private readonly fromName = "Pictobook"
  ) {}

  async sendEmail(message: EmailMessageInput): Promise<EmailSendOutcome> {
    const cleanToEmail = sanitizeEmailHeader(message.to);
    const cleanToName = message.toName
      ? sanitizeEmailHeader(message.toName)
      : "";
    const to = cleanToName
      ? { email: cleanToEmail, name: cleanToName }
      : cleanToEmail;

    const cleanReplyTo = message.replyTo
      ? sanitizeEmailHeader(message.replyTo)
      : "";

    const builder: EmailMessageBuilder = {
      from: {
        email: sanitizeEmailHeader(this.fromEmail),
        name: sanitizeEmailHeader(this.fromName),
      },
      to,
      subject: sanitizeEmailHeader(message.subject),
      html: message.html,
      text: message.text,
      ...(cleanReplyTo ? { replyTo: cleanReplyTo } : {}),
    };

    const result = await this.binding.send(builder);
    return { messageId: result.messageId };
  }
}

export type SentEmailRecord = EmailMessageInput & {
  messageId: string;
};

export class InMemoryEmailClient implements EmailClient {
  readonly sent: SentEmailRecord[] = [];
  private seq = 0;

  async sendEmail(message: EmailMessageInput): Promise<EmailSendOutcome> {
    this.seq += 1;
    const messageId = `in-memory-${this.seq}`;
    this.sent.push({
      ...message,
      messageId,
    });
    return { messageId };
  }

  clear(): void {
    this.sent.length = 0;
  }
}
