import React from "react";
import { Link } from "@tanstack/react-router";
import { AppShell } from "../app-shell.jsx";
import {
  useAdminBookLimits,
  useRemoveAdminBookLimit,
  useSetAdminBookLimit,
} from "../hooks/use-admin-book-limits.js";
import { formatShortDate } from "./admin-costs-format.js";
import { AdminNav } from "./admin-nav.jsx";
import styles from "./admin-book-limits-page.module.css";

const MAX_BOOKS_CEILING = 1000;

function formatLimitError(error) {
  if (!error) return null;
  if (error.code === "invalid_email") {
    return "Enter a valid email address.";
  }
  if (error.code === "invalid_max_books") {
    return `Enter a whole number between 1 and ${MAX_BOOKS_CEILING}.`;
  }
  if (error.code === "invalid_note") {
    return "Note must be 120 characters or fewer.";
  }
  if (error.code === "book_limit_not_found") {
    return "That override was already reset to the default.";
  }
  return error.message || "Could not update book limits.";
}

function formatDefaultLimit(defaultMaxBooksPerUser) {
  if (
    typeof defaultMaxBooksPerUser === "number" &&
    Number.isInteger(defaultMaxBooksPerUser) &&
    defaultMaxBooksPerUser > 0
  ) {
    return `${defaultMaxBooksPerUser} ${defaultMaxBooksPerUser === 1 ? "book" : "books"}`;
  }
  return "Unlimited";
}

function LimitsSkeleton() {
  return (
    <div className={styles.skeletonWrap} aria-busy="true">
      <div className={styles.kpiGrid}>
        {[0, 1, 2].map(i => (
          <div key={i} className={styles.skeletonCard} />
        ))}
      </div>
      <div className={styles.skeletonTable} />
    </div>
  );
}

export function AdminBookLimitsPage() {
  const { data, isLoading, isError, error, refetch, isFetching } =
    useAdminBookLimits();
  const setLimit = useSetAdminBookLimit();
  const removeLimit = useRemoveAdminBookLimit();

  const [email, setEmail] = React.useState("");
  const [maxBooksInput, setMaxBooksInput] = React.useState("5");
  const [note, setNote] = React.useState("");
  const [formError, setFormError] = React.useState(null);
  const [busyEmail, setBusyEmail] = React.useState(null);

  const isAdminDenied =
    error?.code === "admin_access_required" ||
    (error?.status === 403 && error?.code !== "alpha_access_required");

  const limits = data?.limits ?? [];
  const defaultMaxBooksPerUser = data?.defaultMaxBooksPerUser ?? null;
  const highestAllowance =
    limits.length > 0 ? Math.max(...limits.map(entry => entry.maxBooks)) : null;

  const handleSubmit = async event => {
    event.preventDefault();
    setFormError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFormError("Enter a valid email address.");
      return;
    }
    const parsedMax = Number(maxBooksInput);
    if (
      !Number.isInteger(parsedMax) ||
      parsedMax < 1 ||
      parsedMax > MAX_BOOKS_CEILING
    ) {
      setFormError(`Enter a whole number between 1 and ${MAX_BOOKS_CEILING}.`);
      return;
    }
    try {
      await setLimit.mutateAsync({
        email: trimmedEmail,
        maxBooks: parsedMax,
        note: note.trim() || undefined,
      });
      setEmail("");
      setNote("");
    } catch (err) {
      setFormError(formatLimitError(err));
    }
  };

  const handleStep = async (entry, delta) => {
    const nextMax = entry.maxBooks + delta;
    if (nextMax < 1 || nextMax > MAX_BOOKS_CEILING) return;
    setFormError(null);
    setBusyEmail(entry.email);
    try {
      await setLimit.mutateAsync({
        email: entry.email,
        maxBooks: nextMax,
        note: entry.note ?? undefined,
      });
    } catch (err) {
      setFormError(formatLimitError(err));
    } finally {
      setBusyEmail(null);
    }
  };

  const handleRemove = async targetEmail => {
    setFormError(null);
    setBusyEmail(targetEmail);
    try {
      await removeLimit.mutateAsync(targetEmail);
    } catch (err) {
      setFormError(formatLimitError(err));
    } finally {
      setBusyEmail(null);
    }
  };

  return (
    <AppShell>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Internal admin</span>
            <h1 className={styles.heading}>Per-user book limits</h1>
            <p className={styles.sub}>
              Override the alpha book cap for specific accounts while keeping
              everyone else on the default.
            </p>
          </div>
          {!isAdminDenied && (
            <button
              type="button"
              className={styles.refreshBtn}
              onClick={() => refetch()}
              disabled={isFetching}
            >
              {isFetching ? "Refreshing…" : "Refresh"}
            </button>
          )}
        </header>

        {!isAdminDenied && <AdminNav />}

        {isLoading && <LimitsSkeleton />}

        {isError && isAdminDenied && (
          <div className={styles.deniedCard} role="alert">
            <span className={styles.eyebrow}>Access restricted</span>
            <h2 className={styles.deniedHeading}>Admin access required</h2>
            <p className={styles.deniedBody}>
              Your account is not allowlisted for admin management. Add your
              email address to the Worker&apos;s{" "}
              <code>ADMIN_ALLOWED_EMAILS</code> variable to view this page.
            </p>
            <Link to="/books" className={styles.backLink}>
              Back to your books
            </Link>
          </div>
        )}

        {isError && !isAdminDenied && (
          <div className={styles.errorBanner} role="alert">
            <span>{error?.message || "Could not load book limits."}</span>
            <button
              type="button"
              className={styles.retryBtn}
              onClick={() => refetch()}
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !isError && data && (
          <>
            <section
              className={styles.kpiGrid}
              aria-label="Book limit summary metrics"
            >
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Alpha default</span>
                <span className={styles.kpiValue}>
                  {formatDefaultLimit(defaultMaxBooksPerUser)}
                </span>
                <span className={styles.kpiFoot}>
                  {defaultMaxBooksPerUser !== null
                    ? "Default cap per user (MAX_BOOKS_PER_USER)"
                    : "No global cap set (MAX_BOOKS_PER_USER unset)"}
                </span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Custom overrides</span>
                <span className={styles.kpiValue}>{limits.length}</span>
                <span className={styles.kpiFoot}>
                  {limits.length === 1
                    ? "1 account with a custom limit"
                    : `${limits.length} accounts with custom limits`}
                </span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Highest allowance</span>
                <span className={styles.kpiValue}>
                  {highestAllowance !== null
                    ? `${highestAllowance} ${highestAllowance === 1 ? "book" : "books"}`
                    : "—"}
                </span>
                <span className={styles.kpiFoot}>
                  Largest active per-user override
                </span>
              </div>
            </section>

            <section
              className={styles.tableCard}
              aria-label="Per-user book limit overrides"
            >
              <div className={styles.tableHeader}>
                <h2 className={styles.sectionTitle}>User overrides</h2>
                <span className={styles.stripMeta}>
                  Overrides take effect immediately for both the UI and API
                </span>
              </div>

              <p className={styles.hint}>
                Add an email address and the exact number of active books they
                may create. Re-submitting an existing email updates their limit;
                resetting removes the override so they fall back to the alpha
                default ({formatDefaultLimit(defaultMaxBooksPerUser)}).
              </p>

              <form className={styles.form} onSubmit={handleSubmit} noValidate>
                <input
                  type="email"
                  className={styles.emailInput}
                  placeholder="name@example.com"
                  aria-label="User email address"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  disabled={setLimit.isPending}
                  required
                />
                <label className={styles.countField}>
                  <span className={styles.countLabel}>Books</span>
                  <input
                    type="number"
                    className={styles.countInput}
                    min={1}
                    max={MAX_BOOKS_CEILING}
                    step={1}
                    aria-label="Allowed books"
                    value={maxBooksInput}
                    onChange={event => setMaxBooksInput(event.target.value)}
                    disabled={setLimit.isPending}
                    required
                  />
                </label>
                <input
                  type="text"
                  className={styles.noteInput}
                  placeholder="Optional note (e.g. Founder testing)"
                  aria-label="Limit note"
                  maxLength={120}
                  value={note}
                  onChange={event => setNote(event.target.value)}
                  disabled={setLimit.isPending}
                />
                <button
                  type="submit"
                  className={styles.saveBtn}
                  disabled={setLimit.isPending}
                >
                  {setLimit.isPending ? "Saving…" : "Save limit"}
                </button>
              </form>

              {formError && (
                <p className={styles.formError} role="alert">
                  {formError}
                </p>
              )}

              {limits.length === 0 ? (
                <div className={styles.emptyTable}>
                  No per-user overrides yet. Every account currently uses the
                  alpha default ({formatDefaultLimit(defaultMaxBooksPerUser)}).
                </div>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={styles.limitsTable}>
                    <thead>
                      <tr>
                        <th>Email</th>
                        <th>Books allowed</th>
                        <th>Note</th>
                        <th>Updated by</th>
                        <th>Updated</th>
                        <th className={styles.numCol}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {limits.map(entry => {
                        const isBusy = busyEmail === entry.email;
                        return (
                          <tr key={entry.email} className={styles.limitRow}>
                            <td className={styles.emailCell}>{entry.email}</td>
                            <td>
                              <div className={styles.stepper}>
                                <button
                                  type="button"
                                  className={styles.stepBtn}
                                  aria-label={`Decrease book limit for ${entry.email}`}
                                  onClick={() => handleStep(entry, -1)}
                                  disabled={isBusy || entry.maxBooks <= 1}
                                >
                                  −
                                </button>
                                <span className={styles.stepValue}>
                                  {entry.maxBooks}
                                </span>
                                <button
                                  type="button"
                                  className={styles.stepBtn}
                                  aria-label={`Increase book limit for ${entry.email}`}
                                  onClick={() => handleStep(entry, 1)}
                                  disabled={
                                    isBusy ||
                                    entry.maxBooks >= MAX_BOOKS_CEILING
                                  }
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className={styles.noteCell}>
                              {entry.note ? (
                                entry.note
                              ) : (
                                <span className={styles.mutedText}>—</span>
                              )}
                            </td>
                            <td>
                              <code className={styles.ownerId}>
                                {entry.updatedBy}
                              </code>
                            </td>
                            <td className={styles.dateCell}>
                              {formatShortDate(entry.updatedAt)}
                            </td>
                            <td className={styles.numCol}>
                              <button
                                type="button"
                                className={styles.resetBtn}
                                onClick={() => handleRemove(entry.email)}
                                disabled={isBusy}
                              >
                                {isBusy ? "Updating…" : "Reset to default"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
