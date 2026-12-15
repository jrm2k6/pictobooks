const common = {
  brand: "Pictobook",
  logoAlt: "Pictobook logo",
  nav: {
    howItWorks: "How It Works",
    pricing: "Pricing",
    giveAsGift: "Give as a Gift",
    createBook: "Create Your Book",
    languageSelector: "Language selector",
  },
  footer: {
    copyright: "© 2026 Pictobook. All rights reserved.",
    privacy: "Privacy Policy",
    terms: "Terms of Service",
    refunds: "Refund Policy",
    cookies: "Cookie Policy",
    cookieSettings: "Cookie Settings",
    dmca: "DMCA",
    acceptableUse: "Acceptable Use",
  },
  cookieBanner: {
    regionLabel: "Cookie preferences",
    title: "Your cookie choices",
    description:
      "Essential cookies keep Pictobook working, and our cookieless analytics stay privacy-friendly. Optional marketing cookies (Meta) help us measure ads and are only loaded if you accept.",
    policyLink: "Cookie Policy",
    accept: "Accept",
    decline: "Decline",
    close: "Close",
    statusGranted: "Current choice: optional marketing cookies enabled.",
    statusDenied: "Current choice: optional marketing cookies declined.",
  },
  notFound: {
    seoTitle: "Page Not Found",
    seoDescription: "The page you requested could not be found on Pictobook.",
    code: "404",
    heading: "Page Not Found",
    messageLine1: "Sorry, the page you are looking for doesn't exist.",
    messageLine2: "It may have been moved or deleted.",
    goHome: "Go Home",
  },
} as const;

export default common;
