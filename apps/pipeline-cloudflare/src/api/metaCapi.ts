export const META_CAPI_API_VERSION = "v21.0";
export const META_CAPI_BASE_URL = "https://graph.facebook.com";
export const META_CAPI_TIMEOUT_MS = 5000;

export type MetaCapiPurchaseInput = {
  eventId: string;
  eventTimeSeconds: number;
  eventSourceUrl: string;
  valueCents: number;
  currency: string;
  customerEmail?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  clientUserAgent?: string | null;
  numItems?: number;
};

export interface MetaCapiClient {
  sendPurchase(input: MetaCapiPurchaseInput): Promise<void>;
}

const MAX_META_IDENTIFIER_LENGTH = 256;

export function sanitizeMetaIdentifier(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_META_IDENTIFIER_LENGTH) return undefined;
  if (/[\r\n]/.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeMetaUserAgent(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(/[\r\n]+/g, " ").trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, MAX_META_IDENTIFIER_LENGTH);
}

export async function sha256NormalizedHex(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

export class HttpMetaCapiClient implements MetaCapiClient {
  constructor(
    private readonly pixelId: string,
    private readonly accessToken: string,
    private readonly fetchImpl: typeof fetch = (input, init) =>
      fetch(input, init),
    private readonly apiBase = META_CAPI_BASE_URL,
    private readonly timeoutMs = META_CAPI_TIMEOUT_MS
  ) {}

  async sendPurchase(input: MetaCapiPurchaseInput): Promise<void> {
    const userData: Record<string, unknown> = {};
    if (
      typeof input.customerEmail === "string" &&
      input.customerEmail.trim().length > 0
    ) {
      userData.em = [await sha256NormalizedHex(input.customerEmail)];
    }
    const fbp = sanitizeMetaIdentifier(input.fbp);
    const fbc = sanitizeMetaIdentifier(input.fbc);
    const clientUserAgent = sanitizeMetaUserAgent(input.clientUserAgent);
    if (fbp) userData.fbp = fbp;
    if (fbc) userData.fbc = fbc;
    if (clientUserAgent) userData.client_user_agent = clientUserAgent;

    // Meta CAPI requires at least one user_data match key for website events.
    if (Object.keys(userData).length === 0) {
      return;
    }

    const payload = {
      data: [
        {
          event_name: "Purchase",
          event_time: Math.floor(input.eventTimeSeconds),
          event_id: input.eventId,
          action_source: "website",
          event_source_url: input.eventSourceUrl,
          user_data: userData,
          custom_data: {
            value: Math.round(input.valueCents) / 100,
            currency: input.currency.trim().toUpperCase(),
            num_items: input.numItems ?? 1,
          },
        },
      ],
      access_token: this.accessToken,
    };

    const url = `${this.apiBase}/${META_CAPI_API_VERSION}/${encodeURIComponent(this.pixelId)}/events`;
    const response = await this.fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Meta CAPI Purchase failed (${response.status}): ${errorText.slice(0, 300)}`
      );
    }
  }
}
