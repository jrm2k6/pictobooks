import { createMetaPixel } from "@pictobook/shared/meta-pixel";

const defaultMetaPixel = createMetaPixel({
  env: import.meta.env ?? {},
});

export const syncMetaPixelConsent = defaultMetaPixel.syncConsent;
export const trackMetaPageView = defaultMetaPixel.trackPageView;
export const trackMetaInitiateCheckout = defaultMetaPixel.trackInitiateCheckout;
export const trackMetaPurchase = defaultMetaPixel.trackPurchase;
