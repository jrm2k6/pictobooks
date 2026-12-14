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

  export function getFranceRedirectUrl(
    request: CloudflareRequest
  ): string | null;

  const worker: {
    fetch(request: CloudflareRequest, env: PagesEnv): Promise<Response>;
  };

  export default worker;
}
