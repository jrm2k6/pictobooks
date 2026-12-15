export const en = {
  common: {
    brandName: "Pictobook",
    needHelp: "Need help?",
    cookieSettings: "Cookie settings",
    myBooks: "My books",
    myGifts: "Gifts",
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

  cookieBanner: {
    regionLabel: "Cookie preferences",
    title: "Your cookie choices",
    description:
      "Essential cookies keep Pictobook working, and our cookieless analytics stay privacy-friendly. Optional marketing cookies (Meta) help us measure ads and are only loaded if you accept.",
    policyLink: "Cookie Policy",
    accept: "Accept",
    decline: "Decline",
    close: "Close",
    statusGranted: "Current choice: optional marketing cookies enabled.",
    statusDenied: "Current choice: optional marketing cookies declined.",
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
    buyGift: "Give a Pictobook gift",
    sentGifts: "Gifts you've sent",
    giftConfirmation: "Gift voucher",
    redeemGift: "Redeem a gift",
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
    haveGiftCode: "Have a gift code?",
    redeemGiftLink: "Redeem it here →",
    giftBanner: {
      sectionAria: "Available gift vouchers",
      eyebrow: "Gift ready to use",
      readyWithBuyer:
        "You have a {{count}}-page gift from {{buyer}} ready to use",
      ready: "You have a {{count}}-page gift ready to use",
      startCta: "Start your gifted book →",
    },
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
    giftIncluded: "Included in your gift: up to {{count}} pages",
    giftIncludedWithBuyer:
      "Included in {{buyer}}'s gift: up to {{count}} pages",
    giftIncludedSummary:
      "Included in your gift (up to {{count}} pages · $0.00)",
    overLimitError:
      "You've selected {{count}} photos, which is {{excess}} over the {{max}}-photo limit. Remove {{excess}} photo(s) to continue.",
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
    voucher: {
      eyebrow: "Gift voucher ready",
      readyTitleWithBuyer:
        "Unlock with {{buyer}}'s gift (up to {{count}} pages)",
      readyTitle: "Unlock with your gift (up to {{count}} pages)",
      readyCopy:
        "Your gift covers all {{total}} pages of this coloring book — no payment needed.",
      readyCopyWithQueued:
        "Your gift covers all {{total}} pages and will start generating the remaining {{queued}} pages right away.",
      unlockWithBuyerCta: "Unlock with {{buyer}}'s gift — Free ({{zeroPrice}})",
      unlockCta: "Unlock with gift — Free ({{zeroPrice}})",
      redeeming: "Unlocking your gift…",
      overLimitTitle: "Your gift covers up to {{giftPages}} pages",
      overLimitBody:
        "Your gift covers up to {{giftPages}} pages; this book has {{bookPages}}. Remove {{excess}} page(s) in Review to unlock for free, or pay normally below.",
      overLimitPreviewFallbackBody:
        "Your gift covers up to {{giftPages}} pages, while this full book has {{bookPages}}. You can unlock the {{previewPages}} preview pages for free with your gift, or pay normally below for the full book.",
      unlockPreviewOnlyCta:
        "Unlock {{count}} preview pages with gift — Free ({{zeroPrice}})",
      trimInReviewCta: "Remove pages in Review",
      overLimitError:
        "This book has {{bookPages}} pages, which exceeds your {{giftPages}}-page gift limit.",
      alreadyRedeemedError:
        "This gift voucher has already been used on another book.",
      redeemError:
        "We couldn't apply your gift voucher right now. Please try again.",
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

  giftVoucherStatus: {
    pending_payment: "Pending payment",
    active: "Ready to claim",
    claimed: "Claimed",
    redeemed: "Redeemed",
    expired: "Expired",
    refunded: "Refunded",
    disputed: "Disputed",
  },

  buyGift: {
    eyebrow: "Prepaid gift voucher",
    heading: "Give a personalized coloring book",
    lead: "Pick the book size, add a personal note, and receive a shareable link and printable gift card right after payment — so they can turn their own favorite family photos into coloring pages.",
    cancelBanner:
      "Checkout was cancelled — you haven't been charged. Adjust your gift below whenever you're ready.",
    resumeBanner:
      "Welcome back! Your gift selections were saved — review below and click Continue to payment.",
    sizeHeading: "Choose book size",
    currencyLabel: "Currency",
    customPagesLabel: "Or fine-tune ({{min}}–{{max}} pages)",
    decreasePages: "Decrease page count",
    increasePages: "Increase page count",
    personalizeHeading: "Personalize your gift",
    buyerNameLabel: "Your name",
    buyerNamePlaceholder: "e.g. Grandma & Grandpa",
    recipientNameLabel: "Recipient's name (optional)",
    recipientNamePlaceholder: "e.g. Leo & Maya",
    giftMessageLabel: "Personal message (optional)",
    giftMessagePlaceholder:
      "e.g. Happy birthday! Turn your favorite adventures into a coloring book.",
    deliveryHeading: "How would you like to deliver it?",
    deliverySelfTitle: "Share link or print card myself",
    deliverySelfDesc:
      "Get a shareable link, code, and printable gift card immediately.",
    deliveryEmailTitle: "Also email the recipient",
    deliveryEmailDesc:
      "We'll send a warm gift email right away, plus you still get the printable card.",
    recipientEmailLabel: "Recipient's email",
    recipientEmailPlaceholder: "parent@example.com",
    baseLineItem: "Coloring book gift (first {{count}} pages)",
    extraPagesLineItem_one: "{{count}} extra page ({{unitPrice}} each)",
    extraPagesLineItem_other: "{{count}} extra pages ({{unitPrice}} each)",
    totalLabel: "Total",
    continueToPayment: "Continue to payment · {{price}}",
    redirectingCheckout: "Redirecting to Stripe…",
    signInNote:
      "You'll sign in or create a quick account before payment so you can always access and reprint your gift.",
    refundNote: "Refundable only while unredeemed; no cash value.",
    preview: {
      ariaLabel: "Live gift card preview",
      caption: "Live gift card preview",
      kicker: "A special gift for you",
      title: "Custom Coloring Book",
      upToPages: "Up to {{count}} coloring pages",
      toLabel: "For:",
      fromLabel: "From:",
      defaultRecipient: "Someone special",
      defaultBuyer: "Your name",
      defaultMessage:
        "Turn your favorite family photos into a one-of-a-kind coloring book!",
      codeLabel: "Gift code",
    },
    perks: {
      instant: "Shareable link and printable keepsake card ready right away",
      printable: "Recipient chooses their own photos and prints at home",
      noExpiry: "Unlocks their coloring book for $0.00 at checkout",
    },
    validation: {
      invalidPageCount: "Please choose between 5 and 30 pages.",
      invalidCurrency: "Please select USD or EUR.",
      buyerNameRequired:
        "Please enter your name so they know who the gift is from.",
      nameTooLong: "Please keep names under 80 characters.",
      messageTooLong: "Please keep your message under 500 characters.",
      recipientEmailRequired: "Please enter the recipient's email address.",
      recipientEmailInvalid: "Please enter a valid email address.",
    },
    errors: {
      rateLimited:
        "You've started several gift checkouts recently. Please wait a few minutes before trying again.",
      checkoutStartFailed: "Could not start Stripe checkout. Please try again.",
    },
  },

  sentGifts: {
    heading: "Gifts you've sent",
    subtitle:
      "Copy redemption links, reprint keepsake gift cards, or check whether your gifts have been claimed.",
    buyGiftCta: "Buy a gift",
    buyFirstGiftCta: "Send your first gift",
    loading: "Loading your sent gifts…",
    errorTitle: "Couldn't load your gifts",
    errorBody: "Please try again in a moment.",
    retry: "Try again",
    emptyTitle: "No gifts sent yet",
    emptyBody:
      "Give a personalized Pictobook coloring book for a birthday, holiday, or just because.",
    noRecipientName: "a special recipient",
    giftFor: "Gift for {{recipient}}",
    upToPages: "Up to {{count}} pages",
    copyLink: "Copy link",
    linkCopied: "Copied!",
    viewCard: "View & print card",
    viewDetails: "View details",
  },

  giftConfirmation: {
    loading: "Loading your gift voucher…",
    notFoundTitle: "Gift voucher not found",
    notFoundBody:
      "We couldn't find this gift voucher in your account. Check your Sent Gifts list to see all purchases.",
    backToGifts: "Back to sent gifts",
    pendingTitle: "Confirming your payment…",
    pendingBody:
      "Stripe is finalizing your payment. Your shareable gift link, code, and printable card will appear automatically in a few seconds.",
    pendingTimeoutTitle: "Still waiting for payment confirmation",
    pendingTimeoutBody:
      "Your payment may still be processing. Refresh below in a moment or check back from your Sent Gifts page.",
    refreshStatus: "Refresh status",
    successBannerTitle: "Your gift is ready!",
    successBannerBody:
      "Share the link below, hand over the printed gift card, or let the recipient open their gift email.",
    heading: "Your Pictobook gift voucher",
    headingForRecipient: "Gift voucher for {{name}}",
    lead: "The recipient can claim this voucher once and create a personalized coloring book at no cost.",
    printCard: "Print gift card",
    shareLinkHeading: "Shareable redemption link",
    shareLinkDesc:
      "Send this link by text, WhatsApp, or email so they can claim their gift in one click.",
    copyLink: "Copy link",
    copied: "Copied!",
    codeHeading: "Gift code",
    codeDesc:
      "They can also type this code on Pictobook to claim their coloring book.",
    copyCode: "Copy code",
    emailHeading: "Recipient email delivery",
    emailRecipient: "Recipient: {{email}}",
    emailSentAt: "Sent {{date}}",
    emailPending: "Sending shortly",
    resendCount: "resent {{count}} of {{max}}",
    resendEmail: "Resend email",
    resending: "Sending…",
    resendSuccess: "Gift email resent!",
    resendCooldown: "Please wait a minute before resending the email.",
    resendLimitReached: "You've reached the maximum of {{max}} email resends.",
    resendNotAvailable:
      "This gift can no longer be resent because it has already been claimed or updated.",
    resendFailed: "Couldn't resend the email right now. Please try again.",
    printableHeading: "Printable gift card",
    printableDesc:
      "Print this keepsake card to tuck into a birthday envelope or hand over in person.",
    cardTagline:
      "Turn your favorite family photos into a printable coloring book",
    howToRedeem: "How to redeem",
    visitToRedeem: "Visit {{url}} and enter your code",
    statusNotice: {
      claimed: {
        title: "This gift has been claimed",
        body: "The recipient has claimed this voucher to their Pictobook account and can create their coloring book whenever they're ready. Sharing and printing are disabled now that the gift is claimed.",
      },
      redeemed: {
        title: "This gift has been redeemed",
        body: "The recipient has used this voucher to unlock their personalized coloring book.",
      },
      refunded: {
        title: "This gift has been refunded",
        body: "This voucher has been refunded and can no longer be claimed or redeemed.",
      },
      disputed: {
        title: "This gift is under payment dispute",
        body: "This voucher is currently suspended due to a payment dispute and cannot be claimed or redeemed.",
      },
      expired: {
        title: "This checkout expired",
        body: "Payment was not completed before checkout expired, so this voucher was never activated.",
      },
      default: {
        title: "Gift voucher no longer active",
        body: "This voucher is no longer available to share or print.",
      },
    },
  },

  redeemGift: {
    loading: "Opening your gift…",
    claimCta: "Claim gift & start book",
    claiming: "Claiming your gift…",
    signInToClaim: "Sign in to claim your gift",
    signUpToClaim: "Create a free account",
    startGiftedBook: "Start your gifted book →",
    goToBookshelf: "Go to my bookshelf",
    buyAGift: "Give a Pictobook gift",
    entry: {
      eyebrow: "Redeem a gift",
      heading: "Have a Pictobook gift code?",
      lead: "Enter the gift code from your email or printed card to unwrap your personalized coloring book.",
      codeLabel: "Gift code",
      codePlaceholder: "PICTO-XXXX-XXXX",
      submitCta: "Open gift",
      codeHint: "Codes look like PICTO-7K9M-4X2P (not case-sensitive).",
      codeRequired: "Please enter your gift code.",
    },
    card: {
      kicker: "A special gift for you",
      upToPages: "Up to {{count}} coloring pages",
      heading: "You've received a custom coloring book!",
      headingForRecipient: "A custom coloring book for {{name}}!",
      subtitleFromBuyer:
        "{{buyer}} gifted you a personalized coloring book with up to {{count}} pages.",
      subtitle:
        "Someone special gifted you a personalized coloring book with up to {{count}} pages.",
      perkPages: "Choose up to {{count}} of your own favorite family photos",
      perkFree: "Unlocks your printable coloring book for free ($0.00)",
      perkPrint: "Print at home on US Letter or A4 paper",
    },
    claimedSuccess: {
      badge: "Gift claimed!",
      heading: "Your gift is in your account",
      bodyWithBuyer:
        "Your {{count}}-page coloring book gift from {{buyer}} is ready whenever you are.",
      body: "Your {{count}}-page coloring book gift is ready whenever you are.",
    },
    alreadyOwned: {
      badge: "Already in your account",
      heading: "This gift is waiting in your account",
      bodyWithBuyer:
        "You've already claimed {{buyer}}'s {{count}}-page gift — start your book whenever you're ready.",
      body: "You've already claimed this {{count}}-page gift — start your book whenever you're ready.",
    },
    notFound: {
      title: "We couldn't find that gift",
      body: "Double-check the gift link or code and try again. If someone sent you a card, make sure all characters match.",
      tryAnotherCode: "Enter a gift code",
    },
    status: {
      claimed: {
        title: "This gift has already been claimed",
        body: "Someone has already added this gift voucher to their Pictobook account.",
        signInIfYours: "Sign in if you claimed it",
      },
      redeemed: {
        title: "This gift has already been used",
        body: "This gift voucher was already redeemed to unlock a coloring book.",
      },
      refunded: {
        title: "This gift is no longer available",
        body: "This gift voucher has been refunded and can no longer be claimed or redeemed.",
      },
      disputed: {
        title: "This gift is currently unavailable",
        body: "This gift voucher has been suspended and cannot be claimed or redeemed.",
      },
      expired: {
        title: "This gift link has expired",
        body: "This gift voucher was not activated and can no longer be claimed.",
      },
      default: {
        title: "This gift is no longer available",
        body: "This gift voucher cannot be claimed right now.",
      },
    },
    errors: {
      alreadyClaimed: "This gift has already been claimed by another account.",
      alreadyRedeemed: "This gift has already been redeemed.",
      notClaimable: "This gift is no longer available to claim.",
      claimFailed: "We couldn't claim your gift right now. Please try again.",
    },
  },
};
