export const en = {
  common: {
    brandName: "Pictobook",
    needHelp: "Need help?",
    myBooks: "My books",
    userBooks: "{{name}}'s books",
    signOut: "Sign out",
    pageNumber: "Page {{number}}",
    pageCount_one: "{{count}} page",
    pageCount_other: "{{count}} pages",
    photoCount_one: "{{count}} photo",
    photoCount_other: "{{count}} photos",
    dismiss: "Dismiss notice",
    somethingWentWrong: "Something went wrong. Please try again.",
  },

  languageSwitcher: {
    label: "Language",
    en: "English",
    fr: "Français",
  },

  pageTitles: {
    signIn: "Sign in",
    signUp: "Sign up",
    books: "Your bookshelf",
    bookDetails: "Book details",
    photoSelection: "Choose photos",
    orderPages: "Order pages",
    processing: "Creating your book",
    pageReview: "Review pages",
    bookPreview: "Book preview",
    bookResume: "Opening book",
    sharedBookPreview: "Shared book preview",
    giftCheckout: "Gift checkout",
  },

  auth: {
    homeAriaLabel: "Pictobook home",
    storyEyebrow: "A little more magic at home",
    storyHeadingStart: "Their favorite moments, made ",
    storyHeadingEmphasis: "colorful.",
    storyBody:
      "Turn the photos you love into a coloring book made just for your child.",
    pageCaptionLeft: "a day to remember",
    pageCaptionRight: "made just for you",
    storyFootnote: "A keepsake made from your family's own stories",
    legalPrefix: "By continuing, you agree to our ",
    legalTerms: "Terms",
    legalAnd: " and ",
    legalPrivacy: "Privacy Policy",
    legalSuffix: ".",
    signIn: {
      kicker: "Welcome back",
      heading: "Your books are waiting.",
      intro: "Sign in to pick up where your family left off.",
      toggleText: "Don't have an account?",
      toggleLinkText: "Sign up",
    },
    signUp: {
      kicker: "Get started",
      heading: "Make memories colorful.",
      intro: "Create your Pictobook account — it only takes a moment.",
      toggleText: "Already have an account?",
      toggleLinkText: "Sign in",
    },
  },

  wizard: {
    stepAriaLabel: "Step {{current}} of {{total}}",
    stepLabel: "Step {{current}} of {{total}}",
    createYourBook: "Create your book",
  },

  errors: {
    generic: "Something went wrong. Please try again.",
    alphaAccessRequired:
      "Pictobook is currently in invite-only alpha. Contact us if you received an invite.",
    bookLimitReached: "You've already created your free alpha book.",
    invalidPhotoCount: "Please choose between {{min}} and {{max}} photos.",
  },

  stylePacks: {
    preschool: {
      label: "Preschool",
      ageRange: "Ages 3–6",
      description: "Big, simple shapes and bold outlines made for crayons.",
    },
    elementary: {
      label: "Elementary",
      ageRange: "Ages 7–11",
      description:
        "Richer storybook detail and scenery made for colored pencils.",
    },
  },

  coverTemplates: {
    "classic-storybook": {
      name: "Classic Storybook",
      tagline: "Timeless heirloom frame",
    },
    "crayon-doodle": {
      name: "Crayon & Doodle",
      tagline: "Playful art studio",
    },
    "birthday-party": {
      name: "Birthday Party",
      tagline: "Balloons, bunting & cake",
    },
    christmas: {
      name: "Christmas",
      tagline: "Tree, gifts & ornaments",
    },
    "cozy-winter": {
      name: "Cozy Winter",
      tagline: "Snowflakes, mittens & pines",
    },
    "wildflower-meadow": {
      name: "Wildflower Meadow",
      tagline: "Floral wreath & butterflies",
    },
    "starry-adventure": {
      name: "Starry Adventure",
      tagline: "Rocket, moon & planets",
    },
  },

  bookResume: {
    actions: {
      addPhotos: "Add photos →",
      viewProgress: "View progress →",
      orderPages: "Order pages →",
      choosePhotos: "Choose photos →",
      openBook: "Open book →",
      openPreview: "Open preview →",
      reviewPages: "Review pages →",
      viewStatus: "View status →",
      open: "Open →",
    },
    statuses: {
      draft: "Draft",
      generatingRemaining: "Generating remaining pages",
      inProgress: "In progress",
      readyToDownload: "Ready to download",
      previewReady: "Preview ready",
      readyToReview: "Ready to review",
      cancelled: "Cancelled",
      needsAttention: "Needs attention",
    },
    errorFallback: "Could not open this book. Please try again.",
    backToBookshelf: "← Back to your bookshelf",
  },

  books: {
    heading: "Your bookshelf",
    sub: "Pick up where you left off, or turn new photos into a book.",
    createCta: "Create a book →",
    limitNote_one: "Alpha includes {{count}} free book — open yours below",
    limitNote_other: "Alpha includes {{count}} free books — open yours below",
    infoCallout:
      "Photos stay private to your books. You choose which pages to keep before ordering.",
    alphaEyebrow: "Invite-only alpha",
    alphaHeading: "Pictobook is currently invite-only.",
    loadError: "Could not load your books. Please try refreshing.",
    empty: {
      eyebrow: "A book made from your moments",
      heading: "Your family stories belong on the page.",
      body: "Choose 5–30 photos. We'll generate your first 5 pages free to preview — then unlock your printable coloring book from {{price}}.",
      check1: "A page inspired by every photo",
      check2: "Made for ages 3–12",
      check3: "Preview before you order",
      cta: "Start a book →",
    },
    card: {
      childBookTitle: "{{name}}'s book",
      untitledBook: "Untitled book",
      createdFor: "Created for {{name}}",
      createdForWithAge: "Created for {{name}} · Age {{age}}",
      photosSelected_one: "{{count}} photo selected",
      photosSelected_other: "{{count}} photos selected",
      pagesApproved_one: "{{approved}} of {{count}} page approved",
      pagesApproved_other: "{{approved}} of {{count}} pages approved",
      pagesReadyToReview_one: "{{ready}} of {{count}} page ready to review",
      pagesReadyToReview_other: "{{ready}} of {{count}} pages ready to review",
      pagesReady_one: "{{ready}} of {{count}} page ready",
      pagesReady_other: "{{ready}} of {{count}} pages ready",
      downloadError: "Couldn't download PDF. Try again or open the book.",
      preparingPdf: "Preparing…",
      downloadPdf: "Download PDF",
      paperSizeAria: "PDF paper size",
      paperSizeLetter: "US Letter",
      paperSizeA4: "A4",
    },
  },

  bookDetails: {
    eyebrow: "First, tell us who this book is for",
    heading: "Give this book a name.",
    lead: "We'll use these details to personalize the cover and choose the right level of detail. You can change them later.",
    childNameLabel: "Child's first name",
    childNamePlaceholder: "e.g. Lily",
    childNameHint: "This appears on the cover if you want it to.",
    bookTitleLabel: "Book title",
    bookTitlePlaceholder: "e.g. Our summer with Lily",
    bookTitleHint: "You can edit the title before ordering.",
    styleLegend: "Coloring style",
    goToMyBooks: "Go to My Books →",
    footerNote:
      "Choose {{min}}–{{max}} photos. We'll generate your first {{preview}} pages free to preview — then unlock from {{basePrice}} (+ {{extraPrice}}/extra page).",
    creating: "Creating…",
    submitCta: "Choose photos →",
  },

  photoSelection: {
    eyebrow: "Choose the moments",
    heading: "Pick {{min}}–{{max}} photos.",
    lead: "Choose clear photos of family, pets, and favorite places. Each photo becomes one page in the book.",
    uploadPrimary: "Choose photos from your device",
    uploadSecondary: "JPEG, PNG, or WEBP · 25 MB max per photo",
    selectedPhotosAriaLabel: "Selected photos",
    previewAlt: "Preview of {{name}}",
    removeAriaLabel: "Remove {{name}}",
    selectedCount_one: "{{count}} photo selected",
    selectedCount_other: "{{count}} photos selected",
    minMaxHint:
      "at least {{min}}, up to {{max}} photos · first {{preview}} preview free",
    freePreviewUnlock: "Free to preview · {{basePrice}} to unlock PDF",
    fullBookSummaryStart: "First {{preview}} preview free · Full book ",
    fullBookSummaryEnd: " (or {{basePrice}} for {{preview}} pages)",
    privacyNote: "All photos stay private",
    uploadFailed: "Upload failed. Please try again.",
    uploading: "Uploading…",
    continueCta: "Arrange pages →",
  },

  orderPages: {
    eyebrow: "Before we start",
    heading: "Put the moments in order.",
    leadWithRemainder:
      "Put your {{preview}} favorite photos first — we'll generate those {{preview}} pages free to preview, and save the rest until you unlock.",
    leadNoRemainder:
      "Choose the sequence for your book. Use the arrows to move a moment; you can still rearrange pages later.",
    listAriaLabel: "Book page order",
    dividerLabel_one: "Generated after unlock ({{count}} photo)",
    dividerLabel_other: "Generated after unlock ({{count}} photos)",
    photoFallback: "Photo {{number}}",
    freePreviewBadge: "Free preview",
    queuedBadge: "Generated after unlock",
    moveUpAriaLabel: "Move {{name}} up",
    moveDownAriaLabel: "Move {{name}} down",
    pageFallback: "page {{number}}",
    noPhotos:
      "Photo order could not be loaded. Try going back and re-selecting your photos.",
    calloutRemainderStart: "We'll generate your first ",
    calloutRemainderPreview: "{{preview}} pages free to preview",
    calloutRemainderMid: " right now. Your remaining ",
    calloutRemainderCount_one: "{{count}} photo",
    calloutRemainderCount_other: "{{count}} photos",
    calloutRemainderEnd:
      " stay saved and generate automatically once you unlock the full {{total}}-page book.",
    calloutSingleStart: "Your book will have ",
    calloutSingleCount_one: "{{count}} page plus a personalized cover.",
    calloutSingleCount_other: "{{count}} pages plus a personalized cover.",
    calloutSingleEnd: " You can review each one before unlocking your PDF.",
    footerNote:
      "Generation usually takes a few minutes. We'll let you know when it's ready.",
    starting: "Starting…",
    generatePreviewCta: "Generate {{count}}-page preview",
    generateBookCta: "Generate {{count}}-page book",
  },

  processing: {
    eyebrowRemainder: "Finishing your full book",
    eyebrowPreview: "Free preview",
    eyebrowDefault: "Creating your book",
    headingRemainder: "Creating your remaining pages…",
    headingPreview: "Creating your 5-page preview…",
    headingDefault: "Your pages are taking shape.",
    leadRemainder:
      "We're turning the rest of your photos into coloring pages. Your approved preview pages are already saved.",
    leadPreview_one:
      "Your remaining photo is saved and ready when you unlock the full book.",
    leadPreview_other:
      "Your remaining {{count}} photos are saved and ready when you unlock the full book.",
    leadDefault:
      "We're turning each photo into a page. You can leave this screen and come back at any time.",
    footerAttention:
      "We'll take you to review as soon as all pages finish — you can swap any flagged photos there.",
    footerDefault: "We'll take you to review as soon as all pages finish.",
    errorTitle: "Something went wrong",
    errorFallback: "The book run failed. Please try creating a new book.",
    backToBooks: "Back to my books",
    goToBooks: "Go to my books",
    progressGroupAriaLabel: "{{completed}} of {{total}} pages finished",
    pagesFinished: "Pages finished",
    progressBarAriaLabel: "Book creation progress",
    inProgress: "In progress",
    perPageAriaLabel: "Per-page progress",
    calloutTitle: "No need to keep this tab open.",
    calloutBody: " The remaining pages can finish while you do something else.",
    stages: {
      queued: "Queued",
      checkingPhoto: "Checking photo…",
      drawing: "Drawing…",
      checkingQuality: "Checking quality…",
      polishingLines: "Polishing lines…",
      ready: "Ready",
      needsNewPhoto: "Needs new photo",
      needsReview: "Needs review",
    },
    summary: {
      starting: "Starting your book…",
      wrappingUp: "Wrapping up your book…",
      lastPage: "Finishing up the last page…",
      working_one: "Working on {{count}} page now",
      working_other: "Working on {{count}} pages now",
      done: "{{count}} done",
      queued: "{{count}} queued",
    },
  },

  pageReview: {
    eyebrow: "Review your pages",
    headingDetail: "Review this page",
    headingGrid: "Check each page before you continue.",
    lead: "Approve the pages you want to keep, or remove them from the book. You can add removed pages back any time during review.",
    queuedNote_one:
      "Your other {{count}} photo is saved and ready once you unlock.",
    queuedNote_other:
      "Your other {{count}} photos are saved and ready once you unlock.",
    capBanner:
      "You've used all {{count}} revisions for this book — our team can help with anything that still needs a change.",
    capBannerPreview:
      "You've used your free preview revision — unlock the full book to get more revisions.",
    refreshError:
      "Couldn't refresh your pages. Showing the last loaded version.",
    loading: "Loading your pages…",
    loadError:
      "Something went wrong loading this book. Try reloading the page.",
    gridAriaSelecting: "Select pages to approve",
    gridAriaDefault: "Book pages",
    footerCount_one: "{{count}} page in the book.",
    footerCount_other: "{{count}} pages in the book.",
    footerApproveHint: " Approve the included pages to continue.",
    footerAddHint: " Add a page to continue.",
    continueCta: "Continue →",
    continueReasonBulk: "Wait for page approvals to finish.",
    continueReasonEmpty: "Keep at least one page to continue.",
    continueReasonRemaining_one:
      "Approve or remove the remaining {{count}} page to continue.",
    continueReasonRemaining_other:
      "Approve or remove the remaining {{count}} pages to continue.",
    addPhotosInvalidType: "Please choose JPEG, PNG, or WebP photos.",
    addPhotosTooMany_one:
      "You can add up to {{count}} more photo (max {{max}} pages per book).",
    addPhotosTooMany_other:
      "You can add up to {{count}} more photos (max {{max}} pages per book).",
    addPhotosFailed: "Couldn't add those photos. Please try again.",
    bulk: {
      approving: "Approving pages…",
      approveSelected: "Approve selected ({{count}})",
      cancelSelection: "Cancel selection",
      selectToApprove: "Select pages to approve",
      addingPhotos: "Adding photos…",
      addPhotos: "+ Add photos",
      checkingAndApproving: "Checking and approving selected pages.",
      approvedCount_one: "{{count}} page approved.",
      approvedCount_other: "{{count}} pages approved.",
      skipped_one: "One selected page was skipped because it changed.",
      skipped_other:
        "{{count}} selected pages were skipped because they changed.",
      confirmError: "Couldn't confirm your selection. Try again.",
      partialApproved:
        "{{approved}} of {{total}} pages approved in this batch.",
      stillNeedsApproval_one: " One page still needs approval.",
      stillNeedsApproval_other: " {{count}} pages still need approval.",
      tryAgainIndividually: " Try again or review those pages individually.",
    },
    card: {
      openApprovedAria: "Open approved page review",
      openWithStatusAria: "Page {{number}} — {{status}}",
      openDefaultAria: "Open page review",
      statusRemoved: "Removed",
      statusMaking: "Making page…",
      statusReplacePhoto: "Replace photo",
      statusNeedsRetry: "Needs retry",
      statusApproved: "Approved",
    },
    detail: {
      backToAll: "← Back to all pages",
      statusRemoved: "Removed from book",
      statusUploading: "Uploading photo…",
      statusMakingNew: "Making a new version…",
      statusApproved: "Approved",
      statusNeedsNewPhoto: "Needs new photo",
      statusNeedsRetry: "Needs retry",
      originalPhotoAlt: "Your original photo",
      candidateAlt: "Coloring page candidate",
      previewOriginal: "Your original photo",
      previewCandidate: "Coloring page preview",
      showPage: "Show page",
      compareWithPhoto: "Compare with photo",
      saving: "Saving…",
      removeFromBook: "Remove from book",
      keepThisPage: "Keep this page",
      startingNewVersion: "Starting new version…",
      tryAnotherVersion: "Try another version",
      tryAgain: "Try again",
      contactSupport: "Contact support",
      uploadingPhoto: "Uploading photo…",
      uploadDifferentPhoto: "Upload a different photo",
    },
    terminalReasons: {
      too_blurry:
        "This photo is a bit too blurry to trace cleanly. Try a sharper photo.",
      too_dark:
        "This photo is too dark to see the details clearly. Try a brighter photo.",
      too_cluttered:
        "The background is too busy to turn into clean coloring lines. Try a photo with a simpler background.",
      face_occluded:
        "Part of the face is covered or cut off. Try a photo where faces are clearly visible.",
      too_many_subjects:
        "There are too many people or objects in this photo for one coloring page. Try a photo with fewer subjects.",
      unsafe_content:
        "We couldn't use this photo for a kids' coloring book. Please choose a different photo.",
      low_resolution:
        "This photo's resolution is too low for a crisp printed page. Try a higher-resolution photo.",
      no_clear_subject:
        "We couldn't find a clear main subject in this photo. Try a closer photo of the people or scene you want to color.",
      generation_unsuitable:
        "This photo didn't convert cleanly into a coloring page. Try a different photo.",
    },
  },

  bookPreview: {
    defaultCoverTitle: "My Coloring Book",
    eyebrow: "Your book, start to finish",
    heading: "Take a look through the book.",
    leadEmpty: "Add a page in review to make your printable PDF.",
    leadNeedsApproval:
      "Approve every included page in review to unlock your printable PDF.",
    leadReadyToPrint_one:
      "Cover, {{count}} coloring page, and back dedication page — ready to print.",
    leadReadyToPrint_other:
      "Cover, {{count}} coloring pages, and back dedication page — ready to print.",
    leadPreviewWithQueued_one:
      "Your {{pages}}-page free preview is ready, with {{count}} more photo waiting to unlock.",
    leadPreviewWithQueued_other:
      "Your {{pages}}-page free preview is ready, with {{count}} more photos waiting to unlock.",
    leadReadyToUnlock_one:
      "Cover, {{count}} coloring page, and back dedication page — ready to unlock.",
    leadReadyToUnlock_other:
      "Cover, {{count}} coloring pages, and back dedication page — ready to unlock.",
    cancelBanner:
      "Checkout was cancelled — your cover edits and photos are still saved. You can unlock whenever you're ready.",
    loading: "Loading your book…",
    loadError:
      "Something went wrong loading this book. Try reloading the page.",
    noPages: "No pages yet",
    coverSectionHeading: "Cover & back dedication page",
    coverSectionLead:
      "Pick a cover theme, choose black-and-white (color-in) or soft color, and add an optional keepsake note for the back page. Edits save automatically when you download your PDF.",
    coverTemplateLabel: "Cover template",
    coverPrintStyleAria: "Cover print style",
    colorModeBw: "B&W (color-in)",
    colorModeColor: "Soft color",
    chooseCoverTemplateAria: "Choose cover template",
    bookTitleLabel: "Book title",
    childNameLabel: "Child's name (optional)",
    childNamePlaceholder: "e.g. Lily",
    dedicationNoteLabel: "Back-page dedication note (optional)",
    dedicationNotePlaceholder:
      "e.g. Happy 5th birthday! We loved turning our favorite summer memories into a book for you.",
    dedicationFromLabel: "Signed by (optional)",
    dedicationFromPlaceholder: "e.g. Love, Mom & Dad",
    saving: "Saving…",
    saveCoverAndNote: "Save cover & note",
    saved: "Saved",
    saveError: "We couldn't save your changes. Please try again.",
    interiorHeading: "Interior coloring pages",
    actionPanelAria: "Unlock or download your book",
    confirmingPaymentTimeout: "Still confirming your payment…",
    confirmingPayment: "Confirming your payment…",
    confirmingPaymentTimeoutCopy:
      "Your payment may take a few extra seconds to appear. Refresh below to check again.",
    confirmingPaymentCopy: "Hold on a moment while Stripe confirms your order.",
    checkPaymentStatus: "Check payment status",
    preparingPdf: "Preparing your PDF…",
    retryPdfDownload: "Retry PDF download",
    downloadPrintablePdf: "Download printable PDF",
    paperSizeLabel: "Paper size",
    paperSizeAria: "Choose PDF paper size",
    paperSizeLetter: "US Letter",
    paperSizeA4: "A4",
    printTipsLabel: "Print tips:",
    printTipsLetter:
      " US Letter (8.5 × 11 in) · Print at actual size (100%) or fit to page",
    printTipsA4:
      " A4 (210 × 297 mm) · Print at actual size (100%) or fit to page",
    pdfNotReady:
      "Your book isn't ready to download. Check that every included page is approved.",
    pdfTooLarge: "This book is too large to download as a PDF.",
    pdfDownloadError: "We couldn't download your PDF. Please try again.",
    checkoutStartError: "Could not start checkout. Please try again.",
    redirectingCheckout: "Redirecting to checkout…",
    unlockFullBook: "Unlock full {{count}}-page book — {{price}}",
    unlockFullBookSub_one:
      "Generates your remaining {{count}} page right after checkout, then unlocks the full PDF.",
    unlockFullBookSub_other:
      "Generates your remaining {{count}} pages right after checkout, then unlocks the full PDF.",
    unlockPreviewOnly: "Just these {{count}} pages — {{price}}",
    unlockPreviewOnlySub_one:
      "Skip the remaining {{count}} photo and download your {{pages}}-page PDF now.",
    unlockPreviewOnlySub_other:
      "Skip the remaining {{count}} photos and download your {{pages}}-page PDF now.",
    unlockAndDownload: "Unlock & download {{count}}-page PDF — {{price}}",
    unlockSingleSub:
      "One-time payment. Instant printable PDF in US Letter (8.5 × 11 in) or A4 (210 × 297 mm).",
    backToReview: "Back to page review",
    frontCoverCaptionColor: "Page 1 · Front cover (Soft color)",
    frontCoverCaptionBw: "Page 1 · Front cover (B&W color-in)",
    coverFrameAlt: "{{name}} cover frame",
    coverSubtitleForChild: "A coloring book for {{name}}",
    coverSubtitleDefault: "A personalized coloring book",
    backCoverCaption: "Last page · Back dedication",
    belongsTo: "This coloring book belongs to",
    withLoveFrom: "With love from {{name}}",
    keepsakeSubtitle: "A Keepsake Coloring Book",
    coloredBy: "Colored by",
    age: "Age",
    date: "Date",
    crayons: "Crayons",
    markers: "Markers",
    coloredPencils: "Colored pencils",
    madeWithColophon: "Made with pictobook.app · {{year}}",
    reader: {
      originalPhotoAlt: "Original uploaded photo for page {{number}}",
      coloringArtworkAlt: "Coloring artwork for page {{number}}",
      previousPage: "← Previous page",
      pageOf: "Page {{current}} of {{total}}",
      nextPage: "Next page →",
      referenceLabel: "Original photo · reference",
    },
    share: {
      heading: "Share a read-only preview",
      description:
        "Send family a private link to flip through the cover, dedication, and coloring pages without signing in or seeing your original photos.",
      linkAria: "Read-only preview link",
      copyLink: "Copy link",
      copied: "Copied!",
      rotateLink: "Generate new link",
      revokeLink: "Revoke link",
      createLink: "Create preview link",
      creating: "Creating link…",
      error: "We couldn't update your preview link. Please try again.",
    },
    gift: {
      heading: "Let someone else pay (Gift link)",
      description:
        "Create a forwardable checkout link so a family member or friend can unlock this book for you without signing into your account.",
      modeAria: "Choose which book option to gift",
      modeFullBook: "Full {{count}}-page book ({{price}})",
      modePreviewOnly: "{{count}} preview pages ({{price}})",
      linkAria: "Forwardable gift checkout link",
      copyLink: "Copy gift link",
      createLink: "Create gift payment link",
      createNewLink: "Create a new gift link",
      creating: "Creating link…",
      expiryNote: "Link stays valid for 7 days.",
      createError: "We couldn't create a gift payment link. Please try again.",
      paidByName: "Gifted by {{name}}",
      paidAsGift: "Paid as a gift",
    },
  },

  sharedPreview: {
    loading: "Loading shared coloring book…",
    notFoundTitle: "This preview link is no longer available",
    notFoundBody:
      "The creator may have revoked or replaced this link. Ask them to share a fresh preview link.",
    eyebrow: "Shared coloring book preview",
    previewCountBadge: "Preview: {{shown}} of {{total}} pages",
    pageCountBadge_one: "{{count}} coloring page",
    pageCountBadge_other: "{{count}} coloring pages",
    readOnlyBadge: "Read-only preview",
    pagesHeading: "Coloring pages",
    openPageAria: "View page {{number}} full size",
    closePreview: "Close page preview",
  },

  giftCheckout: {
    loading: "Loading gift checkout…",
    confirmingTitle: "Confirming your payment…",
    confirmingBody:
      "Hold on a moment while Stripe confirms your gift and unlocks the book for its creator.",
    confirmingTimeoutTitle: "Still confirming your payment…",
    confirmingTimeoutBody:
      "Confirmation can take a few extra seconds. Refresh below to check again.",
    notFoundTitle: "This gift checkout link is no longer available",
    notFoundBody:
      "The link may be invalid or no longer active. Please ask the book's creator for a new link.",
    paidTitle: "Thank you! This coloring book is unlocked.",
    paidBody:
      "Your gift payment is complete. The coloring book is now unlocked for its creator in their Pictobook account.",
    receiptBookLabel: "Book",
    receiptAmountLabel: "Amount paid",
    receiptDateLabel: "Paid on",
    expiredTitle: "This gift checkout link has expired",
    expiredBody:
      "Gift checkout links stay valid for 7 days. Ask the creator to send you a fresh link.",
    expiredBodyWithTitle:
      "The gift link for “{{title}}” has expired. Ask the creator to send you a fresh link.",
    cancelBanner:
      "Payment was cancelled — nothing was charged. You can complete checkout whenever you're ready.",
    eyebrow: "Gift checkout",
    headingSponsorFull: "Sponsor the full {{count}}-page coloring book",
    headingUnlock: "Unlock this {{count}}-page coloring book",
    leadSponsorFull:
      "Review the cover and sample pages below. Once you complete payment, the remaining pages will be generated automatically and unlocked for the creator.",
    leadUnlock:
      "Review the cover and coloring pages below. Once you complete payment, the printable PDF will unlock immediately for the creator.",
    sponsorSampleNote:
      "{{shown}} sample pages shown · {{queued}} more pages will be generated as soon as you unlock it",
    samplePagesHeading: "Sample coloring pages ({{count}})",
    allPagesHeading: "Coloring pages ({{count}})",
    summaryHeading: "Order summary",
    baseLineItem: "Coloring book (first {{count}} pages)",
    extraPagesLineItem_one: "{{count}} extra page ({{unitPrice}} each)",
    extraPagesLineItem_other: "{{count}} extra pages ({{unitPrice}} each)",
    totalLabel: "Total",
    linkExpiresAt: "Link valid until {{date}}",
    notReadyTitle: "The creator is still updating this book",
    notReadyBody:
      "Checkout will open as soon as they finish reviewing the pages. Try refreshing in a moment.",
    refreshButton: "Refresh book status",
    versionChangedTitle: "This book was updated since the link was shared",
    versionChangedBody:
      "The creator edited the cover, dedication, or pages after creating this link. Please review the latest preview and total before paying.",
    versionChangedDiff:
      "Updated from {{oldPages}} pages ({{oldPrice}}) to {{newPages}} pages ({{newPrice}}).",
    confirmUpdatedCheckbox: "I've reviewed the updated book and total",
    versionConflictReloaded:
      "The book was just updated — we refreshed the latest preview and total for you to confirm.",
    payerNameLabel: "Your name (optional)",
    payerNamePlaceholder: "e.g. Grandma & Grandpa",
    giftMessageLabel: "Gift note for the creator (optional)",
    giftMessagePlaceholder:
      "e.g. Happy birthday! Can't wait to color together.",
    payWithStripe: "Pay {{price}} with Stripe",
    stripeHint:
      "Guest checkout via Stripe — no Pictobook account required. Stripe will send your receipt directly to your email.",
    checkoutStartError: "Could not start Stripe checkout. Please try again.",
  },
};
