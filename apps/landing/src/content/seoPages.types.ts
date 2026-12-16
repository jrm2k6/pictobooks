import type { Locale } from "@pictobook/shared/i18n";

export type SeoPageSlug =
  | "photo-to-coloring-page"
  | "personalized-coloring-book"
  | "coloring-book-for-toddlers"
  | "coloring-book-for-kids"
  | "personalized-gift-for-grandparents"
  | "screen-free-travel-activity-kids";

export const SEO_PAGE_SLUGS: readonly SeoPageSlug[] = [
  "photo-to-coloring-page",
  "personalized-coloring-book",
  "coloring-book-for-toddlers",
  "coloring-book-for-kids",
  "personalized-gift-for-grandparents",
  "screen-free-travel-activity-kids",
] as const;

export type SeoPageRouteMeta = {
  slug: SeoPageSlug;
  paths: Record<Locale, string>;
  heroImage: string;
  heroImageWidth: number;
  heroImageHeight: number;
  ogImage: string;
  showGiftCta?: boolean;
};

export const SEO_PAGE_META: Record<SeoPageSlug, SeoPageRouteMeta> = {
  "photo-to-coloring-page": {
    slug: "photo-to-coloring-page",
    paths: {
      en: "/photo-to-coloring-page",
      fr: "/fr/transformer-photo-en-coloriage",
    },
    heroImage: "/images/hero_main.optimized.webp",
    heroImageWidth: 1200,
    heroImageHeight: 670,
    ogImage: "/images/hero_main.png",
  },
  "personalized-coloring-book": {
    slug: "personalized-coloring-book",
    paths: {
      en: "/personalized-coloring-book",
      fr: "/fr/livre-de-coloriage-personnalise",
    },
    heroImage: "/images/feature_book.optimized.webp",
    heroImageWidth: 800,
    heroImageHeight: 800,
    ogImage: "/images/feature_book.png",
  },
  "coloring-book-for-toddlers": {
    slug: "coloring-book-for-toddlers",
    paths: {
      en: "/coloring-book-for-toddlers",
      fr: "/fr/coloriage-personnalise-maternelle",
    },
    heroImage: "/images/feature_ages.optimized.webp",
    heroImageWidth: 800,
    heroImageHeight: 800,
    ogImage: "/images/feature_ages.png",
  },
  "coloring-book-for-kids": {
    slug: "coloring-book-for-kids",
    paths: {
      en: "/coloring-book-for-kids",
      fr: "/fr/coloriage-personnalise-enfant",
    },
    heroImage: "/images/feature_ages.optimized.webp",
    heroImageWidth: 800,
    heroImageHeight: 800,
    ogImage: "/images/feature_ages.png",
  },
  "personalized-gift-for-grandparents": {
    slug: "personalized-gift-for-grandparents",
    paths: {
      en: "/personalized-gift-for-grandparents",
      fr: "/fr/cadeau-personnalise-grands-parents",
    },
    heroImage: "/images/hero_main.optimized.webp",
    heroImageWidth: 1200,
    heroImageHeight: 670,
    ogImage: "/images/hero_main.png",
    showGiftCta: true,
  },
  "screen-free-travel-activity-kids": {
    slug: "screen-free-travel-activity-kids",
    paths: {
      en: "/screen-free-travel-activity-kids",
      fr: "/fr/activite-sans-ecran-voyage-enfant",
    },
    heroImage: "/images/feature_upload.optimized.webp",
    heroImageWidth: 800,
    heroImageHeight: 800,
    ogImage: "/images/feature_upload.png",
  },
};

export type SeoPageHighlight = {
  icon: string;
  title: string;
  body: string;
};

export type SeoPageStep = {
  num: "01" | "02" | "03";
  title: string;
  body: string;
};

export type SeoPageTip = {
  title: string;
  detail: string;
};

export type SeoPageFaqItem = {
  question: string;
  answer: string;
};

export type SeoPageContent = {
  navLabel: string;
  navSummary: string;
  breadcrumbLabel: string;
  seoTitle: string;
  seoDescription: string;
  productName: string;
  productDescription: string;
  hero: {
    eyebrow: string;
    h1Line1: string;
    h1Accent: string;
    lead: string;
    primaryCta: string;
    secondaryGiftCta?: string;
    footnote: string;
    imageAlt: string;
    floatingTopLabel: string;
    floatingTopValue: string;
    floatingBottomLabel: string;
    floatingBottomValue: string;
  };
  highlights: {
    eyebrow: string;
    heading: string;
    items: readonly SeoPageHighlight[];
  };
  howItWorks: {
    eyebrow: string;
    heading: string;
    subheading: string;
    steps: readonly [SeoPageStep, SeoPageStep, SeoPageStep];
  };
  tips: {
    eyebrow: string;
    heading: string;
    intro: string;
    items: readonly SeoPageTip[];
  };
  faq: {
    eyebrow: string;
    heading: string;
    items: readonly SeoPageFaqItem[];
  };
  finalCta: {
    eyebrow: string;
    heading: string;
    body: string;
    primaryCta: string;
    secondaryGiftCta?: string;
    footnote: string;
  };
};

export type SeoPageUiLabels = {
  homeBreadcrumb: string;
  backToHome: string;
  relatedHeading: string;
  relatedSubheading: string;
  relatedHomeTitle: string;
  relatedHomeSummary: string;
  footerGuidesHeading: string;
  questionsPrefix: string;
};
