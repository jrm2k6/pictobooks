declare module "*_worker.js" {
  export interface CloudflareRequest extends Request {
    cf?: {
      country?: string;
    };
  }

  export interface PagesEnv {
    ASSETS: {
      fetch(request: Request): Promise<Response>;
    };
  }

  export const LOCALIZED_EN_TO_FR_SLUGS: Record<string, string>;

  export function getCanonicalHostRedirectUrl(
    request: CloudflareRequest
  ): string | null;

  export function getFranceRedirectUrl(
    request: CloudflareRequest,
    slugMap?: Record<string, string>
  ): string | null;

  const worker: {
    fetch(request: CloudflareRequest, env: PagesEnv): Promise<Response>;
  };

  export default worker;
}
