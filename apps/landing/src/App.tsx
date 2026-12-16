import { useEffect } from "react";
import { getLocaleFromPath } from "@pictobook/shared/i18n";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Router as WouterRouter, Switch, useLocation } from "wouter";
import CookieConsentBanner from "./components/CookieConsentBanner";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import i18n from "./i18n";
import { capturePageview } from "./lib/analytics";
import { trackMetaPageView } from "./lib/metaPixel";
import Home from "./pages/Home";
import SeoLandingPage from "./pages/SeoLandingPage";
import AcceptableUse from "./pages/legal/AcceptableUse";
import Cookies from "./pages/legal/Cookies";
import Dmca from "./pages/legal/Dmca";
import PrivacyPolicy from "./pages/legal/PrivacyPolicy";
import Refunds from "./pages/legal/Refunds";
import TermsOfService from "./pages/legal/TermsOfService";

function Router() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);

  useEffect(() => {
    if (i18n.language !== locale) {
      void i18n.changeLanguage(locale);
    }
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    capturePageview(window.location.href);
    trackMetaPageView(window.location.href);
  }, [location]);

  return (
    <Switch>
      {/* English routes */}
      <Route path={"/"} component={Home} />
      <Route path={"/photo-to-coloring-page"}>
        {() => <SeoLandingPage slug="photo-to-coloring-page" />}
      </Route>
      <Route path={"/personalized-coloring-book"}>
        {() => <SeoLandingPage slug="personalized-coloring-book" />}
      </Route>
      <Route path={"/coloring-book-for-toddlers"}>
        {() => <SeoLandingPage slug="coloring-book-for-toddlers" />}
      </Route>
      <Route path={"/coloring-book-for-kids"}>
        {() => <SeoLandingPage slug="coloring-book-for-kids" />}
      </Route>
      <Route path={"/personalized-gift-for-grandparents"}>
        {() => <SeoLandingPage slug="personalized-gift-for-grandparents" />}
      </Route>
      <Route path={"/screen-free-travel-activity-kids"}>
        {() => <SeoLandingPage slug="screen-free-travel-activity-kids" />}
      </Route>
      <Route path={"/legal/privacy-policy"} component={PrivacyPolicy} />
      <Route path={"/privacy"} component={PrivacyPolicy} />
      <Route path={"/legal/terms-of-service"} component={TermsOfService} />
      <Route path={"/terms"} component={TermsOfService} />
      <Route path={"/legal/cookies"} component={Cookies} />
      <Route path={"/legal/refunds"} component={Refunds} />
      <Route path={"/refund"} component={Refunds} />
      <Route path={"/legal/dmca"} component={Dmca} />
      <Route path={"/legal/acceptable-use"} component={AcceptableUse} />
      <Route path={"/404"} component={NotFound} />

      {/* French routes */}
      <Route path={"/fr"} component={Home} />
      <Route path={"/fr/"} component={Home} />
      <Route path={"/fr/transformer-photo-en-coloriage"}>
        {() => <SeoLandingPage slug="photo-to-coloring-page" />}
      </Route>
      <Route path={"/fr/livre-de-coloriage-personnalise"}>
        {() => <SeoLandingPage slug="personalized-coloring-book" />}
      </Route>
      <Route path={"/fr/coloriage-personnalise-maternelle"}>
        {() => <SeoLandingPage slug="coloring-book-for-toddlers" />}
      </Route>
      <Route path={"/fr/coloriage-personnalise-enfant"}>
        {() => <SeoLandingPage slug="coloring-book-for-kids" />}
      </Route>
      <Route path={"/fr/cadeau-personnalise-grands-parents"}>
        {() => <SeoLandingPage slug="personalized-gift-for-grandparents" />}
      </Route>
      <Route path={"/fr/activite-sans-ecran-voyage-enfant"}>
        {() => <SeoLandingPage slug="screen-free-travel-activity-kids" />}
      </Route>
      <Route path={"/fr/legal/privacy-policy"} component={PrivacyPolicy} />
      <Route path={"/fr/privacy"} component={PrivacyPolicy} />
      <Route path={"/fr/legal/terms-of-service"} component={TermsOfService} />
      <Route path={"/fr/terms"} component={TermsOfService} />
      <Route path={"/fr/legal/cookies"} component={Cookies} />
      <Route path={"/fr/legal/refunds"} component={Refunds} />
      <Route path={"/fr/refund"} component={Refunds} />
      <Route path={"/fr/legal/dmca"} component={Dmca} />
      <Route path={"/fr/legal/acceptable-use"} component={AcceptableUse} />
      <Route path={"/fr/404"} component={NotFound} />

      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

type AppProps = {
  ssrPath?: string;
};

function App({ ssrPath }: AppProps) {
  const content = (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
        // switchable
      >
        <TooltipProvider>
          <Toaster />
          <Router />
          <CookieConsentBanner />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );

  if (ssrPath !== undefined) {
    return <WouterRouter ssrPath={ssrPath}>{content}</WouterRouter>;
  }

  return content;
}

export default App;
