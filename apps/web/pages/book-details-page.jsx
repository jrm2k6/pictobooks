import React, { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { WizardShell } from "./wizard-shell.jsx";
import { useCreateBook } from "../hooks/use-create-book.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import { formatApiError } from "../alpha-limits.js";
import { formatUsd } from "../pricing.js";
import {
  DEFAULT_STYLE_PACK_VERSION,
  STYLE_PACK_OPTIONS,
} from "../style-packs.js";
import { captureEvent } from "../analytics.js";
import styles from "./book-details-page.module.css";

/**
 * Step 1 of 4 — Book details.
 * Collects childName and title; on submit calls createBook
 * and navigates to /books/new/photos?bookId=<id>.
 */
export function BookDetailsPage() {
  const navigate = useNavigate();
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
        search: { bookId, stylePackVersion: form.stylePackVersion },
      });
    } catch {
      // Surfaced via mutation error state
    }
  }

  return (
    <WizardShell step={1}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>
          First, tell us who this book is for
        </span>
        <h1 className={styles.heading}>Give this book a name.</h1>
        <p className={styles.lead}>
          We'll use these details to personalise the cover and choose the right
          level of detail. You can change them later.
        </p>
      </header>

      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.field}>
          <label htmlFor="child-name" className={styles.label}>
            Child's first name
          </label>
          <input
            id="child-name"
            type="text"
            autoComplete="given-name"
            className={styles.input}
            value={form.childName}
            onChange={e => update({ childName: e.target.value })}
            placeholder="e.g. Lily"
          />
          <span className={styles.hint}>
            This appears on the cover if you want it to.
          </span>
        </div>

        <div className={styles.field}>
          <label htmlFor="book-title" className={styles.label}>
            Book title
          </label>
          <input
            id="book-title"
            type="text"
            className={styles.input}
            value={form.title}
            onChange={e => update({ title: e.target.value })}
            placeholder="e.g. Our summer with Lily"
          />
          <span className={styles.hint}>
            You can edit the title before ordering.
          </span>
        </div>

        <fieldset className={styles.styleFieldset}>
          <legend className={`${styles.label} ${styles.styleLegend}`}>
            Coloring style
          </legend>
          <div className={styles.styleGrid}>
            {STYLE_PACK_OPTIONS.map(option => {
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
            {formatApiError(error)}
            {error.code === "book_limit_reached" && (
              <>
                {" "}
                <Link to="/books" className={styles.errorLink}>
                  Go to My Books →
                </Link>
              </>
            )}
          </p>
        )}

        <div className={styles.footer}>
          <span className={styles.footerNote}>
            Choose {minPhotos}–{maxPhotos} photos. We&apos;ll generate your
            first {previewPageCount} pages free to preview — then unlock from{" "}
            {formatUsd(basePriceCents)} (+ {formatUsd(extraPageCents)}/extra
            page).
          </span>
          <button type="submit" className={styles.ctaBtn} disabled={isPending}>
            {isPending ? "Creating…" : "Choose photos →"}
          </button>
        </div>
      </form>
    </WizardShell>
  );
}
