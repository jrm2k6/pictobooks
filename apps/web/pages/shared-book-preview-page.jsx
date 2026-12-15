import React, { useEffect, useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  getCoverTemplate,
  resolveCoverColorMode,
} from "@pictobook/shared/covers";
import { resolvePublicAssetUrl } from "../api-client.js";
import { useSharedBook } from "../hooks/use-shared-book.js";
import { PublicShell } from "../components/public-shell.jsx";
import {
  BackNotePreview,
  FrontCoverPreview,
} from "../components/book-preview-spreads.jsx";
import { getDefaultCoverTitle } from "./book-cover-note.js";
import styles from "./shared-book-preview-page.module.css";

export function SharedBookPreviewPage() {
  const { t } = useTranslation();
  const { shareToken } = useParams({ strict: false });
  const { data, isLoading, isError } = useSharedBook(shareToken);
  const [activePageIndex, setActivePageIndex] = useState(null);

  const pages = data?.pages ?? [];

  useEffect(() => {
    if (activePageIndex === null) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setActivePageIndex(null);
      } else if (e.key === "ArrowLeft") {
        setActivePageIndex(idx => (idx !== null && idx > 0 ? idx - 1 : idx));
      } else if (e.key === "ArrowRight") {
        setActivePageIndex(idx =>
          idx !== null && idx < pages.length - 1 ? idx + 1 : idx
        );
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePageIndex, pages.length]);

  if (isLoading) {
    return (
      <PublicShell>
        <div className={styles.statusCard} role="status">
          <p className={styles.statusBody}>{t("sharedPreview.loading")}</p>
        </div>
      </PublicShell>
    );
  }

  if (isError || !data) {
    return (
      <PublicShell>
        <div className={styles.statusCard} role="alert">
          <h1 className={styles.statusTitle}>
            {t("sharedPreview.notFoundTitle")}
          </h1>
          <p className={styles.statusBody}>{t("sharedPreview.notFoundBody")}</p>
        </div>
      </PublicShell>
    );
  }

  const template = getCoverTemplate(data.coverTemplate);
  const colorMode = resolveCoverColorMode(data.coverColorMode);
  const displayTitle = (data.title ?? "").trim() || getDefaultCoverTitle(t);
  const trimmedChild = (data.childName ?? "").trim();
  const hasDedication = Boolean(
    (data.dedicationNote ?? "").trim() || (data.dedicationFrom ?? "").trim()
  );
  const queuedPhotoCount = data.queuedPhotoCount ?? 0;
  const totalBookPages = pages.length + queuedPhotoCount;
  const activePage =
    activePageIndex !== null ? (pages[activePageIndex] ?? null) : null;

  return (
    <PublicShell>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("sharedPreview.eyebrow")}</span>
        <h1 className={styles.heading}>{displayTitle}</h1>
        {trimmedChild && (
          <p className={styles.subtitle}>
            {t("bookPreview.coverSubtitleForChild", { name: trimmedChild })}
          </p>
        )}
        <div className={styles.badgeRow}>
          {queuedPhotoCount > 0 ? (
            <span className={`${styles.badge} ${styles.badgePreview}`}>
              {t("sharedPreview.previewCountBadge", {
                shown: pages.length,
                total: totalBookPages,
              })}
            </span>
          ) : (
            <span className={styles.badge}>
              {t("sharedPreview.pageCountBadge", { count: pages.length })}
            </span>
          )}
          <span className={styles.badge}>
            {t("sharedPreview.readOnlyBadge")}
          </span>
        </div>
      </header>

      <section
        className={styles.coversSection}
        aria-label={t("bookPreview.coverSectionHeading")}
      >
        <div
          className={hasDedication ? styles.coversGrid : styles.coversSingle}
        >
          <FrontCoverPreview
            title={data.title}
            childName={data.childName}
            template={template}
            colorMode={colorMode}
          />
          {hasDedication && (
            <BackNotePreview
              childName={data.childName}
              dedicationNote={data.dedicationNote}
              dedicationFrom={data.dedicationFrom}
              template={template}
            />
          )}
        </div>
      </section>

      {pages.length > 0 && (
        <section
          className={styles.pagesSection}
          aria-labelledby="shared-pages-heading"
        >
          <h2 id="shared-pages-heading" className={styles.sectionHeading}>
            {t("sharedPreview.pagesHeading")}
          </h2>
          <div className={styles.pagesGrid}>
            {pages.map((page, index) => {
              const imgUrl = resolvePublicAssetUrl(
                page.thumbnailUrl || page.previewUrl
              );
              const pageNum = page.ordinal ?? index + 1;
              return (
                <button
                  key={`${pageNum}-${index}`}
                  type="button"
                  className={styles.pageCard}
                  onClick={() => setActivePageIndex(index)}
                  aria-label={t("sharedPreview.openPageAria", {
                    number: pageNum,
                  })}
                >
                  <div className={styles.pageSheet}>
                    {imgUrl && (
                      <img
                        src={imgUrl}
                        alt={t("bookPreview.reader.coloringArtworkAlt", {
                          number: pageNum,
                        })}
                        loading="lazy"
                        decoding="async"
                        className={styles.pageImg}
                      />
                    )}
                  </div>
                  <span className={styles.pageCaption}>
                    {t("common.pageNumber", { number: pageNum })}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {activePage && (
        <div
          className={styles.lightboxBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={t("common.pageNumber", {
            number: activePage.ordinal ?? activePageIndex + 1,
          })}
          onClick={e => {
            if (e.target === e.currentTarget) setActivePageIndex(null);
          }}
        >
          <div className={styles.lightboxDialog}>
            <div className={styles.lightboxHeader}>
              <span>
                {t("bookPreview.reader.pageOf", {
                  current: activePageIndex + 1,
                  total: pages.length,
                })}
              </span>
              <button
                type="button"
                className={styles.lightboxClose}
                aria-label={t("sharedPreview.closePreview")}
                onClick={() => setActivePageIndex(null)}
              >
                ×
              </button>
            </div>
            <div className={styles.lightboxBody}>
              <img
                src={resolvePublicAssetUrl(
                  activePage.previewUrl || activePage.thumbnailUrl
                )}
                alt={t("bookPreview.reader.coloringArtworkAlt", {
                  number: activePage.ordinal ?? activePageIndex + 1,
                })}
                className={styles.lightboxImg}
              />
            </div>
            <div className={styles.lightboxFooter}>
              <button
                type="button"
                className={styles.navBtn}
                disabled={activePageIndex === 0}
                onClick={() =>
                  setActivePageIndex(idx => (idx > 0 ? idx - 1 : idx))
                }
              >
                {t("bookPreview.reader.previousPage")}
              </button>
              <button
                type="button"
                className={styles.navBtn}
                disabled={activePageIndex >= pages.length - 1}
                onClick={() =>
                  setActivePageIndex(idx =>
                    idx < pages.length - 1 ? idx + 1 : idx
                  )
                }
              >
                {t("bookPreview.reader.nextPage")}
              </button>
            </div>
          </div>
        </div>
      )}
    </PublicShell>
  );
}
