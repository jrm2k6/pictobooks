import { getLocaleFromPath, localizePath } from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { Link, useLocation } from "wouter";
import { openCookieSettings } from "@/components/CookieConsentBanner";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import Seo from "@/components/Seo";
import { useStudioUrls } from "@/i18n";
import { captureEvent } from "@/lib/analytics";

interface LegalPageProps {
  content: string;
  title: string;
  description: string;
  path: string;
}

export default function LegalPage({
  content,
  title,
  description,
  path,
}: LegalPageProps) {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t: tCommon } = useTranslation("common");
  const logoImage = "/images/pictobook-logo.optimized.webp";
  const homePath = localizePath("/", locale);
  const { studioUrl } = useStudioUrls(locale);

  return (
    <div
      className="min-h-screen"
      style={{ background: "oklch(0.99 0.005 80)" }}
    >
      <Seo
        title={title}
        description={description}
        path={localizePath(path, locale)}
        locale={locale}
      />
      {/* Nav */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b border-[oklch(0.9_0.01_80)/60]"
        style={{ background: "oklch(0.99 0.005 80 / 0.9)" }}
      >
        <div className="container flex items-center justify-between h-16 gap-3">
          <Link href={homePath} className="flex items-center gap-2 shrink-0">
            <img
              src={logoImage}
              alt={tCommon("logoAlt")}
              className="w-8 h-8"
              width={128}
              height={128}
              loading="eager"
              decoding="async"
            />
            <span
              className="font-bold text-lg tracking-tight"
              style={{
                fontFamily: "Fraunces, serif",
                color: "oklch(0.22 0.04 255)",
              }}
            >
              {tCommon("brand")}
            </span>
          </Link>
          <div className="flex items-center gap-3 sm:gap-4">
            <LanguageSwitcher />
            <a
              href={studioUrl}
              onClick={() =>
                captureEvent("cta_clicked", { placement: "legal_nav" })
              }
              className="btn-coral rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {tCommon("nav.createBook")}
            </a>
          </div>
        </div>
      </nav>

      {/* Content */}
      <main className="container pt-28 pb-20 max-w-3xl">
        <ReactMarkdown
          components={{
            h1: ({ children }) => (
              <h1
                className="text-4xl font-black mb-2 tracking-tight"
                style={{
                  fontFamily: "Fraunces, serif",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {children}
              </h1>
            ),
            h2: ({ children }) => (
              <h2
                className="text-xl font-bold mt-10 mb-3"
                style={{
                  fontFamily: "Fraunces, serif",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3
                className="text-base font-bold mt-6 mb-2"
                style={{
                  fontFamily: "Plus Jakarta Sans, sans-serif",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {children}
              </h3>
            ),
            p: ({ children }) => (
              <p
                className="text-sm leading-relaxed mb-4"
                style={{
                  fontFamily: "Plus Jakarta Sans, sans-serif",
                  color: "oklch(0.35 0.03 255)",
                }}
              >
                {children}
              </p>
            ),
            strong: ({ children }) => (
              <strong
                className="font-semibold"
                style={{ color: "oklch(0.25 0.04 255)" }}
              >
                {children}
              </strong>
            ),
            ul: ({ children }) => (
              <ul
                className="list-disc list-outside pl-5 mb-4 space-y-1.5 text-sm leading-relaxed"
                style={{
                  fontFamily: "Plus Jakarta Sans, sans-serif",
                  color: "oklch(0.35 0.03 255)",
                }}
              >
                {children}
              </ul>
            ),
            ol: ({ children }) => (
              <ol
                className="list-decimal list-outside pl-5 mb-4 space-y-1.5 text-sm leading-relaxed"
                style={{
                  fontFamily: "Plus Jakarta Sans, sans-serif",
                  color: "oklch(0.35 0.03 255)",
                }}
              >
                {children}
              </ol>
            ),
            li: ({ children }) => (
              <li className="[&>p]:mb-1.5 [&>p:last-child]:mb-0 [&>ul]:mt-1.5 [&>ul]:mb-1 [&>ol]:mt-1.5 [&>ol]:mb-1">
                {children}
              </li>
            ),
            a: ({ href, children }) => {
              if (href && href.startsWith("/")) {
                return (
                  <Link
                    href={localizePath(href, locale)}
                    className="underline hover:text-[oklch(0.65_0.18_30)] transition-colors"
                    style={{ color: "oklch(0.22 0.04 255)" }}
                  >
                    {children}
                  </Link>
                );
              }
              return (
                <a
                  href={href}
                  className="underline hover:text-[oklch(0.65_0.18_30)] transition-colors"
                  style={{ color: "oklch(0.22 0.04 255)" }}
                >
                  {children}
                </a>
              );
            },
            hr: () => <hr className="my-8 border-[oklch(0.9_0.01_80)]" />,
          }}
        >
          {content}
        </ReactMarkdown>
      </main>

      {/* Footer */}
      <footer
        className="py-8 border-t border-[oklch(0.9_0.01_80)]"
        style={{ background: "oklch(0.99 0.005 80)" }}
      >
        <div
          className="container flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[oklch(0.45_0.02_255)]"
          style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
        >
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>{tCommon("footer.copyright")}</span>
            <span aria-hidden="true">·</span>
            <a
              href="mailto:support@pictobook.app"
              className="font-medium hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              support@pictobook.app
            </a>
          </div>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            <Link
              href={localizePath("/legal/privacy-policy", locale)}
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {tCommon("footer.privacy")}
            </Link>
            <Link
              href={localizePath("/legal/terms-of-service", locale)}
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {tCommon("footer.terms")}
            </Link>
            <Link
              href={localizePath("/legal/refunds", locale)}
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {tCommon("footer.refunds")}
            </Link>
            <Link
              href={localizePath("/legal/cookies", locale)}
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {tCommon("footer.cookies")}
            </Link>
            <button
              type="button"
              onClick={openCookieSettings}
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {tCommon("footer.cookieSettings")}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
