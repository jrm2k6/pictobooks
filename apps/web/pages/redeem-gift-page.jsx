import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "../api-client.js";
import { AppShell } from "../app-shell.jsx";
import { PublicShell } from "../components/public-shell.jsx";
import {
  useClaimGiftVoucher,
  useMyGiftVouchers,
  usePublicGiftVoucher,
} from "../hooks/use-gift-vouchers.js";
import styles from "./redeem-gift-page.module.css";

function normalizeGiftCodeInput(raw) {
  return String(raw ?? "")
    .trim()
    .replace(/\s+/g, "");
}

function findMatchingOwnedClaimedVoucher(myVouchers, publicVoucher) {
  if (!Array.isArray(myVouchers) || !publicVoucher?.voucherId) return null;
  return (
    myVouchers.find(
      v => v.status === "claimed" && v.voucherId === publicVoucher.voucherId
    ) ?? null
  );
}

function CodeEntryView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [codeInput, setCodeInput] = useState("");
  const [validationError, setValidationError] = useState(null);

  function handleSubmit(e) {
    e.preventDefault();
    const cleaned = normalizeGiftCodeInput(codeInput);
    if (!cleaned) {
      setValidationError(t("redeemGift.entry.codeRequired"));
      return;
    }
    setValidationError(null);
    navigate({
      to: "/redeem/$token",
      params: { token: cleaned },
    });
  }

  return (
    <div className={styles.container}>
      <section className={styles.entryCard}>
        <span className={styles.eyebrow}>{t("redeemGift.entry.eyebrow")}</span>
        <h1 className={styles.heading}>{t("redeemGift.entry.heading")}</h1>
        <p className={styles.lead}>{t("redeemGift.entry.lead")}</p>

        <form onSubmit={handleSubmit} className={styles.codeForm} noValidate>
          <label htmlFor="gift-code-input" className={styles.fieldLabel}>
            {t("redeemGift.entry.codeLabel")}
          </label>
          <div className={styles.codeInputRow}>
            <input
              id="gift-code-input"
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck="false"
              className={styles.codeInput}
              placeholder={t("redeemGift.entry.codePlaceholder")}
              value={codeInput}
              onChange={e => {
                setCodeInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
            />
            <button type="submit" className={styles.primaryBtn}>
              {t("redeemGift.entry.submitCta")}
            </button>
          </div>
          <p className={styles.codeHint}>{t("redeemGift.entry.codeHint")}</p>
          {validationError && (
            <p className={styles.errorMsg} role="alert">
              {validationError}
            </p>
          )}
        </form>
      </section>
    </div>
  );
}

function TokenRedeemView({ token }) {
  const { t } = useTranslation();
  const { isLoaded, isSignedIn } = useAuth();
  const { autoClaim } = useSearch({ strict: false });

  const voucherQuery = usePublicGiftVoucher(token);
  const myVouchersQuery = useMyGiftVouchers({
    enabled: Boolean(isLoaded && isSignedIn),
  });
  const claimMutation = useClaimGiftVoucher();

  const [claimedVoucher, setClaimedVoucher] = useState(null);
  const [claimError, setClaimError] = useState(null);
  const autoClaimFiredRef = useRef(false);

  const voucher = voucherQuery.data;

  async function handleClaim() {
    if (claimMutation.isPending) return;
    setClaimError(null);
    try {
      const result = await claimMutation.mutateAsync(token);
      setClaimedVoucher(result);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "voucher_already_claimed") {
          setClaimError(t("redeemGift.errors.alreadyClaimed"));
          void voucherQuery.refetch();
          return;
        }
        if (err.code === "voucher_already_redeemed") {
          setClaimError(t("redeemGift.errors.alreadyRedeemed"));
          void voucherQuery.refetch();
          return;
        }
        if (err.code === "voucher_not_claimable") {
          setClaimError(t("redeemGift.errors.notClaimable"));
          void voucherQuery.refetch();
          return;
        }
      }
      setClaimError(t("redeemGift.errors.claimFailed"));
    }
  }

  // Auto-claim once after returning from Clerk sign-in (?autoClaim=1)
  useEffect(() => {
    const wantsAutoClaim =
      autoClaim === "1" || autoClaim === 1 || autoClaim === true;
    if (
      !wantsAutoClaim ||
      autoClaimFiredRef.current ||
      !isLoaded ||
      !isSignedIn ||
      voucher?.status !== "active" ||
      claimedVoucher ||
      claimMutation.isPending
    ) {
      return;
    }
    autoClaimFiredRef.current = true;
    void handleClaim();
  }, [autoClaim, isLoaded, isSignedIn, voucher?.status, claimedVoucher]);

  if (voucherQuery.isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.stateCard} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <p className={styles.stateBody}>{t("redeemGift.loading")}</p>
        </div>
      </div>
    );
  }

  if (voucherQuery.isError || !voucher) {
    return (
      <div className={styles.container}>
        <div className={styles.stateCard} role="alert">
          <h1 className={styles.stateTitle}>
            {t("redeemGift.notFound.title")}
          </h1>
          <p className={styles.stateBody}>{t("redeemGift.notFound.body")}</p>
          <div className={styles.actionsRow}>
            <Link to="/redeem" className={styles.primaryBtn}>
              {t("redeemGift.notFound.tryAnotherCode")}
            </Link>
            {isSignedIn && (
              <Link to="/books" className={styles.secondaryLink}>
                {t("redeemGift.goToBookshelf")}
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Claim succeeded in this session
  if (claimedVoucher) {
    return (
      <div className={styles.container}>
        <section className={styles.giftCard}>
          <div className={styles.giftCardInner}>
            <span className={styles.successPill} role="status">
              {t("redeemGift.claimedSuccess.badge")}
            </span>
            <div className={styles.giftHero}>
              <h1 className={styles.giftTitle}>
                {t("redeemGift.claimedSuccess.heading")}
              </h1>
              <p className={styles.giftSubtitle}>
                {claimedVoucher.buyerName
                  ? t("redeemGift.claimedSuccess.bodyWithBuyer", {
                      count: claimedVoucher.pageCount,
                      buyer: claimedVoucher.buyerName,
                    })
                  : t("redeemGift.claimedSuccess.body", {
                      count: claimedVoucher.pageCount,
                    })}
              </p>
            </div>
            <div className={styles.actions}>
              <Link
                to="/books/new/details"
                search={{ voucherId: claimedVoucher.voucherId }}
                className={styles.primaryBtn}
              >
                {t("redeemGift.startGiftedBook")}
              </Link>
              <Link to="/books" className={styles.secondaryLink}>
                {t("redeemGift.goToBookshelf")}
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Active voucher ready to be claimed
  if (voucher.status === "active") {
    const redirectTarget = `/redeem/${encodeURIComponent(token)}?autoClaim=1`;
    return (
      <div className={styles.container}>
        <section className={styles.giftCard}>
          <div className={styles.giftCardInner}>
            <div className={styles.giftCardTop}>
              <span className={styles.giftKicker}>
                {t("redeemGift.card.kicker")}
              </span>
              <span className={styles.pagesBadge}>
                {t("redeemGift.card.upToPages", { count: voucher.pageCount })}
              </span>
            </div>

            <div className={styles.giftHero}>
              <h1 className={styles.giftTitle}>
                {voucher.recipientName
                  ? t("redeemGift.card.headingForRecipient", {
                      name: voucher.recipientName,
                    })
                  : t("redeemGift.card.heading")}
              </h1>
              <p className={styles.giftSubtitle}>
                {voucher.buyerName
                  ? t("redeemGift.card.subtitleFromBuyer", {
                      buyer: voucher.buyerName,
                      count: voucher.pageCount,
                    })
                  : t("redeemGift.card.subtitle", {
                      count: voucher.pageCount,
                    })}
              </p>
            </div>

            {(voucher.recipientName ||
              voucher.giftMessage ||
              voucher.buyerName) && (
              <div className={styles.noteBlock}>
                {voucher.recipientName && (
                  <p className={styles.noteLine}>
                    <span>{t("buyGift.preview.toLabel")}</span>{" "}
                    <strong>{voucher.recipientName}</strong>
                  </p>
                )}
                {voucher.giftMessage && (
                  <blockquote className={styles.noteMessage}>
                    “{voucher.giftMessage}”
                  </blockquote>
                )}
                {voucher.buyerName && (
                  <p className={styles.noteLine}>
                    <span>{t("buyGift.preview.fromLabel")}</span>{" "}
                    <strong>{voucher.buyerName}</strong>
                  </p>
                )}
              </div>
            )}

            <ul className={styles.perksList}>
              <li>
                {t("redeemGift.card.perkPages", { count: voucher.pageCount })}
              </li>
              <li>{t("redeemGift.card.perkFree")}</li>
              <li>{t("redeemGift.card.perkPrint")}</li>
            </ul>

            {claimError && (
              <p className={styles.errorMsg} role="alert">
                {claimError}
              </p>
            )}

            <div className={styles.actions}>
              {!isLoaded ? (
                <button type="button" className={styles.primaryBtn} disabled>
                  {t("redeemGift.loading")}
                </button>
              ) : isSignedIn ? (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={claimMutation.isPending}
                  onClick={handleClaim}
                >
                  {claimMutation.isPending
                    ? t("redeemGift.claiming")
                    : t("redeemGift.claimCta")}
                </button>
              ) : (
                <>
                  <Link
                    to="/sign-in"
                    search={{ redirect_url: redirectTarget }}
                    className={styles.primaryBtn}
                  >
                    {t("redeemGift.signInToClaim")}
                  </Link>
                  <Link
                    to="/sign-up"
                    search={{ redirect_url: redirectTarget }}
                    className={styles.secondaryLink}
                  >
                    {t("redeemGift.signUpToClaim")}
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Already claimed: check if owned by the current signed-in user
  if (voucher.status === "claimed") {
    if (isLoaded && isSignedIn && myVouchersQuery.isLoading) {
      return (
        <div className={styles.container}>
          <div className={styles.stateCard} role="status">
            <span className={styles.spinner} aria-hidden="true" />
            <p className={styles.stateBody}>{t("redeemGift.loading")}</p>
          </div>
        </div>
      );
    }

    const ownedClaimed =
      isLoaded && isSignedIn
        ? findMatchingOwnedClaimedVoucher(myVouchersQuery.data, voucher)
        : null;

    if (ownedClaimed) {
      return (
        <div className={styles.container}>
          <section className={styles.giftCard}>
            <div className={styles.giftCardInner}>
              <span className={styles.successPill}>
                {t("redeemGift.alreadyOwned.badge")}
              </span>
              <div className={styles.giftHero}>
                <h1 className={styles.giftTitle}>
                  {t("redeemGift.alreadyOwned.heading")}
                </h1>
                <p className={styles.giftSubtitle}>
                  {ownedClaimed.buyerName
                    ? t("redeemGift.alreadyOwned.bodyWithBuyer", {
                        count: ownedClaimed.pageCount,
                        buyer: ownedClaimed.buyerName,
                      })
                    : t("redeemGift.alreadyOwned.body", {
                        count: ownedClaimed.pageCount,
                      })}
                </p>
              </div>
              <div className={styles.actions}>
                <Link
                  to="/books/new/details"
                  search={{ voucherId: ownedClaimed.voucherId }}
                  className={styles.primaryBtn}
                >
                  {t("redeemGift.startGiftedBook")}
                </Link>
                <Link to="/books" className={styles.secondaryLink}>
                  {t("redeemGift.goToBookshelf")}
                </Link>
              </div>
            </div>
          </section>
        </div>
      );
    }

    return (
      <div className={styles.container}>
        <div className={styles.stateCard} role="status">
          <h1 className={styles.stateTitle}>
            {t("redeemGift.status.claimed.title")}
          </h1>
          <p className={styles.stateBody}>
            {t("redeemGift.status.claimed.body")}
          </p>
          <div className={styles.actionsRow}>
            {!isSignedIn ? (
              <Link
                to="/sign-in"
                search={{ redirect_url: "/books" }}
                className={styles.primaryBtn}
              >
                {t("redeemGift.status.claimed.signInIfYours")}
              </Link>
            ) : (
              <Link to="/books" className={styles.primaryBtn}>
                {t("redeemGift.goToBookshelf")}
              </Link>
            )}
            <Link to="/redeem" className={styles.secondaryLink}>
              {t("redeemGift.notFound.tryAnotherCode")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Terminal / unavailable statuses: redeemed, refunded, disputed, expired
  const statusKey = ["redeemed", "refunded", "disputed", "expired"].includes(
    voucher.status
  )
    ? voucher.status
    : "default";

  return (
    <div className={styles.container}>
      <div className={styles.stateCard} role="status">
        <h1 className={styles.stateTitle}>
          {t(`redeemGift.status.${statusKey}.title`)}
        </h1>
        <p className={styles.stateBody}>
          {t(`redeemGift.status.${statusKey}.body`)}
        </p>
        <div className={styles.actionsRow}>
          {isSignedIn ? (
            <Link to="/books" className={styles.primaryBtn}>
              {t("redeemGift.goToBookshelf")}
            </Link>
          ) : (
            <Link to="/gift" className={styles.primaryBtn}>
              {t("redeemGift.buyAGift")}
            </Link>
          )}
          <Link to="/redeem" className={styles.secondaryLink}>
            {t("redeemGift.notFound.tryAnotherCode")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RedeemGiftPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { token } = useParams({ strict: false });
  const Shell = isLoaded && isSignedIn ? AppShell : PublicShell;

  return (
    <Shell>
      {token ? (
        <TokenRedeemView key={token} token={token} />
      ) : (
        <CodeEntryView />
      )}
    </Shell>
  );
}
