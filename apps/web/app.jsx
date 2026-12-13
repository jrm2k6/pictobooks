import React, { useEffect, useRef } from "react";
import {
  ClerkProvider,
  RedirectToSignIn,
  SignIn,
  SignUp,
  useAuth,
} from "@clerk/react";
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
  identifyUser,
  initAnalytics,
  resetAnalytics,
} from "./analytics.js";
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
  const matches = useMatches();
  const location = useLocation();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const wasSignedInRef = useRef(false);

  useEffect(() => {
    document.title = resolveTitleFromMatches(matches);
  }, [matches]);

  useEffect(() => {
    const url = new URL(location.href, window.location.origin).toString();
    capturePageview(url);
  }, [location.href]);

  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn && userId) {
      identifyUser(userId);
      wasSignedInRef.current = true;
    } else if (wasSignedInRef.current) {
      resetAnalytics();
      wasSignedInRef.current = false;
    }
  }, [isLoaded, isSignedIn, userId]);

  return <Outlet />;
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

const signInLayout = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  staticData: { title: "Sign in" },
  component: () => (
    <AuthLayout
      kicker="Welcome back"
      heading="Your books are waiting."
      intro="Sign in to pick up where your family left off."
      toggleText="Don't have an account?"
      toggleHref="/sign-up"
      toggleLinkText="Sign up"
    >
      <SignIn
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/books"
        appearance={clerkAppearance}
      />
    </AuthLayout>
  ),
});

const signInSubRoute = createRoute({
  getParentRoute: () => signInLayout,
  path: "$",
});

const signUpLayout = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-up",
  staticData: { title: "Sign up" },
  component: () => (
    <AuthLayout
      kicker="Get started"
      heading="Make memories colorful."
      intro="Create your Pictobook account — it only takes a moment."
      toggleText="Already have an account?"
      toggleHref="/sign-in"
      toggleLinkText="Sign in"
    >
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/books"
        appearance={clerkAppearance}
      />
    </AuthLayout>
  ),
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
  staticData: { title: "Your bookshelf" },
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
  staticData: { title: "Book details" },
  component: BookDetailsPage,
});

const bookPhotosRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/photos",
  staticData: { title: "Choose photos" },
  component: PhotoSelectionPage,
});

const bookOrderRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/order",
  staticData: { title: "Order pages" },
  component: OrderPagesPage,
});

const bookCreatingRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/creating",
  staticData: { title: "Creating your book" },
  component: ProcessingPage,
});

const pageReviewRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/pages",
  staticData: { title: "Review pages" },
  component: PageReviewPage,
});

const bookPreviewRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/new/preview",
  staticData: { title: "Book preview" },
  component: BookPreviewPage,
});

const bookResumeRoute = createRoute({
  getParentRoute: () => authedLayout,
  path: "/books/$bookId",
  staticData: { title: "Opening book" },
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

createRoot(document.getElementById("root")).render(
  <ClerkProvider
    publishableKey={PUBLISHABLE_KEY}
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
