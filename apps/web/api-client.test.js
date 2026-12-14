import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getToken } = vi.hoisted(() => ({ getToken: vi.fn() }));
vi.mock("@clerk/react", () => ({
  useAuth: () => ({ getToken }),
}));

const localUpload = "/v1/books/book/runs/run/upload-intents/intent/content";
const photo = new File(["test photo"], "photo.png", { type: "image/png" });

describe("uploadPhoto", () => {
  const fetchUpload = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", undefined);
    vi.stubGlobal("fetch", fetchUpload);
    fetchUpload.mockReset();
    getToken.mockReset().mockResolvedValue("clerk-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends local uploads to the Worker with the current session", async () => {
    const { useApiClient } = await import("./api-client.js");
    const response = new Response(null, { status: 204 });
    fetchUpload.mockResolvedValue(response);
    const requiredHeaders = {
      "Content-Type": "image/png",
      "X-Upload-Intent": "intent",
    };

    await expect(
      useApiClient().uploadPhoto(localUpload, requiredHeaders, photo)
    ).resolves.toBe(response);
    expect(getToken).toHaveBeenCalledOnce();
    expect(fetchUpload).toHaveBeenCalledWith(
      `http://127.0.0.1:8787${localUpload}`,
      {
        method: "PUT",
        headers: { ...requiredHeaders, Authorization: "Bearer clerk-token" },
        body: photo,
      }
    );
  });

  it("authenticates an absolute refreshed upload URL on the configured API origin", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.invalid");
    const { useApiClient } = await import("./api-client.js");
    const response = new Response(null, { status: 204 });
    fetchUpload.mockResolvedValue(response);
    const refreshedUrl = `https://api.invalid${localUpload}`;

    await expect(
      useApiClient().uploadPhoto(refreshedUrl, {}, photo)
    ).resolves.toBe(response);
    expect(getToken).toHaveBeenCalledOnce();
    expect(fetchUpload).toHaveBeenCalledWith(refreshedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "image/png",
        Authorization: "Bearer clerk-token",
      },
      body: photo,
    });
  });

  it.each([
    "https://storage.invalid/photos/photo.png?signature=test",
    `https://api.invalid.storage.invalid${localUpload}?signature=test`,
    "https://api.invalid/photos/photo.png?signature=test",
  ])("keeps Clerk tokens out of uploads to %s", async presignedUrl => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.invalid");
    const { useApiClient } = await import("./api-client.js");
    const response = new Response(null, { status: 204 });
    fetchUpload.mockResolvedValue(response);

    await expect(
      useApiClient().uploadPhoto(
        presignedUrl,
        { "x-amz-meta-id": "photo" },
        photo
      )
    ).resolves.toBe(response);
    expect(getToken).not.toHaveBeenCalled();
    expect(fetchUpload).toHaveBeenCalledWith(presignedUrl, {
      method: "PUT",
      headers: { "Content-Type": "image/png", "x-amz-meta-id": "photo" },
      body: photo,
    });
  });

  it("reports an expired local upload session as an UnauthorizedError", async () => {
    const { useApiClient, UnauthorizedError } = await import("./api-client.js");
    fetchUpload.mockResolvedValue(new Response(null, { status: 401 }));

    await expect(
      useApiClient().uploadPhoto(localUpload, {}, photo)
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe("getPipelineConfig", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", undefined);
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    getToken.mockReset().mockResolvedValue("clerk-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("fetches GET /v1/pipeline-config with the Clerk Bearer token", async () => {
    const { useApiClient } = await import("./api-client.js");
    const payload = {
      minPhotosPerRun: 5,
      maxPhotosPerRun: 10,
      maxBooksPerUser: 1,
    };
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(useApiClient().getPipelineConfig()).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8787/v1/pipeline-config",
      expect.objectContaining({
        method: "GET",
        headers: { Authorization: "Bearer clerk-token" },
      })
    );
  });
});

describe("updateBook", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", undefined);
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    getToken.mockReset().mockResolvedValue("clerk-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends PATCH /v1/books/:bookId with cover and dedication fields", async () => {
    const { useApiClient } = await import("./api-client.js");
    const body = {
      title: "Summer with Lily",
      childName: "Lily",
      coverPageId: "page-2",
      dedicationNote: "Happy 5th birthday!",
      dedicationFrom: "Mom & Dad",
    };
    const responsePayload = { bookId: "book-1", status: "draft", ...body };
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(responsePayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(useApiClient().updateBook("book-1", body)).resolves.toEqual(
      responsePayload
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({
          Authorization: "Bearer clerk-token",
          "Content-Type": "application/json",
          "Idempotency-Key": expect.any(String),
        }),
        body: JSON.stringify(body),
      })
    );
  });
});

describe("admin book limits API client", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", undefined);
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    getToken.mockReset().mockResolvedValue("clerk-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("calls GET, POST, and DELETE /v1/admin/book-limits", async () => {
    const { useApiClient } = await import("./api-client.js");
    const client = useApiClient();

    const listPayload = { defaultMaxBooksPerUser: 1, limits: [] };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(listPayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(client.listAdminBookLimits()).resolves.toEqual(listPayload);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/admin/book-limits",
      expect.objectContaining({ method: "GET" })
    );

    const setPayload = {
      limit: { email: "tester@example.com", maxBooks: 5, note: "QA" },
    };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(setPayload), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      client.setAdminBookLimit({
        email: "tester@example.com",
        maxBooks: 5,
        note: "QA",
      })
    ).resolves.toEqual(setPayload);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/admin/book-limits",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "tester@example.com",
          maxBooks: 5,
          note: "QA",
        }),
      })
    );

    const deletePayload = { deleted: true, email: "tester@example.com" };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(deletePayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      client.removeAdminBookLimit("tester@example.com")
    ).resolves.toEqual(deletePayload);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/admin/book-limits/tester%40example.com",
      expect.objectContaining({ method: "DELETE" })
    );
  });
});

describe("checkout and orders API client", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", undefined);
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    getToken.mockReset().mockResolvedValue("clerk-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("posts POST /v1/books/:bookId/checkout with idempotency key", async () => {
    const { useApiClient } = await import("./api-client.js");
    const body = {
      runId: "run-1",
      mode: "full_book",
      successUrl:
        "https://app.pictobook.app/books/new/preview?checkout=success",
      cancelUrl:
        "https://app.pictobook.app/books/new/preview?checkout=cancelled",
    };
    const payload = {
      orderId: "ord-1",
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_123",
      mode: "full_book",
      paidPageCount: 12,
      totalCents: 1024,
      currency: "usd",
    };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      useApiClient().createCheckoutSession("book-1", body)
    ).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/checkout",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer clerk-token",
          "Content-Type": "application/json",
          "Idempotency-Key": expect.any(String),
        }),
        body: JSON.stringify(body),
      })
    );
  });

  it("includes currency and locale in POST /v1/books/:bookId/checkout when passed in data or options", async () => {
    const { useApiClient } = await import("./api-client.js");
    const client = useApiClient();
    const baseBody = {
      runId: "run-1",
      mode: "full_book",
      successUrl:
        "https://app.pictobook.app/books/new/preview?checkout=success",
      cancelUrl:
        "https://app.pictobook.app/books/new/preview?checkout=cancelled",
    };
    const payload = {
      orderId: "ord-fr-1",
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_fr",
      mode: "full_book",
      paidPageCount: 12,
      totalCents: 1024,
      currency: "eur",
    };

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      client.createCheckoutSession("book-1", {
        ...baseBody,
        currency: "eur",
        locale: "fr",
      })
    ).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/checkout",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ ...baseBody, currency: "eur", locale: "fr" }),
      })
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      client.createCheckoutSession("book-1", baseBody, {
        currency: "eur",
        locale: "fr",
      })
    ).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/checkout",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ ...baseBody, currency: "eur", locale: "fr" }),
      })
    );
  });

  it("fetches GET /v1/books/:bookId/orders", async () => {
    const { useApiClient } = await import("./api-client.js");
    const payload = {
      orders: [
        {
          orderId: "ord-1",
          mode: "preview_only",
          status: "paid",
          paidPageCount: 5,
          totalCents: 499,
          currency: "usd",
          remainderRunId: null,
          paidAt: "2026-12-11T19:00:00Z",
        },
      ],
    };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(useApiClient().listBookOrders("book-1")).resolves.toEqual(
      payload
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/orders",
      expect.objectContaining({
        method: "GET",
        headers: { Authorization: "Bearer clerk-token" },
      })
    );
  });
});

describe("downloadPrintablePdf", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", undefined);
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    getToken.mockReset().mockResolvedValue("clerk-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("downloads the printable PDF without a query string by default and with ?paperSize= when specified", async () => {
    const { useApiClient } = await import("./api-client.js");
    const client = useApiClient();

    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([37, 80, 68, 70]), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      })
    );
    const defaultBlob = await client.downloadPrintablePdf("book-1", "run-1");
    expect(defaultBlob).toBeInstanceOf(Blob);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/runs/run-1/printable-pdf",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
        headers: { Authorization: "Bearer clerk-token" },
      })
    );

    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([37, 80, 68, 70]), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      })
    );
    const a4Blob = await client.downloadPrintablePdf("book-1", "run-1", {
      paperSize: "a4",
    });
    expect(a4Blob).toBeInstanceOf(Blob);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/runs/run-1/printable-pdf?paperSize=a4",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
      })
    );

    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([37, 80, 68, 70]), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      })
    );
    await client.downloadPrintablePdf("book-1", "run-1", {
      paperSize: "letter",
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/runs/run-1/printable-pdf?paperSize=letter",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
      })
    );

    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([37, 80, 68, 70]), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      })
    );
    await client.downloadPrintablePdf("book-1", "run-1", { paperSize: null });
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/runs/run-1/printable-pdf",
      expect.objectContaining({ method: "GET", cache: "no-store" })
    );

    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([37, 80, 68, 70]), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      })
    );
    await client.downloadPrintablePdf("book-1", "run-1", { paperSize: "" });
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8787/v1/books/book-1/runs/run-1/printable-pdf",
      expect.objectContaining({ method: "GET", cache: "no-store" })
    );
  });
});
