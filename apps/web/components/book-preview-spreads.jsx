import React from "react";
import { useTranslation } from "react-i18next";
import { getDefaultCoverTitle } from "../pages/book-cover-note.js";
import styles from "./book-preview-spreads.module.css";

const FONT_PRESET_CLASS = {
  fraunces: styles.fontFraunces,
  fredoka: styles.fontFredoka,
  baloo: styles.fontBaloo,
  playfair: styles.fontPlayfair,
  berkshire: styles.fontBerkshire,
  quicksand: styles.fontQuicksand,
};

export function FrontCoverPreview({
  title,
  childName,
  template,
  colorMode,
  showCaption = true,
}) {
  const { t } = useTranslation();
  const displayTitle = (title ?? "").trim() || getDefaultCoverTitle(t);
  const trimmedChild = (childName ?? "").trim();
  const templateName = t(`coverTemplates.${template.id}.name`, {
    defaultValue: template.name,
  });
  const subtitle = trimmedChild
    ? t("bookPreview.coverSubtitleForChild", { name: trimmedChild })
    : t("bookPreview.coverSubtitleDefault");
  const fontClass =
    FONT_PRESET_CLASS[template.fontPreset] ?? styles.fontFraunces;
  const titleLenClass =
    displayTitle.length > 44
      ? styles.coverTitleLong
      : displayTitle.length > 24
        ? styles.coverTitleMedium
        : "";
  const safeStyle = {
    paddingTop: `${template.safeZone.top * 100}%`,
    paddingRight: `${template.safeZone.right * 100}%`,
    paddingBottom: `${template.safeZone.bottom * 100}%`,
    paddingLeft: `${template.safeZone.left * 100}%`,
  };

  return (
    <div className={styles.previewColumn}>
      {showCaption && (
        <span className={styles.previewCaption}>
          {colorMode === "color"
            ? t("bookPreview.frontCoverCaptionColor")
            : t("bookPreview.frontCoverCaptionBw")}
        </span>
      )}
      <div className={`${styles.sheet} ${styles.coverSheet} ${fontClass}`}>
        <img
          src={template.artwork[colorMode]}
          alt={t("bookPreview.coverFrameAlt", { name: templateName })}
          className={styles.coverArtBg}
        />
        <div className={styles.coverOverlay} style={safeStyle}>
          <div
            className={`${styles.coverTitle} ${titleLenClass} ${template.hollowTitle ? styles.coverTitleHollow : ""}`}
          >
            {displayTitle}
          </div>
          <div className={styles.coverRule} aria-hidden="true" />
          <div className={styles.coverSubtitle}>{subtitle}</div>
        </div>
        <div className={styles.coverColophon}>pictobook.app</div>
      </div>
    </div>
  );
}

function NotesHeaderOrnament({ templateId }) {
  switch (templateId) {
    case "crayon-doodle":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 22 C30 10 42 28 54 16 C66 4 78 22 90 14 C102 6 114 24 126 16 C138 8 150 26 162 14" />
        </svg>
      );
    case "birthday-party":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 6 Q90 22 174 6" />
          <polygon points="22,10 38,13 28,26" />
          <polygon points="56,14 72,16 63,29" />
          <polygon points="90,15 106,15 98,29" />
          <polygon points="124,14 140,12 133,26" />
          <polygon points="154,10 168,7 162,21" />
        </svg>
      );
    case "christmas":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14 17 Q50 8 74 17 M106 17 Q130 8 166 17" />
          <path d="M90 5 L93 13 L102 13 L95 18 L97 26 L90 21 L83 26 L85 18 L78 13 L87 13 Z" />
        </svg>
      );
    case "cozy-winter":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M90 5 V29 M78 17 H102 M82 9 L98 25 M98 9 L82 25" />
          <path d="M20 17 H64 M116 17 H160" />
        </svg>
      );
    case "wildflower-meadow":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M18 19 C40 12 60 22 80 17 M100 17 C120 22 140 12 162 19" />
          <circle cx="90" cy="17" r="4" />
          <circle cx="90" cy="9" r="3" />
          <circle cx="90" cy="25" r="3" />
          <circle cx="82" cy="17" r="3" />
          <circle cx="98" cy="17" r="3" />
        </svg>
      );
    case "starry-adventure":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path
            d="M16 18 L48 11 L72 20 M108 20 L132 11 L164 18"
            strokeDasharray="3 4"
          />
          <circle cx="48" cy="11" r="2.5" fill="currentColor" />
          <circle cx="132" cy="11" r="2.5" fill="currentColor" />
          <path d="M94 8 A10 10 0 1 0 94 26 A7.5 7.5 0 1 1 94 8 Z" />
        </svg>
      );
    case "classic-storybook":
    default:
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M10 17 Q45 5 75 17 M105 17 Q135 5 170 17" />
          <circle cx="90" cy="17" r="4.5" />
          <path d="M90 7v3M90 24v3M80 17h3M97 17h3" />
        </svg>
      );
  }
}

function BookplateCrest({ templateId }) {
  const paths = {
    "classic-storybook":
      "M18 68 C28 62 42 62 50 70 C58 62 72 62 82 68 L82 36 C72 30 58 30 50 38 C42 30 28 30 18 36 Z M50 38 L50 70 M50 14 L53 22 L62 22 L55 27 L57 35 L50 30 L43 35 L45 27 L38 22 L47 22 Z",
    "crayon-doodle":
      "M24 72 L62 34 L74 46 L36 84 L20 88 Z M54 42 L66 54 M32 64 L44 76 M74 20 L77 27 L84 27 L78 31 L80 38 L74 34 L68 38 L70 31 L64 27 L71 27 Z",
    "birthday-party":
      "M24 48 H76 V80 H24 Z M24 58 Q37 66 50 58 Q63 66 76 58 M38 48 V34 M50 48 V32 M62 48 V34",
    christmas:
      "M50 18 L32 44 H41 L26 64 H37 L22 82 H78 L63 64 H74 L59 44 H68 Z M45 82 V90 H55 V82",
    "cozy-winter":
      "M50 16 V84 M16 50 H84 M26 26 L74 74 M74 26 L26 74 M43 24 L50 30 L57 24 M43 76 L50 70 L57 76 M24 43 L30 50 L24 57 M76 43 L70 50 L76 57",
    "wildflower-meadow":
      "M50 40 A10 10 0 1 0 50 60 A10 10 0 1 0 50 40 Z M50 18 C56 24 56 34 50 40 C44 34 44 24 50 18 Z M50 60 C56 66 56 76 50 82 C44 76 44 66 50 60 Z M18 50 C24 44 34 44 40 50 C34 56 24 56 18 50 Z M60 50 C66 44 76 44 82 50 C76 56 66 56 60 50 Z",
    "starry-adventure":
      "M50 32 A18 18 0 1 0 50 68 A18 18 0 1 0 50 32 Z M18 62 C14 54 32 42 56 38 C80 34 88 40 82 48 C76 56 54 64 34 66 C24 67 20 65 18 62 Z",
  };
  return (
    <svg
      className={styles.bookplateCrest}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[templateId] ?? paths["classic-storybook"]} />
    </svg>
  );
}

export function BackNotePreview({
  childName,
  dedicationNote,
  dedicationFrom,
  template,
  showCaption = true,
}) {
  const { t } = useTranslation();
  const trimmedChild = (childName ?? "").trim();
  const trimmedNote = (dedicationNote ?? "").trim();
  const trimmedFrom = (dedicationFrom ?? "").trim();
  const fontClass =
    FONT_PRESET_CLASS[template.fontPreset] ?? styles.fontFraunces;
  const year = new Date().getFullYear();

  return (
    <div className={styles.previewColumn}>
      {showCaption && (
        <span className={styles.previewCaption}>
          {t("bookPreview.backCoverCaption")}
        </span>
      )}
      <div className={`${styles.sheet} ${styles.printSheet} ${fontClass}`}>
        <div
          className={`${styles.printFrame} ${template.notesFrameStyle === "dashed" ? styles.printFrameDashed : ""}`}
        >
          <div className={styles.notesBelongs}>
            <NotesHeaderOrnament templateId={template.id} />
            <span className={styles.notesKicker}>
              {t("bookPreview.belongsTo")}
            </span>
            {trimmedChild ? (
              <div className={styles.notesBelongsName}>{trimmedChild}</div>
            ) : (
              <div className={styles.notesBelongsBlank} aria-hidden="true" />
            )}
          </div>

          <div className={styles.backBody}>
            <div className={styles.keepsakeRule} aria-hidden="true" />
            {trimmedNote ? (
              <>
                <p className={styles.dedicationText}>{trimmedNote}</p>
                {trimmedFrom && (
                  <p className={styles.dedicationFrom}>— {trimmedFrom}</p>
                )}
              </>
            ) : (
              <>
                <BookplateCrest templateId={template.id} />
                <p className={styles.dedicationFrom}>
                  {trimmedFrom
                    ? t("bookPreview.withLoveFrom", { name: trimmedFrom })
                    : t("bookPreview.keepsakeSubtitle")}
                </p>
              </>
            )}
            <div className={styles.keepsakeRule} aria-hidden="true" />
          </div>

          <div className={styles.timeCapsule}>
            <div className={styles.capsuleRow}>
              <span className={styles.capsuleField}>
                <span>{t("bookPreview.coloredBy")}</span>
                <span className={styles.coloredByLine} aria-hidden="true" />
              </span>
            </div>
            <div className={styles.capsuleRow}>
              <span
                className={`${styles.capsuleField} ${styles.capsuleNarrow}`}
              >
                <span>{t("bookPreview.age")}</span>
                <span className={styles.coloredByLine} aria-hidden="true" />
              </span>
              <span className={styles.capsuleField}>
                <span>{t("bookPreview.date")}</span>
                <span className={styles.coloredByLine} aria-hidden="true" />
              </span>
            </div>
            <div className={styles.capsuleChecks} aria-hidden="true">
              <span className={styles.capsuleCheckItem}>
                <span className={styles.capsuleBox} />{" "}
                {t("bookPreview.crayons")}
              </span>
              <span className={styles.capsuleCheckItem}>
                <span className={styles.capsuleBox} />{" "}
                {t("bookPreview.markers")}
              </span>
              <span className={styles.capsuleCheckItem}>
                <span className={styles.capsuleBox} />{" "}
                {t("bookPreview.coloredPencils")}
              </span>
            </div>
            <div className={styles.colophon}>
              {t("bookPreview.madeWithColophon", { year })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
