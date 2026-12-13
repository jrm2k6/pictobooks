/*
 * Pictobook Landing Page — Home
 * Design: Playful Craft Studio
 * Palette: Coral (#FF6B47) + Navy (#1A2332) + Gold (#FFD166) + Off-white (#FAFAF8)
 * Typography: Fraunces (display) + Plus Jakarta Sans (body)
 * Layout: Asymmetric, grid-breaking, oversized type, organic blob shapes
 */

import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import Seo from "@/components/Seo";
import { captureEvent } from "@/lib/analytics";

const STUDIO_URL = "https://studio.pictobook.app";
const SUPPORT_EMAIL = "support@pictobook.app";

const HERO_IMAGE = "/images/hero_main.optimized.webp";
const FEATURE_UPLOAD = "/images/feature_upload.optimized.webp";
const FEATURE_BOOK = "/images/feature_book.optimized.webp";
const FEATURE_AGES = "/images/feature_ages.optimized.webp";
const LOGO_IMAGE = "/images/pictobook-logo.optimized.webp";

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
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Pictobook",
      url: "https://pictobook.app/",
      logo: "https://pictobook.app/images/pictobook-logo.optimized.webp",
      email: SUPPORT_EMAIL,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Pictobook",
      url: "https://pictobook.app/",
      description:
        "Turn 5–30 family photos into a printable US Letter PDF coloring book for kids ages 3 to 11. Preview your first 5 pages free, starting at $4.99.",
    },
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Pictobook Printable PDF Coloring Book",
      description:
        'Personalized US Letter (8.5×11") printable PDF coloring book with custom cover, dedication note, and 5–30 coloring pages from your family photos.',
      brand: {
        "@type": "Brand",
        name: "Pictobook",
      },
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "USD",
        lowPrice: "4.99",
        highPrice: "23.74",
        availability: "https://schema.org/InStock",
        url: STUDIO_URL,
      },
    },
  ];

  const pricingExamples = [
    { pages: "5 pages", price: "$4.99", note: "Base book" },
    { pages: "10 pages", price: "$8.74", note: "Great stocking stuffer" },
    { pages: "15 pages", price: "$12.49", note: "Most popular gift" },
    { pages: "20 pages", price: "$16.24", note: "Big holiday keepsake" },
    { pages: "30 pages", price: "$23.74", note: "Full family edition" },
  ];

  return (
    <div
      className="min-h-screen overflow-x-hidden"
      style={{ background: "oklch(0.99 0.005 80)" }}
    >
      <Seo
        title="Printable Personalized Coloring Books from Your Photos"
        description="Turn 5–30 family photos into a printable US Letter PDF coloring book for kids ages 3–11. Preview your first 5 pages free. Starting at $4.99 — instant download, print at home or any local print shop."
        path="/"
        image="/images/hero_main.png"
        jsonLd={schema}
      />

      {/* ── NAV ── */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b border-[oklch(0.9_0.01_80)/60]"
        style={{ background: "oklch(0.99 0.005 80 / 0.9)" }}
      >
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center gap-2">
            <img
              src={LOGO_IMAGE}
              alt="Pictobook logo"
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
              Pictobook
            </span>
          </div>

          <div className="flex items-center gap-6">
            <div
              className="hidden sm:flex items-center gap-5 text-sm font-semibold text-[oklch(0.35_0.03_255)]"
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
                How It Works
              </a>
              <a
                href="#pricing"
                className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
                onClick={e => {
                  e.preventDefault();
                  scrollToSection("pricing");
                }}
              >
                Pricing
              </a>
            </div>
            <a
              href={STUDIO_URL}
              onClick={() => captureEvent("cta_clicked", { placement: "nav" })}
              className="btn-coral rounded-full px-5 py-2 text-sm font-bold"
            >
              Create Your Book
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
                  Holiday Edition · Instant Printable PDF
                </div>

                <h1
                  className="text-5xl sm:text-6xl lg:text-7xl font-black leading-[1.05] tracking-tight mb-6"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  Turn Your
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  >
                    Family Photos
                  </span>
                  Into Coloring Books
                </h1>

                <p
                  className="text-lg text-[oklch(0.42_0.02_255)] leading-relaxed mb-8 max-w-lg"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  Upload 5–30 photos of your kids, pets, and favorite memories.
                  Add a custom cover and dedication note, preview your first{" "}
                  <strong className="font-semibold text-[oklch(0.22_0.04_255)]">
                    5 pages free
                  </strong>
                  , and download a print-ready US Letter PDF to print at home or
                  any local print shop.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={STUDIO_URL}
                    onClick={() =>
                      captureEvent("cta_clicked", { placement: "hero" })
                    }
                    className="btn-coral inline-flex items-center justify-center rounded-xl px-7 py-3.5 text-base font-bold shadow-sm"
                  >
                    Start Your Free 5-Page Preview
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
                    See Pricing
                  </a>
                </div>

                <p
                  className="mt-3.5 text-xs text-[oklch(0.45_0.02_255)]"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  Printable US Letter PDF starting at $4.99 (5 pages) +
                  $0.75/extra page · One-time payment · No subscription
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
                      5 Free
                    </div>
                    <div className="text-xs text-[oklch(0.5_0.02_255)] font-medium mt-0.5">
                      Preview pages first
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
                      5–30
                    </div>
                    <div className="text-xs text-[oklch(0.5_0.02_255)] font-medium mt-0.5">
                      Pages per book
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
                      $4.99+
                    </div>
                    <div className="text-xs text-[oklch(0.5_0.02_255)] font-medium mt-0.5">
                      Instant US Letter PDF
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
                    alt="Family photo transformed into a personalized coloring page"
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
                      Instant Download
                    </div>
                    <div className="text-sm font-bold">
                      Print at Home or Local Shop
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
                      Ages 3–11
                    </div>
                    <div className="text-sm font-bold">Difficulty Scaling</div>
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
                  How It Works
                </div>
                <h2
                  className="text-4xl sm:text-5xl font-black text-white leading-tight"
                  style={{ fontFamily: "Fraunces, serif" }}
                >
                  As easy as 1, 2, 3
                </h2>
                <p
                  className="mt-4 text-[oklch(0.75_0.02_255)] max-w-lg mx-auto text-base"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  From family photos to a print-ready holiday gift in minutes —
                  no design skills or shipping deadlines required.
                </p>
              </div>
            </RevealSection>

            <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
              {[
                {
                  num: "01",
                  title: "Upload 5–30 Photos",
                  desc: "Pick photos of your family, pets, home, or holiday adventures. Personalize your book with a custom cover title and a dedication note.",
                  image: FEATURE_UPLOAD,
                  delay: 0,
                },
                {
                  num: "02",
                  title: "Preview 5 Pages Free",
                  desc: "Choose your child's age level (Preschool 3–6 or Elementary 7–11) and generate your first 5 coloring pages free so you can approve the style before paying.",
                  image: FEATURE_AGES,
                  delay: 100,
                },
                {
                  num: "03",
                  title: "Download & Print",
                  desc: 'Unlock your complete US Letter (8.5×11") PDF instantly. Print at home or take it to any local print shop for a thoughtful last-minute gift.',
                  image: FEATURE_BOOK,
                  delay: 200,
                },
              ].map(step => (
                <RevealSection key={step.num} delay={step.delay}>
                  <div
                    className="step-card rounded-2xl overflow-hidden transition-transform duration-300 h-full"
                    style={{ background: "oklch(0.28 0.04 255)" }}
                  >
                    <div className="aspect-square overflow-hidden">
                      <img
                        src={step.image}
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
                  What's Inside Every Book
                </div>
                <h2
                  className="text-4xl sm:text-5xl font-black leading-tight"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  A coloring book as unique
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  >
                    as your child
                  </span>
                </h2>
              </div>
            </RevealSection>

            <div className="grid md:grid-cols-2 gap-6">
              {[
                {
                  icon: "📸",
                  title: "Personalized Cover, Dedication & 5–30 Pages",
                  desc: "Every PDF includes a custom cover page, a personal dedication note, and 5 to 30 coloring pages featuring the people, pets, and places your child loves most.",
                  bg: "oklch(0.95 0.04 35)",
                  delay: 0,
                },
                {
                  icon: "🎯",
                  title: "Age-Appropriate Detail",
                  desc: "Big, simple shapes and bold outlines for Preschool (ages 3–6), or richer storybook detail and scenery for Elementary (ages 7–11). The same photo produces a different page for each age group.",
                  bg: "oklch(0.96 0.06 85)",
                  delay: 100,
                },
                {
                  icon: "📄",
                  title: "Print-Ready US Letter PDF",
                  desc: "Instant high-resolution 8.5×11 inch PDF download. Print on your home printer or drop it off at any local print shop — zero shipping delays for last-minute holiday gifting.",
                  bg: "oklch(0.96 0.06 85)",
                  delay: 200,
                },
                {
                  icon: "🎁",
                  title: "Preview 5 Pages Free Before Paying",
                  desc: "See your actual family photos transformed into coloring pages before you buy. Approve every page, then unlock the full printable book with a single one-time payment.",
                  bg: "oklch(0.95 0.04 35)",
                  delay: 300,
                },
              ].map(feature => (
                <RevealSection key={feature.title} delay={feature.delay}>
                  <div
                    className="rounded-2xl p-8 h-full hover:shadow-lg transition-shadow duration-300"
                    style={{ background: feature.bg }}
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
                  One photo. Two age levels.
                </h2>
                <p
                  className="text-[oklch(0.4_0.02_255)] text-base"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  The same photo produces a completely different coloring page
                  depending on your child's age — automatically.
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
                        Age Group
                      </th>
                      <th
                        className="px-6 py-4 text-left text-white text-sm font-bold"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        Output Style
                      </th>
                      <th
                        className="px-6 py-4 text-left text-white text-sm font-bold"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        Best For
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      {
                        age: "Preschool (Ages 3–6)",
                        style: "Big, simple shapes and bold outlines",
                        best: "Preschoolers (made for crayons)",
                        color: "oklch(0.95 0.04 35)",
                      },
                      {
                        age: "Elementary (Ages 7–11)",
                        style: "Richer storybook detail and scenery",
                        best: "Elementary kids (made for colored pencils)",
                        color: "white",
                      },
                    ].map(row => (
                      <tr key={row.age} style={{ background: row.color }}>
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
                  Simple One-Time Pricing
                </div>
                <h2
                  className="text-4xl sm:text-5xl font-black leading-tight mb-4"
                  style={{
                    fontFamily: "Fraunces, serif",
                    color: "oklch(0.22 0.04 255)",
                  }}
                >
                  Preview 5 pages free.
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.65 0.18 30)" }}
                  >
                    Pay only when you love it.
                  </span>
                </h2>
                <p
                  className="text-[oklch(0.42_0.02_255)] text-base"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  No subscriptions, no hidden fees, and no waiting for shipping.
                  Build a 5 to 30 page printable US Letter PDF coloring book in
                  minutes.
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
                      Printable US Letter PDF (8.5×11&quot;)
                    </div>

                    <div className="flex items-baseline gap-2 mb-2">
                      <span
                        className="text-5xl sm:text-6xl font-black tracking-tight"
                        style={{
                          fontFamily: "Fraunces, serif",
                          color: "oklch(0.22 0.04 255)",
                        }}
                      >
                        $4.99
                      </span>
                      <span
                        className="text-sm font-semibold text-[oklch(0.45_0.02_255)]"
                        style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                      >
                        for 5 pages
                      </span>
                    </div>
                    <p
                      className="text-sm font-semibold mb-6"
                      style={{
                        fontFamily: "Plus Jakarta Sans, sans-serif",
                        color: "oklch(0.65 0.18 30)",
                      }}
                    >
                      + $0.75 per extra page (up to 30 pages · $23.74 max)
                    </p>

                    <ul
                      className="space-y-3 text-sm text-[oklch(0.35_0.03_255)] mb-8"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      {[
                        "First 5 coloring pages generated free to preview before paying",
                        "Custom cover page & personal dedication note included",
                        '5 to 30 approved, high-resolution US Letter (8.5×11") pages',
                        "Instant PDF download — print at home or any local print shop",
                        "One-time payment, never a subscription",
                      ].map(item => (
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
                      href={STUDIO_URL}
                      onClick={() =>
                        captureEvent("cta_clicked", { placement: "pricing" })
                      }
                      className="btn-coral w-full inline-flex items-center justify-center rounded-xl px-6 py-4 text-base font-bold"
                    >
                      Create Your Coloring Book
                    </a>
                    <p
                      className="mt-3 text-center text-xs text-[oklch(0.5_0.02_255)]"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      No credit card needed to preview your first 5 pages.
                    </p>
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
                      Pick your exact length
                    </h3>
                    <p
                      className="text-xs text-[oklch(0.42_0.02_255)] mb-6 leading-relaxed"
                      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                    >
                      Every book starts at 5 pages for $4.99. Add any number of
                      extra pages up to 30 at $0.75 each.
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
                    <strong>Private by design:</strong> Your family photos are
                    stored privately and used solely to create your book — never
                    shared publicly or used to train public AI models.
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
                  Ready in Minutes · Great Last-Minute Gift
                </div>
                <h2
                  className="text-4xl sm:text-5xl lg:text-6xl font-black text-white leading-tight mb-6"
                  style={{ fontFamily: "Fraunces, serif" }}
                >
                  Make a Gift They'll
                  <span
                    className="block italic"
                    style={{ color: "oklch(0.88 0.15 85)" }}
                  >
                    Color All Winter
                  </span>
                </h2>
                <p
                  className="text-[oklch(0.78_0.02_255)] text-lg mb-10 leading-relaxed"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  Preview your first 5 pages free, customize your cover and
                  dedication note, and download a print-ready US Letter PDF
                  starting at $4.99. Print at home or any local print shop
                  today.
                </p>

                <div className="flex justify-center">
                  <a
                    href={STUDIO_URL}
                    onClick={() =>
                      captureEvent("cta_clicked", { placement: "final_cta" })
                    }
                    className="btn-coral inline-flex items-center justify-center rounded-xl px-8 py-4 text-base font-bold"
                  >
                    Start Your Free 5-Page Preview
                  </a>
                </div>
                <p
                  className="mt-5 text-xs text-[oklch(0.68_0.02_255)]"
                  style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
                >
                  One-time payment · No subscription · Questions?{" "}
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
        <div className="container flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <img
              src={LOGO_IMAGE}
              alt="Pictobook logo"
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
              Pictobook
            </span>
          </div>

          <div
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[oklch(0.45_0.02_255)]"
            style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
          >
            <span>© 2026 Pictobook. All rights reserved.</span>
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
              href="/legal/privacy-policy"
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/legal/terms-of-service"
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              Terms of Service
            </Link>
            <Link
              href="/legal/refunds"
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              Refund Policy
            </Link>
            <Link
              href="/legal/cookies"
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              Cookie Policy
            </Link>
            <Link
              href="/legal/dmca"
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              DMCA
            </Link>
            <Link
              href="/legal/acceptable-use"
              className="hover:text-[oklch(0.65_0.18_30)] transition-colors"
            >
              Acceptable Use
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
