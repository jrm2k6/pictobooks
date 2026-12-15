import React, { useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { WizardShell } from "./wizard-shell.jsx";
import { useCreateBook } from "../hooks/use-create-book.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import { formatApiError } from "../alpha-limits.js";
import { formatBookPrice } from "../pricing.js";
import {
  DEFAULT_STYLE_PACK_VERSION,
  getStylePackOptions,
} from "../style-packs.js";
import { getActiveLocale } from "../i18n/index.js";
import { captureEvent } from "../analytics.js";
import styles from "./book-details-page.module.css";

/**
 * Step 1 of 4 — Book details.
 * Collects childName and title; on submit calls createBook
 * and navigates to /books/new/photos?bookId=<id>.
 */
export function BookDetailsPage() {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const stylePackOptions = getStylePackOptions(t);
  const navigate = useNavigate();
  const { voucherId } = useSearch({ strict: false });
  const { mutateAsync: createBook, isPending, error } = useCreateBook();
  const {
    minPhotosPerRun: minPhotos,
    maxPhotosPerRun: maxPhotos,
    previewPageCount,
    basePriceCents,
    extraPageCents,
  } = usePipelineConfig();

  const [form, setForm] = useState({
    childName: "",
    title: "",
    stylePackVersion: DEFAULT_STYLE_PACK_VERSION,
  });

  function update(patch) {
    setForm(prev => ({ ...prev, ...patch }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const { bookId } = await createBook({
        title: form.title || undefined,
        childName: form.childName || undefined,
      });
      captureEvent("book_created", {
        bookId,
        stylePackVersion: form.stylePackVersion,
        hasChildName: Boolean(form.childName.trim()),
        hasTitle: Boolean(form.title.trim()),
      });
      navigate({
        to: "/books/new/photos",
        search: {
          bookId,
          stylePackVersion: form.stylePackVersion,
          ...(voucherId ? { voucherId } : {}),
        },
      });
    } catch {
      // Surfaced via mutation error state
    }
  }

  return (
    <WizardShell step={1}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("bookDetails.eyebrow")}</span>
        <h1 className={styles.heading}>{t("bookDetails.heading")}</h1>
        <p className={styles.lead}>{t("bookDetails.lead")}</p>
      </header>

      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.field}>
          <label htmlFor="child-name" className={styles.label}>
            {t("bookDetails.childNameLabel")}
          </label>
          <input
            id="child-name"
            type="text"
            autoComplete="given-name"
            className={styles.input}
            value={form.childName}
            onChange={e => update({ childName: e.target.value })}
            placeholder={t("bookDetails.childNamePlaceholder")}
          />
          <span className={styles.hint}>{t("bookDetails.childNameHint")}</span>
        </div>

        <div className={styles.field}>
          <label htmlFor="book-title" className={styles.label}>
            {t("bookDetails.bookTitleLabel")}
          </label>
          <input
            id="book-title"
            type="text"
            className={styles.input}
            value={form.title}
            onChange={e => update({ title: e.target.value })}
            placeholder={t("bookDetails.bookTitlePlaceholder")}
          />
          <span className={styles.hint}>{t("bookDetails.bookTitleHint")}</span>
        </div>

        <fieldset className={styles.styleFieldset}>
          <legend className={`${styles.label} ${styles.styleLegend}`}>
            {t("bookDetails.styleLegend")}
          </legend>
          <div className={styles.styleGrid}>
            {stylePackOptions.map(option => {
              const selected = form.stylePackVersion === option.version;
              return (
                <label
                  key={option.version}
                  className={`${styles.styleCard} ${selected ? styles.styleCardSelected : ""}`}
                >
                  <input
                    type="radio"
                    name="stylePackVersion"
                    value={option.version}
                    checked={selected}
                    onChange={() =>
                      update({ stylePackVersion: option.version })
                    }
                    className={styles.styleRadio}
                  />
                  <span className={styles.styleCardHeader}>
                    <span className={styles.styleCardTitle}>
                      {option.label}
                    </span>
                    <span className={styles.styleCardBadge}>
                      {option.ageRange}
                    </span>
                  </span>
                  <span className={styles.styleCardDesc}>
                    {option.description}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {error && (
          <p className={styles.errorMsg} role="alert">
            {formatApiError(error, { t })}
            {error.code === "book_limit_reached" && (
              <>
                {" "}
                <Link to="/books" className={styles.errorLink}>
                  {t("bookDetails.goToMyBooks")}
                </Link>
              </>
            )}
          </p>
        )}

        <div className={styles.footer}>
          <span className={styles.footerNote}>
            {t("bookDetails.footerNote", {
              min: minPhotos,
              max: maxPhotos,
              preview: previewPageCount,
              basePrice: formatBookPrice(basePriceCents, locale),
              extraPrice: formatBookPrice(extraPageCents, locale),
            })}
          </span>
          <button type="submit" className={styles.ctaBtn} disabled={isPending}>
            {isPending ? t("bookDetails.creating") : t("bookDetails.submitCta")}
          </button>
        </div>
      </form>
    </WizardShell>
  );
}
