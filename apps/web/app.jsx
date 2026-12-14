import React, { useEffect, useRef } from "react";
import {
  ClerkProvider,
  RedirectToSignIn,
  SignIn,
  SignUp,
  useAuth,
  useUser,
} from "@clerk/react";
import { frFR } from "@clerk/localizations";
import { useTranslation } from "react-i18next";
import "./i18n/index.js";
import { getActiveLocale } from "./i18n/index.js";
import "./tokens.css";
import { BooksPage } from "./books-page.jsx";
import { BookDetailsPage } from "./pages/book-details-page.jsx";
import { PhotoSelectionPage } from "./pages/photo-selection-page.jsx";
import { OrderPagesPage } from "./pages/order-pages-page.jsx";
import { ProcessingPage } from "./pages/processing-page.jsx";
import { PageReviewPage } from "./pages/page-review-page.jsx";
import { BookPreviewPage } from "./pages/book-preview-page.jsx";
import { BookResumePage } from "./pages/book-resume-page.jsx";
import { AdminCostsPage } from "./pages/admin-costs-page.jsx";
import { AdminBookLimitsPage } from "./pages/admin-book-limits-page.jsx";
import { AuthLayout, clerkAppearance } from "./auth-layout.jsx";
import { createClerkRouterNavigators } from "./clerk-navigation.js";
import { resolveTitleFromMatches } from "./page-title.js";
import {
  capturePageview,
  extractClerkPersonProperties,
  identifyUser,
  initAnalytics,
  resetAnalytics,
} from "./analytics.js";
import { CookieConsentBanner } from "./cookie-consent-banner.jsx";
import { trackMetaPageView } from "./meta-pixel.js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Outlet,
  redirect,
  useLocation,
  useMatches,
} from "@tanstack/react-router";
import { createRoot } from "react-dom/client";

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

if (!PUBLISHABLE_KEY) {
  throw new Error(
    "Missing VITE_CLERK_PUBLISHABLE_KEY. Copy .env.example to .env and add your key."
  );
}

function RootLayout() {
  const { t, i18n } = useTranslation();
  const matches = useMatches();
  const location = useLocation();
  const { isLoaded, isSignedIn, user } = useUser();
  const wasSignedInRef = useRef(false);
  const personProps = extractClerkPersonProperties(user);
  const personEmail = personProps?.email;
  const personName = personProps?.name;

  useEffect(() => {
    document.title = resolveTitleFromMatches(matches, t);
  }, [matches, i18n.language, t]);

  useEffect(() => {
    const url = new URL(location.href, window.location.origin);
    capturePageview(url.toString());

    const pathname = url.pathname;
    if (
      pathname === "/sign-in" ||
      pathname.startsWith("/sign-in/") ||
      pathname === "/sign-up" ||
      pathname.startsWith("/sign-up/")
    ) {
      return;
    }

    const dedupeUrl = new URL(url.toString());
    dedupeUrl.searchParams.delete("checkout");
    dedupeUrl.searchParams.delete("orderId");
    trackMetaPageView(dedupeUrl.toString());
  }, [location.href]);

  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn && user?.id) {
      identifyUser(user.id, { email: personEmail, name: personName });
      wasSignedInRef.current = true;
    } else if (wasSignedInRef.current) {
      resetAnalytics();
      wasSignedInRef.current = false;
    }
  }, [isLoaded, isSignedIn, user?.id, personEmail, personName]);

  return (
    <>
      <Outlet />
      <CookieConsentBanner />
    </>
  );
}

function AuthedLayout() {
  const { isSignedIn, isLoaded } = useAuth();
  if (!isLoaded) return null;
  if (!isSignedIn) return <RedirectToSignIn />;
  return <Outlet />;
}

const rootRoute = createRootRoute({
  component: RootLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/books" });
  },
});

function SignInPage() {
  const { t } = useTranslation();
  return (
    <AuthLayout
      kicker={t("auth.signIn.kicker")}
      heading={t("auth.signIn.heading")}
      intro={t("auth.signIn.intro")}
      toggleText={t("auth.signIn.toggleText")}
      toggleHref="/sign-up"
      toggleLinkText={t("auth.signIn.toggleLinkText")}
    >
      <SignIn
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/books"
        appearance={clerkAppearance}
      />
    </AuthLayout>
  );
}

function SignUpPage() {
  const { t } = useTranslation();
  return (
    <AuthLayout
      kicker={t("auth.signUp.kicker")}
      heading={t("auth.signUp.heading")}
      intro={t("auth.signUp.intro")}
      toggleText={t("auth.signUp.toggleText")}
      toggleHref="/sign-in"
      toggleLinkText={t("auth.signUp.toggleLinkText")}
    >
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/books"
        appearance={clerkAppearance}
      />
    </AuthLayout>
  );
}

const signInLayout = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  staticData: { titleKey: "pageTitles.signIn", title: "Sign in" },
  component: SignInPage,
});

const signInSubRoute = createRoute({
  getParentRoute: () => signInLayout,
  path: "$",
});

const signUpLayout = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-up",
  staticData: { titleKey: "pageTitles.signUp", title: "Sign up" },
  component: SignUpPage,
});

const signUpSubRoute = createRoute({
  getParentRoute: () => signUpLayout,
  path: "$",
});

const authedLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: "authed",
  component: AuthedLayout,
});

const booksRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books",
  staticData: { titleKey: "pageTitles.books", title: "Your bookshelf" },
  component: BooksPage,
});

// ── Book creation wizard ───────────────────────────────────────────────

/** /books/new → redirect to /books/new/details */
const booksNewRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new",
  beforeLoad: () => {
    throw redirect({ to: "/books/new/details" });
  },
});

const bookDetailsRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/details",
  staticData: { titleKey: "pageTitles.bookDetails", title: "Book details" },
  component: BookDetailsPage,
});

const bookPhotosRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/photos",
  staticData: { titleKey: "pageTitles.photoSelection", title: "Choose photos" },
  component: PhotoSelectionPage,
});

const bookOrderRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/order",
  staticData: { titleKey: "pageTitles.orderPages", title: "Order pages" },
  component: OrderPagesPage,
});

const bookCreatingRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/creating",
  staticData: {
    titleKey: "pageTitles.processing",
    title: "Creating your book",
  },
  component: ProcessingPage,
});

const pageReviewRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/pages",
  staticData: { titleKey: "pageTitles.pageReview", title: "Review pages" },
  component: PageReviewPage,
});

const bookPreviewRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/preview",
  staticData: { titleKey: "pageTitles.bookPreview", title: "Book preview" },
  component: BookPreviewPage,
});

const bookResumeRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/$bookId",
  staticData: { titleKey: "pageTitles.bookResume", title: "Opening book" },
  component: BookResumePage,
});

const adminCostsRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/admin",
  staticData: { title: "Admin" },
  component: AdminCostsPage,
});

const adminBookLimitsRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/admin/book-limits",
  component: AdminBookLimitsPage,
});

// ── Router ─────────────────────────────────────────────────────────────

const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    signInLayout.addChildren([signInSubRoute]),
    signUpLayout.addChildren([signUpSubRoute]),
    authedLayout.addChildren([
      booksRoute,
      booksNewRoute,
      bookDetailsRoute,
      bookPhotosRoute,
      bookOrderRoute,
      bookCreatingRoute,
      pageReviewRoute,
      bookPreviewRoute,
      bookResumeRoute,
      adminCostsRoute,
      adminBookLimitsRoute,
    ]),
  ]),
});

const { routerPush: clerkRouterPush, routerReplace: clerkRouterReplace } =
  createClerkRouterNavigators(router);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 1000 * 60 * 5 },
  },
});

initAnalytics();

function AppRoot() {
  useTranslation();
  const locale = getActiveLocale();

  return (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      localization={locale === "fr" ? frFR : undefined}
      routerPush={clerkRouterPush}
      routerReplace={clerkRouterReplace}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignInUrl="/books"
      afterSignUpUrl="/books"
    >
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ClerkProvider>
  );
}

createRoot(document.getElementById("root")).render(<AppRoot />);
