export const fr = {
  common: {
    brandName: "Pictobook",
    needHelp: "Besoin d’aide ?",
    myBooks: "Mes livres",
    userBooks: "Livres de {{name}}",
    signOut: "Se déconnecter",
    pageNumber: "Page {{number}}",
    pageCount_one: "{{count}} page",
    pageCount_other: "{{count}} pages",
    photoCount_one: "{{count}} photo",
    photoCount_other: "{{count}} photos",
    dismiss: "Fermer le message",
    somethingWentWrong: "Une erreur est survenue. Veuillez réessayer.",
  },

  languageSwitcher: {
    label: "Langue",
    en: "English",
    fr: "Français",
  },

  pageTitles: {
    signIn: "Connexion",
    signUp: "Créer un compte",
    books: "Votre bibliothèque",
    bookDetails: "Détails du livre",
    photoSelection: "Choisir les photos",
    orderPages: "Ordre des pages",
    processing: "Création de votre livre",
    pageReview: "Vérifier les pages",
    bookPreview: "Aperçu du livre",
    bookResume: "Ouverture du livre",
    sharedBookPreview: "Aperçu partagé du livre",
    giftCheckout: "Paiement cadeau",
  },

  auth: {
    homeAriaLabel: "Accueil Pictobook",
    storyEyebrow: "Un peu plus de magie à la maison",
    storyHeadingStart: "Leurs plus beaux souvenirs, prêts à ",
    storyHeadingEmphasis: "colorier.",
    storyBody:
      "Transformez vos photos préférées en un livre de coloriage pensé rien que pour votre enfant.",
    pageCaptionLeft: "un jour inoubliable",
    pageCaptionRight: "créé rien que pour toi",
    storyFootnote: "Un souvenir unique né des histoires de votre famille",
    legalPrefix: "En continuant, vous acceptez nos ",
    legalTerms: "Conditions d’utilisation",
    legalAnd: " et notre ",
    legalPrivacy: "Politique de confidentialité",
    legalSuffix: ".",
    signIn: {
      kicker: "Bon retour",
      heading: "Vos livres vous attendent.",
      intro: "Connectez-vous pour reprendre là où vous en étiez.",
      toggleText: "Vous n’avez pas encore de compte ?",
      toggleLinkText: "Créer un compte",
    },
    signUp: {
      kicker: "Bienvenue",
      heading: "Donnez des couleurs à vos souvenirs.",
      intro: "Créez votre compte Pictobook — cela ne prend qu’un instant.",
      toggleText: "Vous avez déjà un compte ?",
      toggleLinkText: "Se connecter",
    },
  },

  wizard: {
    stepAriaLabel: "Étape {{current}} sur {{total}}",
    stepLabel: "Étape {{current}} sur {{total}}",
    createYourBook: "Créer votre livre",
  },

  errors: {
    generic: "Une erreur est survenue. Veuillez réessayer.",
    alphaAccessRequired:
      "Pictobook est actuellement accessible sur invitation. Contactez-nous si vous avez reçu une invitation.",
    bookLimitReached:
      "Vous avez déjà créé votre livre gratuit d’accès anticipé.",
    invalidPhotoCount: "Veuillez choisir entre {{min}} et {{max}} photos.",
  },

  stylePacks: {
    preschool: {
      label: "Maternelle",
      ageRange: "3 à 6 ans",
      description:
        "Grandes formes simples et contours épais, pensés pour les crayons de cire.",
    },
    elementary: {
      label: "Primaire",
      ageRange: "7 à 11 ans",
      description:
        "Décors plus riches et détails de livre illustré, parfaits pour les crayons de couleur.",
    },
  },

  coverTemplates: {
    "classic-storybook": {
      name: "Conte classique",
      tagline: "Cadre intemporel",
    },
    "crayon-doodle": {
      name: "Crayons & gribouillis",
      tagline: "Atelier créatif ludique",
    },
    "birthday-party": {
      name: "Anniversaire",
      tagline: "Ballons, fanions et gâteau",
    },
    christmas: {
      name: "Noël",
      tagline: "Sapin, cadeaux et décorations",
    },
    "cozy-winter": {
      name: "Hiver douillet",
      tagline: "Flocons, moufles et sapins",
    },
    "wildflower-meadow": {
      name: "Prairie fleurie",
      tagline: "Couronne de fleurs et papillons",
    },
    "starry-adventure": {
      name: "Aventure étoilée",
      tagline: "Fusée, lune et planètes",
    },
  },

  bookResume: {
    actions: {
      addPhotos: "Ajouter des photos →",
      viewProgress: "Voir l’avancement →",
      orderPages: "Organiser les pages →",
      choosePhotos: "Choisir les photos →",
      openBook: "Ouvrir le livre →",
      openPreview: "Voir l’aperçu →",
      reviewPages: "Vérifier les pages →",
      viewStatus: "Voir le statut →",
      open: "Ouvrir →",
    },
    statuses: {
      draft: "Brouillon",
      generatingRemaining: "Génération des pages restantes",
      inProgress: "En cours",
      readyToDownload: "Prêt à télécharger",
      previewReady: "Aperçu prêt",
      readyToReview: "Prêt à vérifier",
      cancelled: "Annulé",
      needsAttention: "Attention requise",
    },
    errorFallback: "Impossible d’ouvrir ce livre. Veuillez réessayer.",
    backToBookshelf: "← Retour à votre bibliothèque",
  },

  books: {
    heading: "Votre bibliothèque",
    sub: "Reprenez un livre en cours ou transformez de nouvelles photos en coloriages.",
    createCta: "Créer un livre →",
    limitNote_one:
      "L’accès anticipé inclut {{count}} livre gratuit — ouvrez le vôtre ci-dessous",
    limitNote_other:
      "L’accès anticipé inclut {{count}} livres gratuits — ouvrez les vôtres ci-dessous",
    infoCallout:
      "Vos photos restent privées. Vous choisissez quelles pages conserver avant de commander.",
    alphaEyebrow: "Accès anticipé sur invitation",
    alphaHeading: "Pictobook est actuellement sur invitation.",
    loadError: "Impossible de charger vos livres. Veuillez actualiser la page.",
    empty: {
      eyebrow: "Un livre créé à partir de vos souvenirs",
      heading: "Les histoires de votre famille méritent leur propre livre.",
      body: "Choisissez 5 à 30 photos. Nous générons gratuitement vos 5 premières pages en aperçu — puis débloquez votre livre de coloriage imprimable dès {{price}}.",
      check1: "Une page inspirée de chaque photo",
      check2: "Adapté aux enfants de 3 à 12 ans",
      check3: "Aperçu complet avant de commander",
      cta: "Commencer un livre →",
    },
    card: {
      childBookTitle: "Le livre de {{name}}",
      untitledBook: "Livre sans titre",
      createdFor: "Créé pour {{name}}",
      createdForWithAge: "Créé pour {{name}} · {{age}} ans",
      photosSelected_one: "{{count}} photo sélectionnée",
      photosSelected_other: "{{count}} photos sélectionnées",
      pagesApproved_one: "{{approved}} sur {{count}} page validée",
      pagesApproved_other: "{{approved}} sur {{count}} pages validées",
      pagesReadyToReview_one: "{{ready}} sur {{count}} page prête à vérifier",
      pagesReadyToReview_other:
        "{{ready}} sur {{count}} pages prêtes à vérifier",
      pagesReady_one: "{{ready}} sur {{count}} page prête",
      pagesReady_other: "{{ready}} sur {{count}} pages prêtes",
      downloadError:
        "Impossible de télécharger le PDF. Réessayez ou ouvrez le livre.",
      preparingPdf: "Préparation…",
      downloadPdf: "Télécharger le PDF",
      paperSizeAria: "Format du PDF",
      paperSizeLetter: "US Letter",
      paperSizeA4: "A4",
    },
  },

  bookDetails: {
    eyebrow: "Pour commencer, à qui est destiné ce livre ?",
    heading: "Donnez un titre à ce livre.",
    lead: "Ces informations nous aident à personnaliser la couverture et à choisir le niveau de détail adapté. Vous pourrez les modifier plus tard.",
    childNameLabel: "Prénom de l’enfant",
    childNamePlaceholder: "ex. Léa",
    childNameHint: "Il apparaîtra sur la couverture si vous le souhaitez.",
    bookTitleLabel: "Titre du livre",
    bookTitlePlaceholder: "ex. Notre été avec Léa",
    bookTitleHint: "Vous pourrez modifier le titre avant de commander.",
    styleLegend: "Style de coloriage",
    goToMyBooks: "Aller à Mes livres →",
    footerNote:
      "Choisissez {{min}} à {{max}} photos. Nous générons gratuitement vos {{preview}} premières pages en aperçu — puis débloquez dès {{basePrice}} (+ {{extraPrice}}/page supplémentaire).",
    creating: "Création…",
    submitCta: "Choisir les photos →",
  },

  photoSelection: {
    eyebrow: "Choisissez les souvenirs",
    heading: "Sélectionnez {{min}} à {{max}} photos.",
    lead: "Choisissez des photos nettes de votre famille, de vos animaux ou de vos lieux préférés. Chaque photo devient une page du livre.",
    uploadPrimary: "Choisir des photos sur votre appareil",
    uploadSecondary: "JPEG, PNG ou WEBP · 25 Mo max par photo",
    selectedPhotosAriaLabel: "Photos sélectionnées",
    previewAlt: "Aperçu de {{name}}",
    removeAriaLabel: "Retirer {{name}}",
    selectedCount_one: "{{count}} photo sélectionnée",
    selectedCount_other: "{{count}} photos sélectionnées",
    minMaxHint:
      "au moins {{min}}, jusqu’à {{max}} photos · {{preview}} premières pages gratuites en aperçu",
    freePreviewUnlock: "Aperçu gratuit · {{basePrice}} pour débloquer le PDF",
    fullBookSummaryStart:
      "{{preview}} premières pages gratuites · Livre complet ",
    fullBookSummaryEnd: " (ou {{basePrice}} pour {{preview}} pages)",
    privacyNote: "Toutes vos photos restent privées",
    uploadFailed: "L’envoi a échoué. Veuillez réessayer.",
    uploading: "Envoi en cours…",
    continueCta: "Organiser les pages →",
  },

  orderPages: {
    eyebrow: "Avant de lancer la création",
    heading: "Mettez vos souvenirs dans l’ordre.",
    leadWithRemainder:
      "Placez vos {{preview}} photos préférées en premier : nous générerons gratuitement ces {{preview}} pages en aperçu, et garderons les autres prêtes pour le déblocage.",
    leadNoRemainder:
      "Choisissez l’ordre des pages de votre livre. Utilisez les flèches pour déplacer un souvenir ; vous pourrez encore ajuster votre livre plus tard.",
    listAriaLabel: "Ordre des pages du livre",
    dividerLabel_one: "Générée après déblocage ({{count}} photo)",
    dividerLabel_other: "Générées après déblocage ({{count}} photos)",
    photoFallback: "Photo {{number}}",
    freePreviewBadge: "Aperçu gratuit",
    queuedBadge: "Générée après déblocage",
    moveUpAriaLabel: "Monter {{name}}",
    moveDownAriaLabel: "Descendre {{name}}",
    pageFallback: "la page {{number}}",
    noPhotos:
      "Impossible de charger l’ordre des photos. Revenez à l’étape précédente pour sélectionner vos photos à nouveau.",
    calloutRemainderStart: "Nous allons générer gratuitement vos ",
    calloutRemainderPreview: "{{preview}} premières pages en aperçu",
    calloutRemainderMid: " dès maintenant. Vos ",
    calloutRemainderCount_one: "{{count}} photo restante",
    calloutRemainderCount_other: "{{count}} photos restantes",
    calloutRemainderEnd:
      " sont conservées et seront générées automatiquement dès que vous débloquerez le livre complet de {{total}} pages.",
    calloutSingleStart: "Votre livre comprendra ",
    calloutSingleCount_one:
      "{{count}} page ainsi qu’une couverture personnalisée.",
    calloutSingleCount_other:
      "{{count}} pages ainsi qu’une couverture personnalisée.",
    calloutSingleEnd:
      " Vous pourrez vérifier chaque page avant de débloquer votre PDF.",
    footerNote:
      "La génération prend généralement quelques minutes. Nous vous préviendrons dès que ce sera prêt.",
    starting: "Lancement…",
    generatePreviewCta: "Générer l’aperçu de {{count}} pages",
    generateBookCta: "Générer le livre de {{count}} pages",
  },

  processing: {
    eyebrowRemainder: "Finalisation de votre livre complet",
    eyebrowPreview: "Aperçu gratuit",
    eyebrowDefault: "Création de votre livre",
    headingRemainder: "Création de vos pages restantes…",
    headingPreview: "Création de votre aperçu de 5 pages…",
    headingDefault: "Vos pages prennent forme.",
    leadRemainder:
      "Nous transformons le reste de vos photos en pages à colorier. Vos pages d’aperçu validées sont déjà enregistrées.",
    leadPreview_one:
      "Votre photo restante est enregistrée et prête dès que vous débloquerez le livre complet.",
    leadPreview_other:
      "Vos {{count}} photos restantes sont enregistrées et prêtes dès que vous débloquerez le livre complet.",
    leadDefault:
      "Nous transformons chaque photo en coloriage. Vous pouvez quitter cet écran et revenir à tout moment.",
    footerAttention:
      "Vous accéderez à la vérification dès que toutes les pages seront terminées — vous pourrez y remplacer les photos signalées.",
    footerDefault:
      "Vous accéderez à la vérification dès que toutes les pages seront terminées.",
    errorTitle: "Une erreur est survenue",
    errorFallback:
      "La création du livre a échoué. Veuillez essayer de créer un nouveau livre.",
    backToBooks: "Retour à mes livres",
    goToBooks: "Aller à mes livres",
    progressGroupAriaLabel: "{{completed}} sur {{total}} pages terminées",
    pagesFinished: "Pages terminées",
    progressBarAriaLabel: "Avancement de la création du livre",
    inProgress: "En cours",
    perPageAriaLabel: "Avancement page par page",
    calloutTitle: "Inutile de garder cet onglet ouvert.",
    calloutBody:
      " Les pages restantes peuvent se terminer pendant que vous faites autre chose.",
    stages: {
      queued: "En attente",
      checkingPhoto: "Analyse de la photo…",
      drawing: "Dessin en cours…",
      checkingQuality: "Contrôle qualité…",
      polishingLines: "Finition des traits…",
      ready: "Prête",
      needsNewPhoto: "Autre photo requise",
      needsReview: "À vérifier",
    },
    summary: {
      starting: "Démarrage de votre livre…",
      wrappingUp: "Finalisation de votre livre…",
      lastPage: "Finition de la dernière page…",
      working_one: "Création de {{count}} page en cours",
      working_other: "Création de {{count}} pages en cours",
      done: "{{count}} terminée(s)",
      queued: "{{count}} en attente",
    },
  },

  pageReview: {
    eyebrow: "Vérifiez vos pages",
    headingDetail: "Vérifier cette page",
    headingGrid: "Vérifiez chaque page avant de continuer.",
    lead: "Validez les pages que vous souhaitez conserver ou retirez-les du livre. Vous pouvez réintégrer une page retirée à tout moment pendant la vérification.",
    queuedNote_one:
      "Votre autre photo ({{count}}) est enregistrée et prête dès le déblocage.",
    queuedNote_other:
      "Vos {{count}} autres photos sont enregistrées et prêtes dès le déblocage.",
    capBanner:
      "Vous avez utilisé vos {{count}} révisions pour ce livre — notre équipe peut vous aider si une page nécessite encore un ajustement.",
    capBannerPreview:
      "Vous avez utilisé votre révision gratuite d’aperçu — débloquez le livre complet pour obtenir davantage de révisions.",
    refreshError:
      "Impossible d’actualiser vos pages. Affichage de la dernière version chargée.",
    loading: "Chargement de vos pages…",
    loadError: "Impossible de charger ce livre. Essayez d’actualiser la page.",
    gridAriaSelecting: "Sélectionner des pages à valider",
    gridAriaDefault: "Pages du livre",
    footerCount_one: "{{count}} page dans le livre.",
    footerCount_other: "{{count}} pages dans le livre.",
    footerApproveHint: " Validez les pages incluses pour continuer.",
    footerAddHint: " Ajoutez une page pour continuer.",
    continueCta: "Continuer →",
    continueReasonBulk: "Veuillez patienter pendant la validation des pages.",
    continueReasonEmpty: "Conservez au moins une page pour continuer.",
    continueReasonRemaining_one:
      "Validez ou retirez la dernière page restante pour continuer.",
    continueReasonRemaining_other:
      "Validez ou retirez les {{count}} pages restantes pour continuer.",
    addPhotosInvalidType: "Veuillez choisir des photos JPEG, PNG ou WebP.",
    addPhotosTooMany_one:
      "Vous pouvez ajouter jusqu’à {{count}} photo supplémentaire ({{max}} pages max par livre).",
    addPhotosTooMany_other:
      "Vous pouvez ajouter jusqu’à {{count}} photos supplémentaires ({{max}} pages max par livre).",
    addPhotosFailed: "Impossible d’ajouter ces photos. Veuillez réessayer.",
    bulk: {
      approving: "Validation des pages…",
      approveSelected: "Valider la sélection ({{count}})",
      cancelSelection: "Annuler la sélection",
      selectToApprove: "Sélectionner des pages à valider",
      addingPhotos: "Ajout des photos…",
      addPhotos: "+ Ajouter des photos",
      checkingAndApproving:
        "Vérification et validation des pages sélectionnées.",
      approvedCount_one: "{{count}} page validée.",
      approvedCount_other: "{{count}} pages validées.",
      skipped_one:
        "Une page sélectionnée a été ignorée car elle a changé entre-temps.",
      skipped_other:
        "{{count}} pages sélectionnées ont été ignorées car elles ont changé entre-temps.",
      confirmError: "Impossible de confirmer votre sélection. Réessayez.",
      partialApproved: "{{approved}} sur {{total}} pages validées dans ce lot.",
      stillNeedsApproval_one: " Une page reste à valider.",
      stillNeedsApproval_other: " {{count}} pages restent à valider.",
      tryAgainIndividually:
        " Réessayez ou vérifiez ces pages individuellement.",
    },
    card: {
      openApprovedAria: "Ouvrir la page validée",
      openWithStatusAria: "Page {{number}} — {{status}}",
      openDefaultAria: "Ouvrir la vérification de la page",
      statusRemoved: "Retirée",
      statusMaking: "Création en cours…",
      statusReplacePhoto: "Remplacer la photo",
      statusNeedsRetry: "À relancer",
      statusApproved: "Validée",
    },
    detail: {
      backToAll: "← Retour à toutes les pages",
      statusRemoved: "Retirée du livre",
      statusUploading: "Envoi de la photo…",
      statusMakingNew: "Création d’une nouvelle version…",
      statusApproved: "Validée",
      statusNeedsNewPhoto: "Autre photo requise",
      statusNeedsRetry: "À relancer",
      originalPhotoAlt: "Votre photo d’origine",
      candidateAlt: "Proposition de page à colorier",
      previewOriginal: "Votre photo d’origine",
      previewCandidate: "Aperçu de la page à colorier",
      showPage: "Voir la page",
      compareWithPhoto: "Comparer avec la photo",
      saving: "Enregistrement…",
      removeFromBook: "Retirer du livre",
      keepThisPage: "Conserver cette page",
      startingNewVersion: "Lancement d’une nouvelle version…",
      tryAnotherVersion: "Essayer une autre version",
      tryAgain: "Réessayer",
      contactSupport: "Contacter le support",
      uploadingPhoto: "Envoi de la photo…",
      uploadDifferentPhoto: "Choisir une autre photo",
    },
    terminalReasons: {
      too_blurry:
        "Cette photo est un peu trop floue pour obtenir un tracé net. Essayez une photo plus nette.",
      too_dark:
        "Cette photo est trop sombre pour bien distinguer les détails. Essayez une photo plus lumineuse.",
      too_cluttered:
        "L’arrière-plan est trop chargé pour créer des traits de coloriage nets. Essayez une photo avec un fond plus simple.",
      face_occluded:
        "Une partie du visage est cachée ou coupée. Essayez une photo où les visages sont bien visibles.",
      too_many_subjects:
        "Il y a trop de personnes ou d’éléments sur cette photo pour une seule page à colorier. Essayez une photo avec moins de sujets.",
      unsafe_content:
        "Nous ne pouvons pas utiliser cette photo pour un livre de coloriage pour enfants. Veuillez en choisir une autre.",
      low_resolution:
        "La résolution de cette photo est trop faible pour une impression nette. Essayez une photo de meilleure qualité.",
      no_clear_subject:
        "Nous n’avons pas identifié de sujet principal clair sur cette photo. Essayez une photo plus rapprochée des personnes ou de la scène à colorier.",
      generation_unsuitable:
        "Cette photo n’a pas pu être convertie proprement en coloriage. Essayez une autre photo.",
    },
  },

  bookPreview: {
    defaultCoverTitle: "Mon livre de coloriage",
    eyebrow: "Votre livre, du début à la fin",
    heading: "Feuilletez votre livre.",
    leadEmpty:
      "Ajoutez une page lors de la vérification pour créer votre PDF imprimable.",
    leadNeedsApproval:
      "Validez chaque page incluse lors de la vérification pour débloquer votre PDF imprimable.",
    leadReadyToPrint_one:
      "Couverture, {{count}} page à colorier et page de dédicace finale — prêt à imprimer.",
    leadReadyToPrint_other:
      "Couverture, {{count}} pages à colorier et page de dédicace finale — prêt à imprimer.",
    leadPreviewWithQueued_one:
      "Votre aperçu gratuit de {{pages}} pages est prêt, avec {{count}} photo supplémentaire en attente de déblocage.",
    leadPreviewWithQueued_other:
      "Votre aperçu gratuit de {{pages}} pages est prêt, avec {{count}} photos supplémentaires en attente de déblocage.",
    leadReadyToUnlock_one:
      "Couverture, {{count}} page à colorier et page de dédicace finale — prêt à débloquer.",
    leadReadyToUnlock_other:
      "Couverture, {{count}} pages à colorier et page de dédicace finale — prêt à débloquer.",
    cancelBanner:
      "Le paiement a été annulé — vos modifications de couverture et vos photos sont toujours enregistrées. Vous pouvez débloquer votre livre dès que vous êtes prêt.",
    loading: "Chargement de votre livre…",
    loadError: "Impossible de charger ce livre. Essayez d’actualiser la page.",
    noPages: "Aucune page pour le moment",
    coverSectionHeading: "Couverture et page de dédicace",
    coverSectionLead:
      "Choisissez un thème de couverture, en noir et blanc (à colorier) ou en couleurs douces, et ajoutez si vous le souhaitez un petit mot souvenir au dos. Vos modifications sont enregistrées automatiquement lors du téléchargement du PDF.",
    coverTemplateLabel: "Modèle de couverture",
    coverPrintStyleAria: "Style d’impression de la couverture",
    colorModeBw: "Noir & blanc (à colorier)",
    colorModeColor: "Couleurs douces",
    chooseCoverTemplateAria: "Choisir un modèle de couverture",
    bookTitleLabel: "Titre du livre",
    childNameLabel: "Prénom de l’enfant (facultatif)",
    childNamePlaceholder: "ex. Léa",
    dedicationNoteLabel: "Dédicace en dernière page (facultatif)",
    dedicationNotePlaceholder:
      "ex. Joyeux 5e anniversaire ! Nous avons adoré transformer nos plus beaux souvenirs d’été en livre pour toi.",
    dedicationFromLabel: "Signé par (facultatif)",
    dedicationFromPlaceholder: "ex. Avec tout notre amour, Maman & Papa",
    saving: "Enregistrement…",
    saveCoverAndNote: "Enregistrer la couverture et la dédicace",
    saved: "Enregistré",
    saveError:
      "Impossible d’enregistrer vos modifications. Veuillez réessayer.",
    interiorHeading: "Pages intérieures à colorier",
    actionPanelAria: "Débloquer ou télécharger votre livre",
    confirmingPaymentTimeout: "Confirmation du paiement toujours en cours…",
    confirmingPayment: "Confirmation de votre paiement…",
    confirmingPaymentTimeoutCopy:
      "La confirmation peut prendre quelques secondes supplémentaires. Actualisez ci-dessous pour vérifier à nouveau.",
    confirmingPaymentCopy:
      "Veuillez patienter un instant pendant que Stripe confirme votre commande.",
    checkPaymentStatus: "Vérifier le statut du paiement",
    preparingPdf: "Préparation de votre PDF…",
    retryPdfDownload: "Réessayer le téléchargement du PDF",
    downloadPrintablePdf: "Télécharger le PDF imprimable",
    paperSizeLabel: "Format de papier",
    paperSizeAria: "Choisir le format du PDF",
    paperSizeLetter: "US Letter",
    paperSizeA4: "A4",
    printTipsLabel: "Conseils d’impression :",
    printTipsLetter:
      " Format US Letter (21,6 × 27,9 cm) · Imprimez à taille réelle (100 %) ou ajusté à la page",
    printTipsA4:
      " Format A4 (21 × 29,7 cm) · Imprimez à taille réelle (100 %) ou ajusté à la page",
    pdfNotReady:
      "Votre livre n’est pas encore prêt à être téléchargé. Vérifiez que chaque page incluse est bien validée.",
    pdfTooLarge: "Ce livre est trop volumineux pour être téléchargé en PDF.",
    pdfDownloadError:
      "Impossible de télécharger votre PDF. Veuillez réessayer.",
    checkoutStartError: "Impossible de lancer le paiement. Veuillez réessayer.",
    redirectingCheckout: "Redirection vers le paiement…",
    unlockFullBook: "Débloquer le livre complet ({{count}} pages) — {{price}}",
    unlockFullBookSub_one:
      "Génère votre dernière page restante dès le paiement, puis débloque le PDF complet.",
    unlockFullBookSub_other:
      "Génère vos {{count}} pages restantes dès le paiement, puis débloque le PDF complet.",
    unlockPreviewOnly: "Uniquement ces {{count}} pages — {{price}}",
    unlockPreviewOnlySub_one:
      "Ignorez la photo restante et téléchargez votre PDF de {{pages}} pages dès maintenant.",
    unlockPreviewOnlySub_other:
      "Ignorez les {{count}} photos restantes et téléchargez votre PDF de {{pages}} pages dès maintenant.",
    unlockAndDownload:
      "Débloquer et télécharger le PDF ({{count}} pages) — {{price}}",
    unlockSingleSub:
      "Paiement unique. PDF imprimable instantané au format A4 (21 × 29,7 cm) ou US Letter.",
    backToReview: "Retour à la vérification des pages",
    frontCoverCaptionColor: "Page 1 · Couverture (Couleurs douces)",
    frontCoverCaptionBw: "Page 1 · Couverture (Noir & blanc à colorier)",
    coverFrameAlt: "Cadre de couverture {{name}}",
    coverSubtitleForChild: "Un livre de coloriage pour {{name}}",
    coverSubtitleDefault: "Un livre de coloriage personnalisé",
    backCoverCaption: "Dernière page · Dédicace",
    belongsTo: "Ce livre de coloriage appartient à",
    withLoveFrom: "Avec amour, {{name}}",
    keepsakeSubtitle: "Un livre de coloriage souvenir",
    coloredBy: "Colorié par",
    age: "Âge",
    date: "Date",
    crayons: "Crayons de cire",
    markers: "Feutres",
    coloredPencils: "Crayons de couleur",
    madeWithColophon: "Créé avec pictobook.app · {{year}}",
    reader: {
      originalPhotoAlt: "Photo d’origine pour la page {{number}}",
      coloringArtworkAlt: "Coloriage de la page {{number}}",
      previousPage: "← Page précédente",
      pageOf: "Page {{current}} sur {{total}}",
      nextPage: "Page suivante →",
      referenceLabel: "Photo d’origine · référence",
    },
    share: {
      heading: "Partager un aperçu en lecture seule",
      description:
        "Envoyez à vos proches un lien privé pour feuilleter la couverture, la dédicace et les coloriages sans connexion et sans exposer vos photos d’origine.",
      linkAria: "Lien d’aperçu en lecture seule",
      copyLink: "Copier le lien",
      copied: "Copié !",
      rotateLink: "Générer un nouveau lien",
      revokeLink: "Révoquer le lien",
      createLink: "Créer un lien d’aperçu",
      creating: "Création du lien…",
      error:
        "Impossible de mettre à jour votre lien d’aperçu. Veuillez réessayer.",
    },
    gift: {
      heading: "Faire payer par un proche (Lien cadeau)",
      description:
        "Créez un lien de paiement à partager pour qu’un proche puisse débloquer ce livre pour vous sans se connecter à votre compte.",
      modeAria: "Choisir l’option du livre à offrir",
      modeFullBook: "Livre complet de {{count}} pages ({{price}})",
      modePreviewOnly: "{{count}} pages d’aperçu ({{price}})",
      linkAria: "Lien de paiement cadeau à partager",
      copyLink: "Copier le lien cadeau",
      createLink: "Créer un lien de paiement cadeau",
      createNewLink: "Créer un nouveau lien cadeau",
      creating: "Création du lien…",
      expiryNote: "Le lien reste valable 7 jours.",
      createError:
        "Impossible de créer un lien de paiement cadeau. Veuillez réessayer.",
      paidByName: "Offert par {{name}}",
      paidAsGift: "Payé en cadeau",
    },
  },

  sharedPreview: {
    loading: "Chargement de l’aperçu partagé…",
    notFoundTitle: "Ce lien d’aperçu n’est plus disponible",
    notFoundBody:
      "Le créateur a peut-être révoqué ou remplacé ce lien. Demandez-lui un nouveau lien d’aperçu.",
    eyebrow: "Aperçu partagé du livre de coloriage",
    previewCountBadge: "Aperçu : {{shown}} sur {{total}} pages",
    pageCountBadge_one: "{{count}} page à colorier",
    pageCountBadge_other: "{{count}} pages à colorier",
    readOnlyBadge: "Aperçu en lecture seule",
    pagesHeading: "Pages à colorier",
    openPageAria: "Afficher la page {{number}} en grand",
    closePreview: "Fermer l’aperçu de la page",
  },

  giftCheckout: {
    loading: "Chargement du paiement cadeau…",
    confirmingTitle: "Confirmation de votre paiement…",
    confirmingBody:
      "Veuillez patienter un instant pendant que Stripe confirme votre cadeau et débloque le livre pour son créateur.",
    confirmingTimeoutTitle: "Confirmation du paiement toujours en cours…",
    confirmingTimeoutBody:
      "La confirmation peut prendre quelques secondes supplémentaires. Actualisez ci-dessous pour vérifier à nouveau.",
    notFoundTitle: "Ce lien de paiement cadeau n’est plus disponible",
    notFoundBody:
      "Ce lien est peut-être invalide ou n’est plus actif. Demandez un nouveau lien au créateur du livre.",
    paidTitle: "Merci ! Ce livre de coloriage est débloqué.",
    paidBody:
      "Votre paiement cadeau est confirmé. Le livre de coloriage est désormais débloqué pour son créateur dans son compte Pictobook.",
    receiptBookLabel: "Livre",
    receiptAmountLabel: "Montant payé",
    receiptDateLabel: "Payé le",
    expiredTitle: "Ce lien de paiement cadeau a expiré",
    expiredBody:
      "Les liens de paiement cadeau restent valables 7 jours. Demandez un nouveau lien au créateur.",
    expiredBodyWithTitle:
      "Le lien cadeau pour « {{title}} » a expiré. Demandez un nouveau lien au créateur.",
    cancelBanner:
      "Le paiement a été annulé — aucun montant n’a été débité. Vous pourrez finaliser le paiement dès que vous serez prêt.",
    eyebrow: "Paiement cadeau",
    headingSponsorFull: "Offrir le livre complet de {{count}} pages",
    headingUnlock: "Débloquer ce livre de coloriage de {{count}} pages",
    leadSponsorFull:
      "Consultez la couverture et les pages d’exemple ci-dessous. Dès le paiement confirmé, les pages restantes seront générées automatiquement et débloquées pour le créateur.",
    leadUnlock:
      "Consultez la couverture et les coloriages ci-dessous. Dès le paiement confirmé, le PDF imprimable sera immédiatement débloqué pour le créateur.",
    sponsorSampleNote:
      "{{shown}} pages d’exemple affichées · {{queued}} pages supplémentaires seront générées dès le déblocage",
    samplePagesHeading: "Pages d’exemple ({{count}})",
    allPagesHeading: "Pages à colorier ({{count}})",
    summaryHeading: "Récapitulatif",
    baseLineItem: "Livre de coloriage ({{count}} premières pages)",
    extraPagesLineItem_one:
      "{{count}} page supplémentaire ({{unitPrice}}/page)",
    extraPagesLineItem_other:
      "{{count}} pages supplémentaires ({{unitPrice}}/page)",
    totalLabel: "Total",
    linkExpiresAt: "Lien valable jusqu’au {{date}}",
    notReadyTitle: "Le créateur est encore en train de modifier ce livre",
    notReadyBody:
      "Le paiement sera disponible dès que toutes les pages auront été validées. Actualisez dans un instant.",
    refreshButton: "Actualiser le statut du livre",
    versionChangedTitle: "Ce livre a été modifié depuis l’envoi du lien",
    versionChangedBody:
      "Le créateur a modifié la couverture, la dédicace ou les pages après avoir créé ce lien. Vérifiez le dernier aperçu et le montant avant de payer.",
    versionChangedDiff:
      "Mis à jour de {{oldPages}} pages ({{oldPrice}}) à {{newPages}} pages ({{newPrice}}).",
    confirmUpdatedCheckbox: "J’ai vérifié le livre mis à jour et le total",
    versionConflictReloaded:
      "Le livre vient d’être modifié — nous avons actualisé le dernier aperçu et le montant à confirmer.",
    payerNameLabel: "Votre nom (facultatif)",
    payerNamePlaceholder: "ex. Mamie & Papi",
    giftMessageLabel: "Petit mot pour le créateur (facultatif)",
    giftMessagePlaceholder:
      "ex. Joyeux anniversaire ! Hâte de colorier ensemble.",
    payWithStripe: "Payer {{price}} avec Stripe",
    stripeHint:
      "Paiement invité via Stripe — aucun compte Pictobook requis. Stripe enverra votre reçu directement à votre adresse e-mail.",
    checkoutStartError:
      "Impossible de lancer le paiement Stripe. Veuillez réessayer.",
  },
};
