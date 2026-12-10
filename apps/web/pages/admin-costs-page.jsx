import React from "react";
import { Link } from "@tanstack/react-router";
import { AppShell } from "../app-shell.jsx";
import { AdminNav } from "./admin-nav.jsx";
import { useAdminBookCosts } from "../hooks/use-admin-book-costs.js";
import {
  useAddAdminAlphaInvite,
  useAdminAlphaInvites,
  useRemoveAdminAlphaInvite,
} from "../hooks/use-admin-alpha-invites.js";
import {
  computeAverageCostMicros,
  formatBookLabel,
  formatBudgetUtilization,
  formatCostBasisNote,
  formatLatencyMs,
  formatMicrosUsd,
  formatOptionalMicrosUsd,
  formatRegenerationKind,
  formatRunStatus,
  formatShortDate,
  formatTokenCount,
} from "./admin-costs-format.js";
import styles from "./admin-costs-page.module.css";

function statusTone(status) {
  switch (status) {
    case "completed":
      return "ready";
    case "running":
    case "created":
      return "active";
    case "partially_completed":
      return "warn";
    case "failed":
    case "cancelled":
      return "error";
    default:
      return "muted";
  }
}

function kindTone(kind) {
  switch (kind) {
    case "page_addition":
      return "addition";
    case "candidate_regeneration":
      return "regen";
    case "photo_replacement":
      return "replace";
    default:
      return "primary";
  }
}

function AdminSkeleton() {
  return (
    <div className={styles.skeletonWrap} aria-busy="true">
      <div className={styles.kpiGrid}>
        {[0, 1, 2, 3].map(i => (
          <div key={i} className={styles.skeletonCard} />
        ))}
      </div>
      <div className={styles.skeletonTable} />
    </div>
  );
}

function BookRunsPanel({ runs }) {
  if (!runs || runs.length === 0) {
    return (
      <div className={styles.runsEmpty}>
        No generation runs recorded for this book yet.
      </div>
    );
  }

  return (
    <div className={styles.runsPanel}>
      <table className={styles.runsTable}>
        <thead>
          <tr>
            <th>Run</th>
            <th>Kind</th>
            <th>Status</th>
            <th>Est. / Ceiling</th>
            <th className={styles.numCol}>Usage</th>
            <th>Model attempts</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          {runs.map(run => {
            const budget = formatBudgetUtilization(
              run.costSpentMicros,
              run.costCeilingMicros
            );
            return (
              <tr key={run.runId}>
                <td>
                  <code className={styles.runId} title={run.runId}>
                    {run.runId}
                  </code>
                </td>
                <td>
                  <span
                    className={styles.kindBadge}
                    data-kind={kindTone(run.regenerationKind)}
                  >
                    {formatRegenerationKind(run.regenerationKind)}
                  </span>
                </td>
                <td>
                  <span
                    className={styles.statusBadge}
                    data-tone={statusTone(run.status)}
                  >
                    {formatRunStatus(run.status)}
                  </span>
                </td>
                <td>
                  <div className={styles.budgetCell}>
                    <span className={styles.tabular}>{budget.label}</span>
                    <div
                      className={styles.budgetBar}
                      aria-label={`${budget.percent}% of ceiling`}
                    >
                      <div
                        className={styles.budgetFill}
                        style={{ width: `${budget.percent}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td className={styles.numCol}>
                  <span className={styles.tabular}>
                    {formatOptionalMicrosUsd(run.usageCostMicros)}
                  </span>
                </td>
                <td>
                  {run.attemptsByModel.length === 0 ? (
                    <span className={styles.mutedText}>No attempts</span>
                  ) : (
                    <div className={styles.modelChips}>
                      {run.attemptsByModel.map(entry => {
                        const totalTok =
                          (entry.inputTokens ?? 0) +
                          (entry.outputTokens ?? 0) +
                          (entry.thinkingTokens ?? 0);
                        return (
                          <span key={entry.model} className={styles.modelChip}>
                            <span className={styles.modelChipName}>
                              {entry.model}
                            </span>
                            <span className={styles.modelChipMeta}>
                              {entry.attempts}{" "}
                              {entry.attempts === 1 ? "call" : "calls"} · est.{" "}
                              {formatMicrosUsd(entry.costMicros)}
                              {entry.usageCostMicros !== null &&
                              entry.usageCostMicros !== undefined
                                ? ` · usage ${formatMicrosUsd(entry.usageCostMicros)}`
                                : ""}
                              {totalTok > 0
                                ? ` · ${formatTokenCount(totalTok)} tok`
                                : ""}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </td>
                <td className={styles.dateCell}>
                  <div>{formatShortDate(run.createdAt)}</div>
                  {run.completedAt && (
                    <div className={styles.subMeta}>
                      Done {formatShortDate(run.completedAt)}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function formatInviteError(error) {
  if (!error) return null;
  if (error.code === "invalid_email") {
    return "Enter a valid email address.";
  }
  if (error.code === "invalid_note") {
    return "Note must be 120 characters or fewer.";
  }
  if (error.code === "invite_not_found") {
    return "That invite was already removed.";
  }
  return error.message || "Could not update alpha invites.";
}

function AlphaInvitesSection({ invitesQuery }) {
  const [email, setEmail] = React.useState("");
  const [note, setNote] = React.useState("");
  const [formError, setFormError] = React.useState(null);
  const [removingEmail, setRemovingEmail] = React.useState(null);

  const addInvite = useAddAdminAlphaInvite();
  const removeInvite = useRemoveAdminAlphaInvite();

  const invites = invitesQuery.data?.invites ?? [];
  const envAllowlistConfigured = Boolean(
    invitesQuery.data?.envAllowlistConfigured
  );

  const handleSubmit = async event => {
    event.preventDefault();
    setFormError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFormError("Enter a valid email address.");
      return;
    }
    try {
      await addInvite.mutateAsync({
        email: trimmedEmail,
        note: note.trim() || undefined,
      });
      setEmail("");
      setNote("");
    } catch (err) {
      setFormError(formatInviteError(err));
    }
  };

  const handleRemove = async targetEmail => {
    setFormError(null);
    setRemovingEmail(targetEmail);
    try {
      await removeInvite.mutateAsync(targetEmail);
    } catch (err) {
      setFormError(formatInviteError(err));
    } finally {
      setRemovingEmail(null);
    }
  };

  return (
    <section className={styles.tableCard} aria-label="Alpha invites">
      <div className={styles.tableHeader}>
        <h2 className={styles.sectionTitle}>Alpha invites</h2>
        <span className={styles.stripMeta}>
          {invites.length} {invites.length === 1 ? "email" : "emails"} invited
        </span>
      </div>

      {envAllowlistConfigured && (
        <p className={styles.inviteSecretNote}>
          Also allowing emails from the{" "}
          <code className={styles.inlineCode}>ALPHA_ALLOWED_EMAILS</code>{" "}
          secret.
        </p>
      )}

      <form className={styles.inviteForm} onSubmit={handleSubmit} noValidate>
        <input
          type="email"
          name="email"
          className={styles.inviteInput}
          placeholder="name@example.com"
          aria-label="Email address"
          value={email}
          onChange={e => setEmail(e.target.value)}
          disabled={addInvite.isPending}
          autoComplete="off"
          required
        />
        <input
          type="text"
          name="note"
          className={styles.inviteNoteInput}
          placeholder="e.g. Sarah — Mia's mom"
          aria-label="Optional note"
          maxLength={120}
          value={note}
          onChange={e => setNote(e.target.value)}
          disabled={addInvite.isPending}
          autoComplete="off"
        />
        <button
          type="submit"
          className={styles.inviteAddBtn}
          disabled={addInvite.isPending}
        >
          {addInvite.isPending ? "Adding…" : "Add invite"}
        </button>
      </form>

      {formError && (
        <p className={styles.inviteError} role="alert">
          {formError}
        </p>
      )}

      {invitesQuery.isLoading ? (
        <div className={styles.emptyTable}>Loading alpha invites…</div>
      ) : invitesQuery.isError ? (
        <div className={styles.inviteError} role="alert">
          {invitesQuery.error?.message || "Could not load alpha invites."}
        </div>
      ) : invites.length === 0 ? (
        <div className={styles.emptyTable}>
          No alpha invites added yet. Add an email above to grant alpha access.
        </div>
      ) : (
        <div className={styles.tableScroll}>
          <table className={styles.invitesTable}>
            <thead>
              <tr>
                <th>Email</th>
                <th>Note</th>
                <th>Invited</th>
                <th className={styles.numCol}>Action</th>
              </tr>
            </thead>
            <tbody>
              {invites.map(invite => {
                const isRemoving = removingEmail === invite.email;
                return (
                  <tr key={invite.email} className={styles.inviteRow}>
                    <td>
                      <span className={styles.inviteEmail}>{invite.email}</span>
                    </td>
                    <td>
                      {invite.note ? (
                        <span className={styles.inviteNoteText}>
                          {invite.note}
                        </span>
                      ) : (
                        <span className={styles.mutedText}>—</span>
                      )}
                    </td>
                    <td className={styles.dateCell}>
                      <div>{formatShortDate(invite.createdAt)}</div>
                      {invite.invitedBy && (
                        <div className={styles.subMeta}>
                          by {invite.invitedBy}
                        </div>
                      )}
                    </td>
                    <td className={styles.numCol}>
                      <button
                        type="button"
                        className={styles.inviteRemoveBtn}
                        onClick={() => handleRemove(invite.email)}
                        disabled={isRemoving}
                      >
                        {isRemoving ? "Removing…" : "Remove"}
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
  );
}

export function AdminCostsPage() {
  const { data, isLoading, isError, error, refetch, isFetching } =
    useAdminBookCosts();
  const [expandedBookIds, setExpandedBookIds] = React.useState(() => new Set());

  const toggleBook = bookId => {
    setExpandedBookIds(prev => {
      const next = new Set(prev);
      if (next.has(bookId)) {
        next.delete(bookId);
      } else {
        next.add(bookId);
      }
      return next;
    });
  };

  const isAdminDenied =
    error?.code === "admin_access_required" ||
    (error?.status === 403 && error?.code !== "alpha_access_required");

  const invitesQuery = useAdminAlphaInvites({
    enabled: !isAdminDenied && Boolean(data),
  });

  const handleRefresh = () => {
    refetch();
    if (!isAdminDenied && data) {
      invitesQuery.refetch();
    }
  };

  const summary = data?.summary ?? {
    totalBooks: 0,
    totalRuns: 0,
    totalCostMicros: 0,
    totalUsageCostMicros: null,
    totalAttempts: 0,
    usageRecordedAttempts: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalThinkingTokens: 0,
    byModel: [],
  };
  const books = data?.books ?? [];
  const avgCostMicros = computeAverageCostMicros(
    summary.totalCostMicros,
    summary.totalBooks
  );
  const avgUsageCostMicros =
    summary.totalUsageCostMicros !== null &&
    summary.totalUsageCostMicros !== undefined &&
    summary.totalBooks > 0
      ? computeAverageCostMicros(
          summary.totalUsageCostMicros,
          summary.totalBooks
        )
      : null;
  const totalSummaryTokens =
    (summary.totalInputTokens ?? 0) +
    (summary.totalOutputTokens ?? 0) +
    (summary.totalThinkingTokens ?? 0);

  return (
    <AppShell>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Internal admin</span>
            <h1 className={styles.heading}>Per-book cost breakdown</h1>
            <p className={styles.sub}>
              Provider spend, run budgets, and model call counts across all
              books.
            </p>
          </div>
          {!isAdminDenied && (
            <button
              type="button"
              className={styles.refreshBtn}
              onClick={handleRefresh}
              disabled={isFetching || invitesQuery.isFetching}
            >
              {isFetching || invitesQuery.isFetching
                ? "Refreshing…"
                : "Refresh"}
            </button>
          )}
        </header>

        {!isAdminDenied && <AdminNav />}

        {isLoading && <AdminSkeleton />}

        {isError && isAdminDenied && (
          <div className={styles.deniedCard} role="alert">
            <span className={styles.eyebrow}>Access restricted</span>
            <h2 className={styles.deniedHeading}>Admin access required</h2>
            <p className={styles.deniedBody}>
              Your account is not allowlisted for admin cost reporting. Add your
              email address to the Worker&apos;s{" "}
              <code className={styles.inlineCode}>ADMIN_ALLOWED_EMAILS</code>{" "}
              secret and ensure your Clerk session token includes the{" "}
              <code className={styles.inlineCode}>email</code> claim.
            </p>
            <Link to="/books" className={styles.backLink}>
              ← Back to My books
            </Link>
          </div>
        )}

        {isError && !isAdminDenied && (
          <div className={styles.errorCard} role="alert">
            <p className={styles.errorMsg}>
              {error?.message || "Could not load admin cost breakdown."}
            </p>
            <button
              type="button"
              className={styles.refreshBtn}
              onClick={() => refetch()}
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !isError && data && (
          <>
            <section className={styles.kpiGrid} aria-label="Cost summary">
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Est. spend</span>
                <strong className={styles.kpiValue}>
                  {formatMicrosUsd(summary.totalCostMicros)}
                </strong>
                <span className={styles.kpiFoot}>
                  {summary.totalAttempts}{" "}
                  {summary.totalAttempts === 1 ? "attempt" : "attempts"}
                </span>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Usage spend</span>
                <strong className={styles.kpiValue}>
                  {formatOptionalMicrosUsd(summary.totalUsageCostMicros)}
                </strong>
                <span className={styles.kpiFoot}>
                  {summary.usageRecordedAttempts > 0
                    ? `${summary.usageRecordedAttempts} metered · ${formatTokenCount(totalSummaryTokens)} tok`
                    : "No usage metadata yet"}
                </span>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Books</span>
                <strong className={styles.kpiValue}>
                  {summary.totalBooks}
                </strong>
                <span className={styles.kpiFoot}>
                  {summary.totalRuns} {summary.totalRuns === 1 ? "run" : "runs"}{" "}
                  across all owners
                </span>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Avg / book</span>
                <strong className={styles.kpiValue}>
                  {formatMicrosUsd(avgCostMicros)}
                </strong>
                <span className={styles.kpiFoot}>
                  {avgUsageCostMicros !== null
                    ? `Usage avg ${formatMicrosUsd(avgUsageCostMicros)}`
                    : "Estimated mean"}
                </span>
              </div>
            </section>

            <section
              className={styles.modelStrip}
              aria-label="Per-model cost breakdown"
            >
              <div className={styles.stripHeader}>
                <h2 className={styles.sectionTitle}>Spend by model</h2>
                <span className={styles.stripMeta}>
                  {summary.byModel.length}{" "}
                  {summary.byModel.length === 1 ? "model" : "models"}
                </span>
              </div>
              {summary.byModel.length === 0 ? (
                <p className={styles.mutedText}>
                  No provider attempts recorded yet.
                </p>
              ) : (
                <div className={styles.modelGrid}>
                  {summary.byModel.map(entry => {
                    const share =
                      summary.totalCostMicros > 0
                        ? Math.round(
                            (entry.costMicros / summary.totalCostMicros) * 100
                          )
                        : 0;
                    const hasTokens =
                      (entry.inputTokens ?? 0) > 0 ||
                      (entry.outputTokens ?? 0) > 0 ||
                      (entry.thinkingTokens ?? 0) > 0;
                    return (
                      <div key={entry.model} className={styles.modelCard}>
                        <div className={styles.modelCardTop}>
                          <code className={styles.modelName}>
                            {entry.model}
                          </code>
                          <strong className={styles.tabular}>
                            {formatMicrosUsd(entry.costMicros)}
                          </strong>
                        </div>
                        <div className={styles.modelCardUsage}>
                          <span>
                            Usage{" "}
                            <strong className={styles.tabular}>
                              {formatOptionalMicrosUsd(entry.usageCostMicros)}
                            </strong>
                          </span>
                          <span>Avg {formatLatencyMs(entry.avgLatencyMs)}</span>
                        </div>
                        {hasTokens && (
                          <div className={styles.modelCardTokens}>
                            In {formatTokenCount(entry.inputTokens)} · Out{" "}
                            {formatTokenCount(entry.outputTokens)}
                            {(entry.thinkingTokens ?? 0) > 0
                              ? ` · Think ${formatTokenCount(entry.thinkingTokens)}`
                              : ""}
                          </div>
                        )}
                        <div className={styles.modelCardFoot}>
                          <span>
                            {entry.attempts}{" "}
                            {entry.attempts === 1 ? "attempt" : "attempts"}
                          </span>
                          <span>{share}% of est.</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <div className={styles.basisCallout} role="note">
              <span className={styles.basisBadge}>{data.costBasis}</span>
              <span>{formatCostBasisNote(data.costBasis)}</span>
            </div>

            <section className={styles.tableCard} aria-label="Books cost table">
              <div className={styles.tableHeader}>
                <h2 className={styles.sectionTitle}>Books</h2>
                <span className={styles.stripMeta}>
                  Newest first · Click a book to inspect runs
                </span>
              </div>

              {books.length === 0 ? (
                <div className={styles.emptyTable}>
                  No books have been created yet.
                </div>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={styles.booksTable}>
                    <thead>
                      <tr>
                        <th className={styles.expandCol} />
                        <th>Book</th>
                        <th>Owner</th>
                        <th>Created</th>
                        <th className={styles.numCol}>Runs</th>
                        <th className={styles.numCol}>Pages</th>
                        <th className={styles.numCol}>Est. cost</th>
                        <th className={styles.numCol}>Usage cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {books.map(book => {
                        const expanded = expandedBookIds.has(book.bookId);
                        return (
                          <React.Fragment key={book.bookId}>
                            <tr
                              className={styles.bookRow}
                              data-expanded={expanded || undefined}
                            >
                              <td className={styles.expandCol}>
                                <button
                                  type="button"
                                  className={styles.expandBtn}
                                  aria-expanded={expanded}
                                  aria-label={`${expanded ? "Collapse" : "Expand"} runs for ${formatBookLabel(book)}`}
                                  onClick={() => toggleBook(book.bookId)}
                                >
                                  {expanded ? "▾" : "▸"}
                                </button>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className={styles.bookTitleBtn}
                                  onClick={() => toggleBook(book.bookId)}
                                >
                                  <span className={styles.bookTitle}>
                                    {formatBookLabel(book)}
                                  </span>
                                  <span className={styles.bookSub}>
                                    {book.childName
                                      ? `For ${book.childName} · `
                                      : ""}
                                    <code
                                      className={styles.bookId}
                                      title={book.bookId}
                                    >
                                      {book.bookId}
                                    </code>
                                  </span>
                                </button>
                              </td>
                              <td>
                                <code
                                  className={styles.ownerId}
                                  title={book.ownerId}
                                >
                                  {book.ownerId}
                                </code>
                              </td>
                              <td className={styles.dateCell}>
                                {formatShortDate(book.createdAt)}
                              </td>
                              <td className={styles.numCol}>{book.runCount}</td>
                              <td className={styles.numCol}>
                                {book.pageCount}
                              </td>
                              <td className={styles.numCol}>
                                <strong className={styles.tabular}>
                                  {formatMicrosUsd(book.totalCostMicros)}
                                </strong>
                              </td>
                              <td className={styles.numCol}>
                                <span className={styles.tabular}>
                                  {formatOptionalMicrosUsd(
                                    book.totalUsageCostMicros
                                  )}
                                </span>
                              </td>
                            </tr>
                            {expanded && (
                              <tr className={styles.detailRow}>
                                <td colSpan={8}>
                                  <BookRunsPanel runs={book.runs} />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <AlphaInvitesSection invitesQuery={invitesQuery} />
          </>
        )}
      </div>
    </AppShell>
  );
}
