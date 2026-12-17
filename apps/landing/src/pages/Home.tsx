/*
 * Pictobook Landing Page — Home
 * Design: Playful Craft Studio
 * Palette: Coral (#FF6B47) + Navy (#1A2332) + Gold (#FFD166) + Off-white (#FAFAF8)
 * Typography: Fraunces (display) + Plus Jakarta Sans (body)
 * Layout: Asymmetric, grid-breaking, oversized type, organic blob shapes
 */

import { useState, useEffect, useRef } from "react";
import {
  currencyForLocale,
  formatPrice,
  getLocaleFromPath,
  localizePath,
} from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";
import { openCookieSettings } from "@/components/CookieConsentBanner";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import Seo from "@/components/Seo";
import { getAllSeoPageLinks, getSeoPageUiLabels } from "@/content/seoPages";
import { getGiftUrl, getStudioUrl } from "@/i18n";
import { captureEvent } from "@/lib/analytics";

const SUPPORT_EMAIL = "support@pictobook.app";

const HERO_IMAGE = "/images/hero_main.optimized.webp";
const FEATURE_UPLOAD = "/images/feature_upload.optimized.webp";
const FEATURE_BOOK = "/images/feature_book.optimized.webp";
const FEATURE_AGES = "/images/feature_ages.optimized.webp";
const LOGO_IMAGE = "/images/pictobook-logo.optimized.webp";

const STEP_IMAGES = [FEATURE_UPLOAD, FEATURE_AGES, FEATURE_BOOK] as const;
const FEATURE_BACKGROUNDS = [
  "oklch(0.95 0.04 35)",
  "oklch(0.96 0.06 85)",
  "oklch(0.96 0.06 85)",
  "oklch(0.95 0.04 35)",
] as const;
const AGE_ROW_BACKGROUNDS = ["oklch(0.95 0.04 35)", "white"] as const;
const TIER_CENTS = [499, 874, 1249, 1624, 2374] as const;

// Sparkle SVG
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

// Scroll reveal hook
function useScrollReveal() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
}

function RevealSection({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const { ref, visible } = useScrollReveal();
  return (
    <div
      ref={ref}
      className={`reveal-section ${className}`}
      data-visible={visible}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function scrollToSection(id: string) {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  document.getElementById(id)?.scrollIntoView({
    behavior: reduceMotion ? "instant" : "smooth",
  });
}

export default function Home() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t } = useTranslation("home");
  const { t: tCommon } = useTranslation("common");

  const currency = currencyForLocale(locale);
  const basePrice = formatPrice(499, currency, locale);
  const extraPrice = formatPrice(75, currency, locale);
  const maxPrice = formatPrice(2374, currency, locale);
  const studioUrl = getStudioUrl(locale);
  const canonicalStudioUrl = getStudioUrl(locale, { includeUtms: false });
  const giftUrl = getGiftUrl(locale);
  const homePath = localizePath("/", locale);
  const canonicalHomeUrl =
    locale === "fr" ? "https://pictobook.app/fr" : "https://pictobook.app/";

  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Pictobook",
      url: canonicalHomeUrl,
      logo: "https://pictobook.app/images/pictobook-logo.optimized.webp",
      email: SUPPORT_EMAIL,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Pictobook",
      url: canonicalHomeUrl,
      inLanguage: locale,
      description: t("seo.websiteDescription", { basePrice }),
    },
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: t("seo.productName"),
      description: t("seo.productDescription"),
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
  ];

  const steps = t("howItWorks.steps", { returnObjects: true }) as Array<{
    num: string;
    title: string;
    desc: string;
  }>;

  const features = t("features.items", { returnObjects: true }) as Array<{
    icon: string;
    title: string;
    desc: string;
  }>;

  const ageRows = t("ageComparison.rows", { returnObjects: true }) as Array<{
    age: string;
    style: string;
    best: string;
  }>;

  const checklist = t("pricing.checklist", { returnObjects: true }) as string[];

  const tiers = t("pricing.tiers", { returnObjects: true }) as Array<{
    pages: string;
    note: string;
  }>;

  const pricingExamples = tiers.map((tier, index) => ({
    pages: tier.pages,
    note: tier.note,
    price: formatPrice(TIER_CENTS[index] ?? 499, currency, locale),
  }));

  const seoGuideLinks = getAllSeoPageLinks(locale);
  const seoUi = getSeoPageUiLabels(locale);

  return (
    <div
      className="min-h-screen overflow-x-hidden"
      style={{ background: "oklch(0.99 0.005 80)" }}
    >
      <Seo
        title={t("seo.title")}
        description={t("seo.description", { basePrice })}
        path={homePath}
        locale={locale}
        image="/images/hero_main.png"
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

          <div className="flex items-center gap-3 sm:gap-5">
            <div
              className="hidden md:flex items-center gap-5 text-sm font-semibold text-[oklch(0.35_0.03_255)]"
              style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
            >
              <a
                href="#how-it-works"
                className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
                onClick={e => {
                  e.preventDefault();
                  scrollToSection("how-it-works");
                }}
              >
                {tCommon("nav.howItWorks")}
              </a>
              <a
                href="#pricing"
                className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
                onClick={e => {
                  e.preventDefault();
                  scrollToSection("pricing");
                }}
              >
                {tCommon("nav.pricing")}
              </a>
              <a
                href={giftUrl}
                onClick={() =>
                  captureEvent("cta_clicked", { placement: "nav_gift" })
                }
                className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
              >
                {tCommon("nav.giveAsGift")}
              </a>
            </div>
            <LanguageSwitcher />
            <a
              href={studioUrl}
              onClick={() => captureEvent("cta_clicked", { placement: "nav" })}
              className="btn-coral rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {tCommon("nav.createBook")}
            </a>
          </div>
        </div>
      </nav>

      <main>
        {/* ── HERO ── */}
        <section className="relative pt-24 pb-0 overflow-hidden">
          {/* Background blobs */}
          <div
            className="blob-morph absolute -top-32 -right-32 w-[600px] h-[600px] opacity-20 pointer-events-none"
            style={{ background: "oklch(0.65 0.18 30)", zIndex: 0 }}
          />
          <div
            className="blob-morph absolute -bottom-16 -left-16 w-[400px] h-[400px] opacity-15 pointer-events-none"
            style={{
              background: "oklch(0.88 0.15 85)",
              zIndex: 0,
              animationDelay: "-3s",
            }}
          />

          <div className="container relative z-10">
            <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center">
              {/* Left: Text */}
              <div className="pt-8 lg:pt-14 pb-8">
                {/* Badge */}
                <div
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-6"
                  style={{
                    background: "oklch(0.96 0.06 85)",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  <Sparkle
                    className="w-3 h-3"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  />
                  {t("hero.badge")}
                </div>

                <h1
                  className="text-5xl sm:text-6xl lg:text-7xl font-black leading-[1.05] tracking-tight mb-6"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  {t("hero.titleLine1")}
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  >
                    {t("hero.titleAccent")}
                  </span>
                  {t("hero.titleLine2")}
                </h1>

                <p
                  className="text-lg text-[oklch(0.42_0.02_255)] leading-relaxed mb-8 max-w-lg"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {t("hero.subtitleBefore")}
                  <strong className="font-semibold text-[oklch(0.22_0.04_255)]">
                    {t("hero.subtitleStrong")}
                  </strong>
                  {t("hero.subtitleAfter")}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={studioUrl}
                    onClick={() =>
                      captureEvent("cta_clicked", { placement: "hero" })
                    }
                    className="btn-coral inline-flex items-center justify-center rounded-xl px-7 py-3.5 text-base font-bold shadow-sm"
                  >
                    {t("hero.primaryCta")}
                  </a>
                  <a
                    href="#pricing"
                    onClick={e => {
                      e.preventDefault();
                      scrollToSection("pricing");
                    }}
                    className="inline-flex items-center justify-center rounded-xl border-2 border-[oklch(0.22_0.04_255)/20] bg-white px-5 py-3.5 text-sm font-bold text-[oklch(0.22_0.04_255)] hover:border-[oklch(0.65_0.18_30)] transition-colors"
                    style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                  >
                    {t("hero.secondaryCta")}
                  </a>
                </div>

                <p
                  className="mt-3.5 text-xs text-[oklch(0.45_0.02_255)]"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {t("hero.priceFootnote", { basePrice, extraPrice })}
                </p>

                {/* Key launch highlights */}
                <div className="flex flex-wrap gap-8 mt-10 pt-8 border-t border-[oklch(0.9_0.01_80)]">
                  <div>
                    <div
                      className="text-2xl font-black"
                      style={{
                        fontFamily: "Fraunces, serif",
                        color: "oklch(0.22 0.04 255)",
                      }}
                    >
                      {t("hero.highlights.freePreviewValue")}
                    </div>
                    <div className="text-xs text-[oklch(0.5_0.02_255)] font-medium mt-0.5">
                      {t("hero.highlights.freePreviewLabel")}
                    </div>
                  </div>
                  <div>
                    <div
                      className="text-2xl font-black"
                      style={{
                        fontFamily: "Fraunces, serif",
                        color: "oklch(0.22 0.04 255)",
                      }}
                    >
                      {t("hero.highlights.pagesRangeValue")}
                    </div>
                    <div className="text-xs text-[oklch(0.5_0.02_255)] font-medium mt-0.5">
                      {t("hero.highlights.pagesRangeLabel")}
                    </div>
                  </div>
                  <div>
                    <div
                      className="text-2xl font-black"
                      style={{
                        fontFamily: "Fraunces, serif",
                        color: "oklch(0.22 0.04 255)",
                      }}
                    >
                      {t("hero.highlights.priceValue", { basePrice })}
                    </div>
                    <div className="text-xs text-[oklch(0.5_0.02_255)] font-medium mt-0.5">
                      {t("hero.highlights.priceLabel")}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Hero image */}
              <div className="relative flex justify-center lg:justify-end pb-0">
                {/* Decorative blob behind image */}
                <div
                  className="absolute inset-0 -m-8 rounded-[40%_60%_55%_45%/45%_55%_60%_40%] opacity-30"
                  style={{ background: "oklch(0.96 0.06 85)" }}
                />
                <div className="relative float-anim">
                  <img
                    src={HERO_IMAGE}
                    alt={t("hero.imageAlt")}
                    className="w-full max-w-[600px] rounded-2xl shadow-2xl"
                    width={1200}
                    height={670}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    sizes="(max-width: 1024px) 100vw, 600px"
                    style={{
                      boxShadow: "0 32px 80px oklch(0.22 0.04 255 / 0.2)",
                    }}
                  />
                  {/* Floating badge */}
                  <div
                    className="absolute -bottom-4 -left-4 rounded-2xl px-4 py-3 shadow-xl"
                    style={{
                      background: "oklch(0.22 0.04 255)",
                      color: "white",
                    }}
                  >
                    <div className="text-xs font-semibold opacity-70 mb-0.5">
                      {t("hero.floatingDownloadLabel")}
                    </div>
                    <div className="text-sm font-bold">
                      {t("hero.floatingDownloadValue")}
                    </div>
                  </div>
                  <div
                    className="absolute -top-4 -right-4 rounded-2xl px-4 py-3 shadow-xl"
                    style={{
                      background: "oklch(0.88 0.15 85)",
                      color: "oklch(0.22 0.04 255)",
                    }}
                  >
                    <div className="text-xs font-semibold opacity-70 mb-0.5">
                      {t("hero.floatingAgesLabel")}
                    </div>
                    <div className="text-sm font-bold">
                      {t("hero.floatingAgesValue")}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Wave divider */}
          <div className="relative mt-16" style={{ height: "80px" }}>
            <svg
              viewBox="0 0 1440 80"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
              style={{ fill: "oklch(0.22 0.04 255)" }}
              aria-hidden="true"
            >
              <path d="M0,40 C360,80 1080,0 1440,40 L1440,80 L0,80 Z" />
            </svg>
          </div>
        </section>

        {/* ── HOW IT WORKS ── */}
        <section
          id="how-it-works"
          className="py-20"
          style={{ background: "oklch(0.22 0.04 255)" }}
        >
          <div className="container">
            <RevealSection>
              <div className="text-center mb-16">
                <div
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-4"
                  style={{ background: "oklch(0.65 0.18 30)", color: "white" }}
                >
                  <Sparkle className="w-3 h-3" />
                  {t("howItWorks.badge")}
                </div>
                <h2
                  className="text-4xl sm:text-5xl font-black text-white leading-tight"
                  style={{ fontFamily: "Fraunces, serif" }}
                >
                  {t("howItWorks.heading")}
                </h2>
                <p
                  className="mt-4 text-[oklch(0.75_0.02_255)] max-w-lg mx-auto text-base"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {t("howItWorks.subheading")}
                </p>
              </div>
            </RevealSection>

            <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
              {steps.map((step, index) => (
                <RevealSection key={step.num} delay={index * 100}>
                  <div
                    className="step-card rounded-2xl overflow-hidden transition-transform duration-300 h-full"
                    style={{ background: "oklch(0.28 0.04 255)" }}
                  >
                    <div className="aspect-square overflow-hidden">
                      <img
                        src={STEP_IMAGES[index] ?? FEATURE_UPLOAD}
                        alt={step.title}
                        className="step-card-image w-full h-full object-cover transition-transform duration-500"
                        width={800}
                        height={800}
                        loading="lazy"
                        decoding="async"
                        sizes="(max-width: 768px) 100vw, 400px"
                      />
                    </div>
                    <div className="p-6">
                      <div className="step-number text-5xl mb-3">
                        {step.num}
                      </div>
                      <h3
                        className="text-xl font-bold text-white mb-2"
                        style={{ fontFamily: "Fraunces, serif" }}
                      >
                        {step.title}
                      </h3>
                      <p
                        className="text-[oklch(0.75_0.02_255)] text-sm leading-relaxed"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        {step.desc}
                      </p>
                    </div>
                  </div>
                </RevealSection>
              ))}
            </div>
          </div>

          {/* Wave divider bottom */}
          <div className="relative mt-20" style={{ height: "80px" }}>
            <svg
              viewBox="0 0 1440 80"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
              style={{ fill: "oklch(0.99 0.005 80)" }}
              aria-hidden="true"
            >
              <path d="M0,40 C360,0 1080,80 1440,40 L1440,80 L0,80 Z" />
            </svg>
          </div>
        </section>

        {/* ── FEATURES ── */}
        <section
          className="py-20"
          style={{ background: "oklch(0.99 0.005 80)" }}
        >
          <div className="container">
            <RevealSection>
              <div className="text-center mb-16">
                <div
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-4"
                  style={{
                    background: "oklch(0.96 0.06 85)",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  <Sparkle
                    className="w-3 h-3"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  />
                  {t("features.badge")}
                </div>
                <h2
                  className="text-4xl sm:text-5xl font-black leading-tight"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  {t("features.headingLine1")}
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  >
                    {t("features.headingAccent")}
                  </span>
                </h2>
              </div>
            </RevealSection>

            <div className="grid md:grid-cols-2 gap-6">
              {features.map((feature, index) => (
                <RevealSection key={feature.title} delay={index * 100}>
                  <div
                    className="rounded-2xl p-8 h-full hover:shadow-lg transition-shadow duration-300"
                    style={{
                      background:
                        FEATURE_BACKGROUNDS[index] ?? "oklch(0.95 0.04 35)",
                    }}
                  >
                    <div className="text-4xl mb-4" aria-hidden="true">
                      {feature.icon}
                    </div>
                    <h3
                      className="text-xl font-bold mb-3"
                      style={{
                        fontFamily: "Fraunces, serif",
                        color: "oklch(0.22 0.04 255)",
                      }}
                    >
                      {feature.title}
                    </h3>
                    <p
                      className="text-[oklch(0.4_0.02_255)] leading-relaxed"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      {feature.desc}
                    </p>
                  </div>
                </RevealSection>
              ))}
            </div>
          </div>
        </section>

        {/* ── AGE COMPARISON ── */}
        <section
          className="py-20 relative overflow-hidden"
          style={{ background: "oklch(0.96 0.06 85)" }}
        >
          <Sparkle className="absolute top-8 right-12 w-6 h-6 text-[oklch(0.65_0.18_30)] opacity-60" />
          <Sparkle className="absolute bottom-12 left-8 w-4 h-4 text-[oklch(0.65_0.18_30)] opacity-40" />

          <div className="container">
            <RevealSection>
              <div className="max-w-2xl mx-auto text-center mb-12">
                <h2
                  className="text-4xl sm:text-5xl font-black leading-tight mb-4"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  {t("ageComparison.heading")}
                </h2>
                <p
                  className="text-[oklch(0.4_0.02_255)] text-base"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {t("ageComparison.subheading")}
                </p>
              </div>
            </RevealSection>

            <RevealSection delay={150}>
              <div className="overflow-x-auto">
                <table
                  className="w-full max-w-2xl mx-auto rounded-2xl overflow-hidden shadow-lg"
                  style={{ background: "white" }}
                >
                  <thead>
                    <tr style={{ background: "oklch(0.22 0.04 255)" }}>
                      <th
                        className="px-6 py-4 text-left text-white text-sm font-bold"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        {t("ageComparison.columns.ageGroup")}
                      </th>
                      <th
                        className="px-6 py-4 text-left text-white text-sm font-bold"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        {t("ageComparison.columns.outputStyle")}
                      </th>
                      <th
                        className="px-6 py-4 text-left text-white text-sm font-bold"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        {t("ageComparison.columns.bestFor")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ageRows.map((row, index) => (
                      <tr
                        key={row.age}
                        style={{
                          background: AGE_ROW_BACKGROUNDS[index] ?? "white",
                        }}
                      >
                        <td
                          className="px-6 py-4 font-bold text-sm"
                          style={{
                            fontFamily: "Fraunces, serif",
                            color: "oklch(0.22 0.04 255)",
                          }}
                        >
                          {row.age}
                        </td>
                        <td
                          className="px-6 py-4 text-sm text-[oklch(0.4_0.02_255)]"
                          style={{
                            fontFamily: "Plus Jakarta Sans, sans-serif",
                          }}
                        >
                          {row.style}
                        </td>
                        <td
                          className="px-6 py-4 text-sm text-[oklch(0.4_0.02_255)]"
                          style={{
                            fontFamily: "Plus Jakarta Sans, sans-serif",
                          }}
                        >
                          {row.best}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </RevealSection>
          </div>
        </section>

        {/* ── PRICING ── */}
        <section
          id="pricing"
          className="py-24"
          style={{ background: "oklch(0.99 0.005 80)" }}
        >
          <div className="container">
            <RevealSection>
              <div className="max-w-2xl mx-auto text-center mb-14">
                <div
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-4"
                  style={{
                    background: "oklch(0.95 0.04 35)",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  <Sparkle
                    className="w-3 h-3"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  />
                  {t("pricing.badge")}
                </div>
                <h2
                  className="text-4xl sm:text-5xl font-black leading-tight mb-4"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  {t("pricing.headingLine1")}
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  >
                    {t("pricing.headingAccent")}
                  </span>
                </h2>
                <p
                  className="text-[oklch(0.42_0.02_255)] text-base"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {t("pricing.subheading")}
                </p>
              </div>
            </RevealSection>

            <RevealSection delay={100}>
              <div className="max-w-4xl mx-auto grid lg:grid-cols-5 gap-6 items-stretch">
                {/* Main pricing card */}
                <div
                  className="lg:col-span-3 rounded-3xl p-8 sm:p-10 shadow-xl flex flex-col justify-between border-2"
                  style={{
                    background: "white",
                    borderColor: "oklch(0.65 0.18 30 / 0.35)",
                  }}
                >
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider mb-5 bg-[oklch(0.96_0.06_85)] text-[oklch(0.22_0.04_255)]">
                      {t("pricing.cardBadge")}
                    </div>

                    <div className="flex items-baseline gap-2 mb-2">
                      <span
                        className="text-5xl sm:text-6xl font-black tracking-tight"
                        style={{
                          fontFamily: "Fraunces, serif",
                          color: "oklch(0.22 0.04 255)",
                        }}
                      >
                        {basePrice}
                      </span>
                      <span
                        className="text-sm font-semibold text-[oklch(0.45_0.02_255)]"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        {t("pricing.forPages")}
                      </span>
                    </div>
                    <p
                      className="text-sm font-semibold mb-6"
                      style={{
                        fontFamily: "Plus Jakarta Sans, sans-serif",
                        color: "oklch(0.65 0.18 30)",
                      }}
                    >
                      {t("pricing.extraPageSummary", { extraPrice, maxPrice })}
                    </p>

                    <ul
                      className="space-y-3 text-sm text-[oklch(0.35_0.03_255)] mb-8"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      {checklist.map(item => (
                        <li key={item} className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-black"
                            style={{
                              background: "oklch(0.96 0.06 85)",
                              color: "oklch(0.22 0.04 255)",
                            }}
                            aria-hidden="true"
                          >
                            ✓
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <a
                      href={studioUrl}
                      onClick={() =>
                        captureEvent("cta_clicked", { placement: "pricing" })
                      }
                      className="btn-coral w-full inline-flex items-center justify-center rounded-xl px-6 py-4 text-base font-bold"
                    >
                      {t("pricing.cta")}
                    </a>
                    <p
                      className="mt-3 text-center text-xs text-[oklch(0.5_0.02_255)]"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      {t("pricing.noCardNote")}
                    </p>
                    <div className="mt-3 text-center">
                      <a
                        href={giftUrl}
                        onClick={() =>
                          captureEvent("cta_clicked", {
                            placement: "pricing_gift",
                          })
                        }
                        className="inline-flex items-center justify-center text-sm font-bold text-[oklch(0.22_0.04_255)] hover:text-[oklch(0.65_0.18_30)] transition-colors underline underline-offset-4"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        {t("pricing.giftCta")}
                      </a>
                    </div>
                  </div>
                </div>

                {/* Book size breakdown card */}
                <div
                  className="lg:col-span-2 rounded-3xl p-8 flex flex-col justify-between"
                  style={{ background: "oklch(0.95 0.04 35)" }}
                >
                  <div>
                    <h3
                      className="text-xl font-bold mb-2"
                      style={{
                        fontFamily: "Fraunces, serif",
                        color: "oklch(0.22 0.04 255)",
                      }}
                    >
                      {t("pricing.lengthHeading")}
                    </h3>
                    <p
                      className="text-xs text-[oklch(0.42_0.02_255)] mb-6 leading-relaxed"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      {t("pricing.lengthSubheading", { basePrice, extraPrice })}
                    </p>

                    <div className="space-y-2.5">
                      {pricingExamples.map(tier => (
                        <div
                          key={tier.pages}
                          className="flex items-center justify-between rounded-xl bg-white/85 px-4 py-3"
                        >
                          <div>
                            <div
                              className="text-sm font-bold"
                              style={{
                                fontFamily: "Fraunces, serif",
                                color: "oklch(0.22 0.04 255)",
                              }}
                            >
                              {tier.pages}
                            </div>
                            <div className="text-[11px] text-[oklch(0.5_0.02_255)]">
                              {tier.note}
                            </div>
                          </div>
                          <div
                            className="text-base font-extrabold"
                            style={{
                              fontFamily: "Plus Jakarta Sans, sans-serif",
                              color: "oklch(0.22 0.04 255)",
                            }}
                          >
                            {tier.price}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p
                    className="mt-6 pt-4 border-t border-[oklch(0.22_0.04_255)/10] text-xs text-[oklch(0.42_0.02_255)] leading-relaxed"
                    style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                  >
                    <strong>{t("pricing.privacyLabel")}</strong>
                    {t("pricing.privacyText")}
                  </p>
                </div>
              </div>
            </RevealSection>
          </div>
        </section>

        {/* ── FINAL CTA ── */}
        <section
          className="py-24 relative overflow-hidden"
          style={{ background: "oklch(0.22 0.04 255)" }}
        >
          {/* Background decorations */}
          <div
            className="blob-morph absolute -top-24 -left-24 w-[500px] h-[500px] opacity-10 pointer-events-none"
            style={{ background: "oklch(0.65 0.18 30)" }}
          />
          <div
            className="blob-morph absolute -bottom-24 -right-24 w-[400px] h-[400px] opacity-10 pointer-events-none"
            style={{ background: "oklch(0.88 0.15 85)", animationDelay: "-4s" }}
          />
          <Sparkle className="absolute top-12 right-24 w-8 h-8 text-[oklch(0.88_0.15_85)] opacity-50" />
          <Sparkle className="absolute bottom-16 left-20 w-5 h-5 text-[oklch(0.65_0.18_30)] opacity-40" />

          <div className="container relative z-10">
            <div className="max-w-2xl mx-auto text-center">
              <RevealSection>
                <div
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-6"
                  style={{ background: "oklch(0.65 0.18 30)", color: "white" }}
                >
                  <Sparkle className="w-3 h-3" />
                  {t("finalCta.badge")}
                </div>
                <h2
                  className="text-4xl sm:text-5xl lg:text-6xl font-black text-white leading-tight mb-6"
                  style={{ fontFamily: "Fraunces, serif" }}
                >
                  {t("finalCta.headingLine1")}
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.88 0.15 85)" }}
                  >
                    {t("finalCta.headingAccent")}
                  </span>
                </h2>
                <p
                  className="text-[oklch(0.78_0.02_255)] text-lg mb-10 leading-relaxed"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {t("finalCta.subheading", { basePrice })}
                </p>

                <div className="flex justify-center">
                  <a
                    href={studioUrl}
                    onClick={() =>
                      captureEvent("cta_clicked", { placement: "final_cta" })
                    }
                    className="btn-coral inline-flex items-center justify-center rounded-xl px-8 py-4 text-base font-bold"
                  >
                    {t("finalCta.cta")}
                  </a>
                </div>
                <p
                  className="mt-5 text-xs text-[oklch(0.68_0.02_255)]"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  {t("finalCta.footnotePrefix")}{" "}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="underline hover:text-[oklch(0.88_0.15_85)] transition-colors"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                </p>
              </RevealSection>
            </div>
          </div>
        </section>
      </main>

      {/* ── FOOTER ── */}
      <footer
        className="py-10 border-t border-[oklch(0.9_0.01_80)]"
        style={{ background: "oklch(0.99 0.005 80)" }}
      >
        <div className="container space-y-6">
          <div
            className="flex flex-wrap items-center justify-center md:justify-between gap-x-5 gap-y-2 pb-6 border-b border-[oklch(0.9_0.01_80)] text-xs text-[oklch(0.45_0.02_255)]"
            style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
          >
            <span
              className="font-bold uppercase tracking-wider text-[oklch(0.22_0.04_255)]"
              style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
            >
              {seoUi.footerGuidesHeading}
            </span>
            <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-5 gap-y-1.5">
              {seoGuideLinks.map(guide => (
                <Link
                  key={guide.slug}
                  href={guide.path}
                  className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
                >
                  {guide.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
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
        </div>
      </footer>
    </div>
  );
}
