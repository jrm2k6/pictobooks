import {
  currencyForLocale,
  getLocaleFromPath,
  localizePath,
} from "@pictobook/shared/i18n";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";
import { openCookieSettings } from "@/components/CookieConsentBanner";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import Seo from "@/components/Seo";
import {
  getAllSeoPageLinks,
  getSeoPageContent,
  getSeoPageMeta,
  getSeoPageUiLabels,
  type SeoPageSlug,
} from "@/content/seoPages";
import { getGiftUrl, getStudioUrl } from "@/i18n";
import { captureEvent } from "@/lib/analytics";
import { DEFAULT_SITE_URL, toAbsoluteUrl } from "@/lib/seoHead";

const SUPPORT_EMAIL = "support@pictobook.app";
const LOGO_IMAGE = "/images/pictobook-logo.optimized.webp";

const HIGHLIGHT_BACKGROUNDS = [
  "oklch(0.95 0.04 35)",
  "oklch(0.96 0.06 85)",
  "oklch(0.96 0.06 85)",
  "oklch(0.95 0.04 35)",
] as const;

function Sparkle({
  className = "",
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      className={`sparkle ${className}`}
      style={style}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M12 2L13.5 9.5L21 11L13.5 12.5L12 20L10.5 12.5L3 11L10.5 9.5L12 2Z" />
    </svg>
  );
}

interface SeoLandingPageProps {
  slug: SeoPageSlug;
}

export default function SeoLandingPage({ slug }: SeoLandingPageProps) {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t: tCommon } = useTranslation("common");

  const meta = getSeoPageMeta(slug);
  const content = getSeoPageContent(slug, locale);
  const ui = getSeoPageUiLabels(locale);

  const pagePath = meta.paths[locale];
  const homePath = localizePath("/", locale);
  const currency = currencyForLocale(locale);
  const studioUrl = getStudioUrl(locale);
  const canonicalStudioUrl = getStudioUrl(locale, { includeUtms: false });
  const giftUrl = getGiftUrl(locale);

  const canonicalHomeUrl = toAbsoluteUrl(DEFAULT_SITE_URL, homePath);
  const canonicalPageUrl = toAbsoluteUrl(DEFAULT_SITE_URL, pagePath);

  const relatedLinks = getAllSeoPageLinks(locale).filter(
    item => item.slug !== slug
  );

  const schema: Array<Record<string, unknown>> = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: ui.homeBreadcrumb,
          item: canonicalHomeUrl,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: content.breadcrumbLabel,
          item: canonicalPageUrl,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: content.productName,
      description: content.productDescription,
      image: toAbsoluteUrl(DEFAULT_SITE_URL, meta.ogImage),
      brand: {
        "@type": "Brand",
        name: "Pictobook",
      },
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: currency,
        lowPrice: "4.99",
        highPrice: "23.74",
        offerCount: 26,
        availability: "https://schema.org/InStock",
        url: canonicalStudioUrl,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: locale,
      mainEntity: content.faq.items.map(item => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    },
  ];

  return (
    <div
      className="min-h-screen overflow-x-hidden"
      style={{ background: "oklch(0.99 0.005 80)" }}
    >
      <Seo
        title={content.seoTitle}
        description={content.seoDescription}
        path={pagePath}
        locale={locale}
        image={meta.ogImage}
        jsonLd={schema}
      />

      {/* ── NAV ── */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b border-[oklch(0.9_0.01_80)/60]"
        style={{ background: "oklch(0.99 0.005 80 / 0.9)" }}
      >
        <div className="container flex items-center justify-between h-16 gap-3">
          <Link href={homePath} className="flex items-center gap-2 shrink-0">
            <img
              src={LOGO_IMAGE}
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
                captureEvent("cta_clicked", { placement: `seo_nav_${slug}` })
              }
              className="btn-coral rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {tCommon("nav.createBook")}
            </a>
          </div>
        </div>
      </nav>

      <main>
        {/* ── HERO ── */}
        <section className="relative pt-24 pb-16 lg:pb-20 overflow-hidden">
          <div
            className="blob-morph absolute -top-32 -right-32 w-[520px] h-[520px] opacity-15 pointer-events-none"
            style={{ background: "oklch(0.65 0.18 30)", zIndex: 0 }}
          />
          <div
            className="blob-morph absolute -bottom-24 -left-24 w-[360px] h-[360px] opacity-15 pointer-events-none"
            style={{
              background: "oklch(0.88 0.15 85)",
              zIndex: 0,
              animationDelay: "-3s",
            }}
          />

          <div className="container relative z-10">
            {/* Breadcrumb */}
            <nav
              aria-label="Breadcrumb"
              className="mb-6 flex items-center gap-2 text-xs font-medium text-[oklch(0.45_0.02_255)]"
              style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
            >
              <Link
                href={homePath}
                className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
              >
                {ui.homeBreadcrumb}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-[oklch(0.22_0.04_255)] font-semibold">
                {content.breadcrumbLabel}
              </span>
            </nav>

            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7">
                <div
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-5"
                  style={{
                    background: "oklch(0.96 0.06 85)",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  <Sparkle
                    className="w-3 h-3"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  />
                  {content.hero.eyebrow}
                </div>

                <h1
                  className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.06] tracking-tight mb-5"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  {content.hero.h1Line1}{" "}
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  >
                    {content.hero.h1Accent}
                  </span>
                </h1>

                <p
                  className="text-base sm:text-lg text-[oklch(0.38_0.02_255)] leading-relaxed mb-7 max-w-xl"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {content.hero.lead}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={studioUrl}
                    onClick={() =>
                      captureEvent("cta_clicked", {
                        placement: `seo_hero_${slug}`,
                      })
                    }
                    className="btn-coral inline-flex items-center justify-center rounded-xl px-7 py-3.5 text-base font-bold shadow-sm"
                  >
                    {content.hero.primaryCta}
                  </a>
                  {meta.showGiftCta && content.hero.secondaryGiftCta && (
                    <a
                      href={giftUrl}
                      onClick={() =>
                        captureEvent("cta_clicked", {
                          placement: `seo_hero_gift_${slug}`,
                        })
                      }
                      className="inline-flex items-center justify-center rounded-xl border-2 border-[oklch(0.22_0.04_255)/20] bg-white px-6 py-3.5 text-sm font-bold text-[oklch(0.22_0.04_255)] hover:border-[oklch(0.65_0.18_30)] transition-colors"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      {content.hero.secondaryGiftCta}
                    </a>
                  )}
                </div>

                <p
                  className="mt-4 text-xs text-[oklch(0.45_0.02_255)] leading-relaxed"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {content.hero.footnote}
                </p>
              </div>

              <div className="lg:col-span-5 flex justify-center lg:justify-end">
                <div className="relative w-full max-w-[480px]">
                  <div
                    className="absolute inset-0 -m-6 rounded-[40%_60%_55%_45%/45%_55%_60%_40%] opacity-30 pointer-events-none"
                    style={{ background: "oklch(0.96 0.06 85)" }}
                  />
                  <div className="relative">
                    <img
                      src={meta.heroImage}
                      alt={content.hero.imageAlt}
                      className="w-full rounded-2xl shadow-2xl object-cover"
                      width={meta.heroImageWidth}
                      height={meta.heroImageHeight}
                      loading="eager"
                      fetchPriority="high"
                      decoding="async"
                      sizes="(max-width: 1024px) 100vw, 480px"
                      style={{
                        boxShadow: "0 28px 70px oklch(0.22 0.04 255 / 0.18)",
                      }}
                    />
                    <div
                      className="absolute -top-3 -right-3 rounded-2xl px-3.5 py-2.5 shadow-lg"
                      style={{
                        background: "oklch(0.88 0.15 85)",
                        color: "oklch(0.22 0.04 255)",
                      }}
                    >
                      <div className="text-[11px] font-semibold opacity-75">
                        {content.hero.floatingTopLabel}
                      </div>
                      <div className="text-xs sm:text-sm font-bold">
                        {content.hero.floatingTopValue}
                      </div>
                    </div>
                    <div
                      className="absolute -bottom-3 -left-3 rounded-2xl px-3.5 py-2.5 shadow-lg"
                      style={{
                        background: "oklch(0.22 0.04 255)",
                        color: "white",
                      }}
                    >
                      <div className="text-[11px] font-semibold opacity-75">
                        {content.hero.floatingBottomLabel}
                      </div>
                      <div className="text-xs sm:text-sm font-bold">
                        {content.hero.floatingBottomValue}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── HIGHLIGHTS ── */}
        <section
          className="py-16 lg:py-20 border-t border-[oklch(0.9_0.01_80)]"
          style={{ background: "oklch(0.99 0.005 80)" }}
        >
          <div className="container">
            <div className="max-w-2xl mb-12">
              <div
                className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-widest mb-3"
                style={{
                  background: "oklch(0.95 0.04 35)",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {content.highlights.eyebrow}
              </div>
              <h2
                className="text-3xl sm:text-4xl font-black leading-tight"
                style={{
                  fontFamily: "Fraunces, serif",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {content.highlights.heading}
              </h2>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {content.highlights.items.map((item, index) => (
                <div
                  key={item.title}
                  className="rounded-2xl p-7 h-full"
                  style={{
                    background:
                      HIGHLIGHT_BACKGROUNDS[
                        index % HIGHLIGHT_BACKGROUNDS.length
                      ],
                  }}
                >
                  <div className="text-3xl mb-3" aria-hidden="true">
                    {item.icon}
                  </div>
                  <h3
                    className="text-xl font-bold mb-2.5"
                    style={{
                      fontFamily: "Fraunces, serif",
                      color: "oklch(0.22 0.04 255)",
                    }}
                  >
                    {item.title}
                  </h3>
                  <p
                    className="text-sm sm:text-base text-[oklch(0.38_0.02_255)] leading-relaxed"
                    style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                  >
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── COMPACT 3-STEP HOW IT WORKS STRIP ── */}
        <section
          className="py-16 lg:py-20"
          style={{ background: "oklch(0.22 0.04 255)" }}
        >
          <div className="container">
            <div className="max-w-2xl mb-10">
              <div
                className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-widest mb-3"
                style={{ background: "oklch(0.65 0.18 30)", color: "white" }}
              >
                {content.howItWorks.eyebrow}
              </div>
              <h2
                className="text-3xl sm:text-4xl font-black text-white leading-tight mb-3"
                style={{ fontFamily: "Fraunces, serif" }}
              >
                {content.howItWorks.heading}
              </h2>
              <p
                className="text-sm sm:text-base text-[oklch(0.76_0.02_255)] leading-relaxed"
                style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
              >
                {content.howItWorks.subheading}
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-5">
              {content.howItWorks.steps.map(step => (
                <div
                  key={step.num}
                  className="rounded-2xl p-6"
                  style={{ background: "oklch(0.28 0.04 255)" }}
                >
                  <div className="step-number text-4xl mb-3">{step.num}</div>
                  <h3
                    className="text-lg font-bold text-white mb-2"
                    style={{ fontFamily: "Fraunces, serif" }}
                  >
                    {step.title}
                  </h3>
                  <p
                    className="text-sm text-[oklch(0.76_0.02_255)] leading-relaxed"
                    style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                  >
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CONCRETE PHOTO TIPS / IDEAS BOX ── */}
        <section
          className="py-16 lg:py-20"
          style={{ background: "oklch(0.99 0.005 80)" }}
        >
          <div className="container">
            <div
              className="rounded-3xl p-8 sm:p-10 lg:p-12 border border-[oklch(0.22_0.04_255)/10]"
              style={{ background: "oklch(0.96 0.06 85)" }}
            >
              <div className="max-w-2xl mb-8">
                <div
                  className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-widest mb-3 bg-white/80"
                  style={{ color: "oklch(0.22 0.04 255)" }}
                >
                  {content.tips.eyebrow}
                </div>
                <h2
                  className="text-3xl sm:text-4xl font-black leading-tight mb-3"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  {content.tips.heading}
                </h2>
                <p
                  className="text-sm sm:text-base text-[oklch(0.36_0.03_255)] leading-relaxed"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {content.tips.intro}
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {content.tips.items.map((tip, index) => (
                  <div
                    key={tip.title}
                    className="rounded-2xl bg-white/90 p-5 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black"
                        style={{
                          background: "oklch(0.65 0.18 30)",
                          color: "white",
                        }}
                        aria-hidden="true"
                      >
                        {index + 1}
                      </span>
                      <div>
                        <h3
                          className="text-base font-bold mb-1"
                          style={{
                            fontFamily: "Fraunces, serif",
                            color: "oklch(0.22 0.04 255)",
                          }}
                        >
                          {tip.title}
                        </h3>
                        <p
                          className="text-sm text-[oklch(0.4_0.02_255)] leading-relaxed"
                          style={{
                            fontFamily: "Plus Jakarta Sans, sans-serif",
                          }}
                        >
                          {tip.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── FAQ ACCORDION ── */}
        <section
          id="faq"
          className="py-16 lg:py-20 border-t border-[oklch(0.9_0.01_80)]"
          style={{ background: "oklch(0.99 0.005 80)" }}
        >
          <div className="container max-w-3xl">
            <div className="mb-10">
              <div
                className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-widest mb-3"
                style={{
                  background: "oklch(0.95 0.04 35)",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {content.faq.eyebrow}
              </div>
              <h2
                className="text-3xl sm:text-4xl font-black leading-tight"
                style={{
                  fontFamily: "Fraunces, serif",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {content.faq.heading}
              </h2>
            </div>

            <div className="space-y-3">
              {content.faq.items.map((item, index) => (
                <details
                  key={item.question}
                  open={index === 0}
                  className="group rounded-2xl border border-[oklch(0.9_0.01_80)] bg-white px-6 py-4"
                >
                  <summary
                    className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-bold [&::-webkit-details-marker]:hidden"
                    style={{
                      fontFamily: "Fraunces, serif",
                      color: "oklch(0.22 0.04 255)",
                    }}
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-[oklch(0.65_0.18_30)] transition-transform duration-200 group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p
                    className="mt-3 text-sm sm:text-base text-[oklch(0.38_0.02_255)] leading-relaxed"
                    style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                  >
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ── RELATED GUIDES ── */}
        <section
          className="py-16 border-t border-[oklch(0.9_0.01_80)]"
          style={{ background: "oklch(0.97 0.01 80)" }}
        >
          <div className="container">
            <div className="mb-8">
              <h2
                className="text-2xl sm:text-3xl font-black leading-tight mb-2"
                style={{
                  fontFamily: "Fraunces, serif",
                  color: "oklch(0.22 0.04 255)",
                }}
              >
                {ui.relatedHeading}
              </h2>
              <p
                className="text-sm text-[oklch(0.42_0.02_255)]"
                style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
              >
                {ui.relatedSubheading}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {relatedLinks.map(link => (
                <Link
                  key={link.slug}
                  href={link.path}
                  className="block rounded-2xl border border-[oklch(0.9_0.01_80)] bg-white p-5 hover:border-[oklch(0.65_0.18_30)] hover:shadow-sm transition-all"
                >
                  <div
                    className="text-base font-bold mb-1"
                    style={{
                      fontFamily: "Fraunces, serif",
                      color: "oklch(0.22 0.04 255)",
                    }}
                  >
                    {link.label}
                  </div>
                  <p
                    className="text-xs sm:text-sm text-[oklch(0.42_0.02_255)] leading-relaxed"
                    style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                  >
                    {link.summary}
                  </p>
                </Link>
              ))}

              <Link
                href={homePath}
                className="block rounded-2xl border border-[oklch(0.9_0.01_80)] bg-white p-5 hover:border-[oklch(0.65_0.18_30)] hover:shadow-sm transition-all"
              >
                <div
                  className="text-base font-bold mb-1"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  {ui.relatedHomeTitle}
                </div>
                <p
                  className="text-xs sm:text-sm text-[oklch(0.42_0.02_255)] leading-relaxed"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {ui.relatedHomeSummary}
                </p>
              </Link>
            </div>
          </div>
        </section>

        {/* ── FINAL CTA ── */}
        <section
          className="py-16 lg:py-20 relative overflow-hidden"
          style={{ background: "oklch(0.22 0.04 255)" }}
        >
          <div className="container relative z-10 max-w-2xl text-center">
            <div
              className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-5"
              style={{ background: "oklch(0.65 0.18 30)", color: "white" }}
            >
              <Sparkle className="w-3 h-3" />
              {content.finalCta.eyebrow}
            </div>
            <h2
              className="text-3xl sm:text-4xl font-black text-white leading-tight mb-4"
              style={{ fontFamily: "Fraunces, serif" }}
            >
              {content.finalCta.heading}
            </h2>
            <p
              className="text-[oklch(0.78_0.02_255)] text-base sm:text-lg mb-8 leading-relaxed"
              style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
            >
              {content.finalCta.body}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href={studioUrl}
                onClick={() =>
                  captureEvent("cta_clicked", {
                    placement: `seo_final_${slug}`,
                  })
                }
                className="btn-coral inline-flex items-center justify-center rounded-xl px-7 py-3.5 text-base font-bold"
              >
                {content.finalCta.primaryCta}
              </a>
              {meta.showGiftCta && content.finalCta.secondaryGiftCta && (
                <a
                  href={giftUrl}
                  onClick={() =>
                    captureEvent("cta_clicked", {
                      placement: `seo_final_gift_${slug}`,
                    })
                  }
                  className="inline-flex items-center justify-center rounded-xl border-2 border-white/25 bg-white/10 px-6 py-3.5 text-sm font-bold text-white hover:bg-white/20 transition-colors"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {content.finalCta.secondaryGiftCta}
                </a>
              )}
            </div>
            <p
              className="mt-5 text-xs text-[oklch(0.68_0.02_255)]"
              style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
            >
              {content.finalCta.footnote} · {ui.questionsPrefix}{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="underline hover:text-[oklch(0.88_0.15_85)] transition-colors"
              >
                {SUPPORT_EMAIL}
              </a>
            </p>
          </div>
        </section>
      </main>

      {/* ── FOOTER ── */}
      <footer
        className="py-10 border-t border-[oklch(0.9_0.01_80)]"
        style={{ background: "oklch(0.99 0.005 80)" }}
      >
        <div className="container flex flex-col md:flex-row items-center justify-between gap-4">
          <Link href={homePath} className="flex items-center gap-2 shrink-0">
            <img
              src={LOGO_IMAGE}
              alt={tCommon("logoAlt")}
              className="w-7 h-7"
              width={128}
              height={128}
              loading="lazy"
              decoding="async"
            />
            <span
              className="font-bold text-base"
              style={{
                fontFamily: "Fraunces, serif",
                color: "oklch(0.22 0.04 255)",
              }}
            >
              {tCommon("brand")}
            </span>
          </Link>

          <div
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[oklch(0.45_0.02_255)]"
            style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
          >
            <span>{tCommon("footer.copyright")}</span>
            <span aria-hidden="true">·</span>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="font-medium hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>

          <div
            className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[oklch(0.45_0.02_255)]"
            style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
          >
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
            <Link
              href={localizePath("/legal/dmca", locale)}
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {tCommon("footer.dmca")}
            </Link>
            <Link
              href={localizePath("/legal/acceptable-use", locale)}
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              {tCommon("footer.acceptableUse")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
