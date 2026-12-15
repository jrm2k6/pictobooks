import React from "react";
import { Link } from "@tanstack/react-router";
import { AppShell } from "../app-shell.jsx";
import {
  useAdminGiftVouchers,
  useRevokeAdminGiftVoucher,
} from "../hooks/use-gift-vouchers.js";
import { formatShortDate } from "./admin-costs-format.js";
import { AdminNav } from "./admin-nav.jsx";
import { formatVoucherPrice } from "./gift-voucher-helpers.js";
import styles from "./admin-gift-vouchers-page.module.css";

const REVOCABLE_STATUSES = new Set([
  "active",
  "claimed",
  "pending_payment",
  "disputed",
]);

const STATUS_LABELS = {
  pending_payment: "Pending payment",
  active: "Active",
  claimed: "Claimed",
  redeemed: "Redeemed",
  expired: "Expired",
  refunded: "Refunded",
  disputed: "Disputed",
};

const STATUS_CLASS = {
  pending_payment: styles.badgePending,
  active: styles.badgeActive,
  claimed: styles.badgeClaimed,
  redeemed: styles.badgeRedeemed,
  expired: styles.badgeExpired,
  refunded: styles.badgeRefunded,
  disputed: styles.badgeDisputed,
};

function formatRevokeError(error) {
  if (!error) return null;
  if (error.code === "voucher_already_redeemed") {
    return "This voucher has already been redeemed and cannot be revoked.";
  }
  if (error.code === "gift_voucher_not_found") {
    return "Voucher could not be found.";
  }
  return error.message || "Could not revoke gift voucher.";
}

function VouchersSkeleton() {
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

export function AdminGiftVouchersPage() {
  const { data, isLoading, isError, error, refetch, isFetching } =
    useAdminGiftVouchers();
  const revokeVoucher = useRevokeAdminGiftVoucher();

  const [confirmingId, setConfirmingId] = React.useState(null);
  const [busyVoucherId, setBusyVoucherId] = React.useState(null);
  const [actionError, setActionError] = React.useState(null);

  const isAdminDenied =
    error?.code === "admin_access_required" ||
    (error?.status === 403 && error?.code !== "alpha_access_required");

  const vouchers = data?.vouchers ?? [];

  const activeCount = vouchers.filter(v => v.status === "active").length;
  const claimedCount = vouchers.filter(v => v.status === "claimed").length;
  const redeemedCount = vouchers.filter(v => v.status === "redeemed").length;
  const flaggedCount = vouchers.filter(
    v => v.status === "refunded" || v.status === "disputed"
  ).length;
  const emailErrorCount = vouchers.filter(v =>
    Boolean(v.recipientEmailLastError)
  ).length;

  const handleConfirmRevoke = async voucherId => {
    setActionError(null);
    setBusyVoucherId(voucherId);
    try {
      await revokeVoucher.mutateAsync(voucherId);
      setConfirmingId(null);
    } catch (err) {
      setActionError(formatRevokeError(err));
      if (err?.status === 409 || err?.status === 404) {
        setConfirmingId(null);
        void refetch();
      }
    } finally {
      setBusyVoucherId(null);
    }
  };

  return (
    <AppShell>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Internal admin</span>
            <h1 className={styles.heading}>Prepaid gift vouchers</h1>
            <p className={styles.sub}>
              Inspect purchased gift vouchers, email delivery status, and revoke
              unredeemed vouchers when needed.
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

        {isLoading && <VouchersSkeleton />}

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
            <span>{error?.message || "Could not load gift vouchers."}</span>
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
              aria-label="Gift voucher summary metrics"
            >
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Total vouchers</span>
                <span className={styles.kpiValue}>{vouchers.length}</span>
                <span className={styles.kpiFoot}>
                  {emailErrorCount > 0
                    ? `${emailErrorCount} with email delivery error`
                    : "All recipient emails healthy"}
                </span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Active &amp; claimed</span>
                <span className={styles.kpiValue}>
                  {activeCount + claimedCount}
                </span>
                <span className={styles.kpiFoot}>
                  {activeCount} active · {claimedCount} claimed
                </span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Redeemed</span>
                <span className={styles.kpiValue}>{redeemedCount}</span>
                <span className={styles.kpiFoot}>
                  Applied to a completed book order
                </span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Refunded / disputed</span>
                <span className={styles.kpiValue}>{flaggedCount}</span>
                <span className={styles.kpiFoot}>
                  Revoked via Stripe or admin
                </span>
              </div>
            </section>

            <section
              className={styles.tableCard}
              aria-label="Gift vouchers list"
            >
              <div className={styles.tableHeader}>
                <h2 className={styles.sectionTitle}>All gift vouchers</h2>
                <span className={styles.stripMeta}>
                  Sorted newest first · Revoking marks an unredeemed voucher as
                  refunded
                </span>
              </div>

              {actionError && (
                <p className={styles.actionError} role="alert">
                  {actionError}
                </p>
              )}

              {vouchers.length === 0 ? (
                <div className={styles.emptyTable}>
                  No prepaid gift vouchers have been created yet.
                </div>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={styles.vouchersTable}>
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Voucher</th>
                        <th>Value</th>
                        <th>Buyer</th>
                        <th>Recipient</th>
                        <th>Email delivery</th>
                        <th>Timeline</th>
                        <th className={styles.numCol}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vouchers.map(voucher => {
                        const isRevocable = REVOCABLE_STATUSES.has(
                          voucher.status
                        );
                        const isConfirming = confirmingId === voucher.voucherId;
                        const isBusy = busyVoucherId === voucher.voucherId;
                        const statusLabel =
                          STATUS_LABELS[voucher.status] ?? voucher.status;
                        const statusClass =
                          STATUS_CLASS[voucher.status] ?? styles.badgeExpired;

                        return (
                          <tr
                            key={voucher.voucherId}
                            className={styles.voucherRow}
                          >
                            <td>
                              <span
                                className={`${styles.statusBadge} ${statusClass}`}
                              >
                                {statusLabel}
                              </span>
                            </td>

                            <td>
                              <div className={styles.stack}>
                                <code className={styles.codeValue}>
                                  {voucher.voucherCode}
                                </code>
                                <code className={styles.monoSub}>
                                  {voucher.voucherId}
                                </code>
                              </div>
                            </td>

                            <td>
                              <div className={styles.stack}>
                                <span className={styles.primaryValue}>
                                  {formatVoucherPrice(
                                    voucher.totalCents,
                                    voucher.currency,
                                    "en"
                                  )}{" "}
                                  <span className={styles.currencyTag}>
                                    {(voucher.currency || "usd").toUpperCase()}
                                  </span>
                                </span>
                                <span className={styles.metaText}>
                                  {voucher.pageCount}{" "}
                                  {voucher.pageCount === 1 ? "page" : "pages"}
                                </span>
                              </div>
                            </td>

                            <td>
                              <div className={styles.stack}>
                                <span className={styles.primaryValue}>
                                  {voucher.buyerName || (
                                    <span className={styles.mutedText}>
                                      Unnamed
                                    </span>
                                  )}
                                </span>
                                <span className={styles.emailText}>
                                  {voucher.buyerEmail || (
                                    <code className={styles.monoSub}>
                                      {voucher.buyerUserId}
                                    </code>
                                  )}
                                </span>
                              </div>
                            </td>

                            <td>
                              <div className={styles.stack}>
                                <span className={styles.primaryValue}>
                                  {voucher.recipientName || (
                                    <span className={styles.mutedText}>—</span>
                                  )}
                                </span>
                                <span className={styles.emailText}>
                                  {voucher.recipientEmail || (
                                    <span className={styles.mutedText}>
                                      Self-delivered
                                    </span>
                                  )}
                                </span>
                              </div>
                            </td>

                            <td>
                              <div className={styles.stack}>
                                <span className={styles.metaText}>
                                  Buyer:{" "}
                                  {formatShortDate(voucher.buyerEmailSentAt)}
                                </span>
                                <span className={styles.metaText}>
                                  Recipient:{" "}
                                  {formatShortDate(
                                    voucher.recipientEmailSentAt
                                  )}
                                  {voucher.recipientEmailResendCount > 0
                                    ? ` (${voucher.recipientEmailResendCount} resend${voucher.recipientEmailResendCount === 1 ? "" : "s"})`
                                    : ""}
                                </span>
                                {voucher.recipientEmailLastError && (
                                  <span
                                    className={styles.emailErrorText}
                                    title={voucher.recipientEmailLastError}
                                  >
                                    Error: {voucher.recipientEmailLastError}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td>
                              <div className={styles.stack}>
                                <span className={styles.dateRow}>
                                  Created: {formatShortDate(voucher.createdAt)}
                                </span>
                                {voucher.paidAt && (
                                  <span className={styles.dateRow}>
                                    Paid: {formatShortDate(voucher.paidAt)}
                                  </span>
                                )}
                                {voucher.claimedAt && (
                                  <span className={styles.dateRow}>
                                    Claimed:{" "}
                                    {formatShortDate(voucher.claimedAt)}
                                  </span>
                                )}
                                {voucher.redeemedAt && (
                                  <span className={styles.dateRow}>
                                    Redeemed:{" "}
                                    {formatShortDate(voucher.redeemedAt)}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className={styles.numCol}>
                              {isRevocable ? (
                                isConfirming ? (
                                  <div className={styles.confirmGroup}>
                                    <button
                                      type="button"
                                      className={styles.confirmRevokeBtn}
                                      onClick={() =>
                                        handleConfirmRevoke(voucher.voucherId)
                                      }
                                      disabled={isBusy}
                                    >
                                      {isBusy ? "Revoking…" : "Confirm revoke"}
                                    </button>
                                    <button
                                      type="button"
                                      className={styles.cancelBtn}
                                      onClick={() => setConfirmingId(null)}
                                      disabled={isBusy}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className={styles.revokeBtn}
                                    onClick={() => {
                                      setActionError(null);
                                      setConfirmingId(voucher.voucherId);
                                    }}
                                    disabled={Boolean(busyVoucherId)}
                                  >
                                    Revoke
                                  </button>
                                )
                              ) : (
                                <span className={styles.mutedText}>—</span>
                              )}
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
