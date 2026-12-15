import {
  createMetaPixel,
  type MetaPixelEnv,
} from "@pictobook/shared/meta-pixel";

const defaultMetaPixel = createMetaPixel({
  env: import.meta.env as MetaPixelEnv,
});

export const syncMetaPixelConsent = defaultMetaPixel.syncConsent;
export const trackMetaPageView = defaultMetaPixel.trackPageView;
