export const fr = {
  common: {
    brandName: "Pictobook",
    needHelp: "Besoin d’aide ?",
    cookieSettings: "Gérer les cookies",
    myBooks: "Mes livres",
    myGifts: "Cadeaux",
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

  cookieBanner: {
    regionLabel: "Préférences de cookies",
    title: "Vos choix en matière de cookies",
    description:
      "Les cookies essentiels assurent le fonctionnement de Pictobook et notre mesure d'audience reste sans cookies. Les cookies marketing optionnels (Meta) servent à mesurer nos publicités et ne sont chargés qu'avec votre accord.",
    policyLink: "Politique de cookies",
    accept: "Accepter",
    decline: "Refuser",
    close: "Fermer",
    statusGranted: "Choix actuel : cookies marketing optionnels acceptés.",
    statusDenied: "Choix actuel : cookies marketing optionnels refusés.",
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
    buyGift: "Offrir un Pictobook",
    sentGifts: "Cadeaux envoyés",
    giftConfirmation: "Bon cadeau",
    redeemGift: "Utiliser un bon cadeau",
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
    haveGiftCode: "Vous avez un code cadeau ?",
    redeemGiftLink: "L’activer ici →",
    giftBanner: {
      sectionAria: "Bons cadeaux disponibles",
      eyebrow: "Cadeau prêt à utiliser",
      readyWithBuyer:
        "Vous avez un cadeau de {{count}} pages de {{buyer}} prêt à utiliser",
      ready: "Vous avez un cadeau de {{count}} pages prêt à utiliser",
      startCta: "Commencer votre livre offert →",
    },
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
    giftIncluded: "Inclus dans votre cadeau : jusqu’à {{count}} pages",
    giftIncludedWithBuyer:
      "Inclus dans le cadeau de {{buyer}} : jusqu’à {{count}} pages",
    giftIncludedSummary:
      "Inclus dans votre cadeau (jusqu’à {{count}} pages · 0,00 €)",
    overLimitError:
      "Vous avez sélectionné {{count}} photos, soit {{excess}} de trop par rapport à la limite de {{max}} photos. Retirez {{excess}} photo(s) pour continuer.",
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
    voucher: {
      eyebrow: "Bon cadeau prêt",
      readyTitleWithBuyer:
        "Débloquer avec le cadeau de {{buyer}} (jusqu’à {{count}} pages)",
      readyTitle: "Débloquer avec votre cadeau (jusqu’à {{count}} pages)",
      readyCopy:
        "Votre cadeau couvre les {{total}} pages de ce livre de coloriage — aucun paiement requis.",
      readyCopyWithQueued:
        "Votre cadeau couvre les {{total}} pages et lancera immédiatement la création des {{queued}} pages restantes.",
      unlockWithBuyerCta:
        "Débloquer avec le cadeau de {{buyer}} — Gratuit ({{zeroPrice}})",
      unlockCta: "Débloquer avec votre cadeau — Gratuit ({{zeroPrice}})",
      redeeming: "Activation de votre cadeau…",
      overLimitTitle: "Votre cadeau couvre jusqu’à {{giftPages}} pages",
      overLimitBody:
        "Votre cadeau couvre jusqu’à {{giftPages}} pages ; ce livre en contient {{bookPages}}. Retirez {{excess}} page(s) dans la vérification pour le débloquer gratuitement, ou payez normalement ci-dessous.",
      overLimitPreviewFallbackBody:
        "Votre cadeau couvre jusqu’à {{giftPages}} pages, alors que ce livre complet en contient {{bookPages}}. Vous pouvez débloquer gratuitement les {{previewPages}} pages d’aperçu avec votre cadeau, ou payer normalement ci-dessous pour le livre complet.",
      unlockPreviewOnlyCta:
        "Débloquer {{count}} pages d’aperçu avec le cadeau — Gratuit ({{zeroPrice}})",
      trimInReviewCta: "Retirer des pages dans la vérification",
      overLimitError:
        "Ce livre compte {{bookPages}} pages, ce qui dépasse la limite de {{giftPages}} pages de votre cadeau.",
      alreadyRedeemedError:
        "Ce bon cadeau a déjà été utilisé pour un autre livre.",
      redeemError:
        "Impossible d’appliquer votre bon cadeau pour le moment. Veuillez réessayer.",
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

  giftVoucherStatus: {
    pending_payment: "Paiement en attente",
    active: "Prêt à activer",
    claimed: "Activé",
    redeemed: "Utilisé",
    expired: "Expiré",
    refunded: "Remboursé",
    disputed: "Contesté",
  },

  buyGift: {
    eyebrow: "Bon cadeau prépayé",
    heading: "Offrez un livre de coloriage personnalisé",
    lead: "Choisissez le nombre de pages, ajoutez un petit mot et recevez immédiatement un lien à partager ainsi qu’une carte cadeau imprimable — ils pourront transformer leurs propres photos de famille en coloriages.",
    cancelBanner:
      "Le paiement a été annulé — aucun montant n’a été débité. Vous pouvez ajuster votre cadeau ci-dessous dès que vous êtes prêt.",
    resumeBanner:
      "Bon retour ! Vos choix ont été conservés — vérifiez ci-dessous puis cliquez sur Continuer vers le paiement.",
    sizeHeading: "Choisissez la taille du livre",
    currencyLabel: "Devise",
    customPagesLabel: "Ou ajustez précisément ({{min}}–{{max}} pages)",
    decreasePages: "Diminuer le nombre de pages",
    increasePages: "Augmenter le nombre de pages",
    personalizeHeading: "Personnalisez votre cadeau",
    buyerNameLabel: "Votre nom",
    buyerNamePlaceholder: "ex. Mamie & Papi",
    recipientNameLabel: "Nom du destinataire (facultatif)",
    recipientNamePlaceholder: "ex. Léo & Maya",
    giftMessageLabel: "Message personnel (facultatif)",
    giftMessagePlaceholder:
      "ex. Joyeux anniversaire ! Transformez vos plus belles aventures en livre de coloriage.",
    deliveryHeading: "Comment souhaitez-vous l’offrir ?",
    deliverySelfTitle: "Partager le lien ou imprimer la carte moi-même",
    deliverySelfDesc:
      "Obtenez un lien de partage, un code et une carte imprimable immédiatement.",
    deliveryEmailTitle: "Envoyer aussi par e-mail au destinataire",
    deliveryEmailDesc:
      "Nous envoyons un joli e-mail cadeau tout de suite, et vous gardez aussi la carte imprimable.",
    recipientEmailLabel: "E-mail du destinataire",
    recipientEmailPlaceholder: "parent@exemple.fr",
    baseLineItem: "Cadeau livre de coloriage ({{count}} premières pages)",
    extraPagesLineItem_one:
      "{{count}} page supplémentaire ({{unitPrice}}/page)",
    extraPagesLineItem_other:
      "{{count}} pages supplémentaires ({{unitPrice}}/page)",
    totalLabel: "Total",
    continueToPayment: "Continuer vers le paiement · {{price}}",
    redirectingCheckout: "Redirection vers Stripe…",
    signInNote:
      "Vous vous connecterez ou créerez un compte rapide avant de payer afin de retrouver et réimprimer votre cadeau à tout moment.",
    refundNote:
      "Remboursable uniquement tant qu’il n’est pas utilisé ; aucune valeur en espèces.",
    preview: {
      ariaLabel: "Aperçu en direct de la carte cadeau",
      caption: "Aperçu en direct de la carte cadeau",
      kicker: "Un cadeau rien que pour vous",
      title: "Livre de coloriage sur mesure",
      upToPages: "Jusqu’à {{count}} pages à colorier",
      toLabel: "Pour :",
      fromLabel: "De la part de :",
      defaultRecipient: "Une personne chère",
      defaultBuyer: "Votre nom",
      defaultMessage:
        "Transformez vos photos de famille préférées en un livre de coloriage unique !",
      codeLabel: "Code cadeau",
    },
    perks: {
      instant: "Lien à partager et carte cadeau imprimable prêts immédiatement",
      printable:
        "Le destinataire choisit ses propres photos et imprime chez lui",
      noExpiry:
        "Débloque son livre de coloriage à 0,00 € au moment du paiement",
    },
    validation: {
      invalidPageCount: "Veuillez choisir entre 5 et 30 pages.",
      invalidCurrency: "Veuillez sélectionner USD ou EUR.",
      buyerNameRequired:
        "Veuillez indiquer votre nom pour que le destinataire sache qui offre ce cadeau.",
      nameTooLong: "Veuillez limiter les noms à 80 caractères.",
      messageTooLong: "Veuillez limiter votre message à 500 caractères.",
      recipientEmailRequired:
        "Veuillez saisir l’adresse e-mail du destinataire.",
      recipientEmailInvalid: "Veuillez saisir une adresse e-mail valide.",
    },
    errors: {
      rateLimited:
        "Vous avez lancé plusieurs paiements cadeau récemment. Patientez quelques minutes avant de réessayer.",
      checkoutStartFailed:
        "Impossible de lancer le paiement Stripe. Veuillez réessayer.",
    },
  },

  sentGifts: {
    heading: "Cadeaux envoyés",
    subtitle:
      "Copiez les liens d’activation, réimprimez vos cartes cadeaux ou suivez leur statut.",
    buyGiftCta: "Offrir un cadeau",
    buyFirstGiftCta: "Envoyer votre premier cadeau",
    loading: "Chargement de vos cadeaux envoyés…",
    errorTitle: "Impossible de charger vos cadeaux",
    errorBody: "Veuillez réessayer dans un instant.",
    retry: "Réessayer",
    emptyTitle: "Aucun cadeau envoyé pour le moment",
    emptyBody:
      "Offrez un livre de coloriage personnalisé Pictobook pour un anniversaire, une fête ou juste pour faire plaisir.",
    noRecipientName: "un destinataire",
    giftFor: "Cadeau pour {{recipient}}",
    upToPages: "Jusqu’à {{count}} pages",
    copyLink: "Copier le lien",
    linkCopied: "Copié !",
    viewCard: "Voir et imprimer la carte",
    viewDetails: "Voir les détails",
  },

  giftConfirmation: {
    loading: "Chargement de votre bon cadeau…",
    notFoundTitle: "Bon cadeau introuvable",
    notFoundBody:
      "Nous n’avons pas trouvé ce bon cadeau dans votre compte. Consultez la liste de vos cadeaux envoyés.",
    backToGifts: "Retour aux cadeaux envoyés",
    pendingTitle: "Confirmation de votre paiement…",
    pendingBody:
      "Stripe finalise votre paiement. Votre lien à partager, votre code et votre carte imprimable apparaîtront automatiquement dans quelques secondes.",
    pendingTimeoutTitle: "Toujours en attente de confirmation",
    pendingTimeoutBody:
      "Votre paiement est peut-être encore en cours de traitement. Actualisez ci-dessous dans un instant ou revenez depuis vos cadeaux envoyés.",
    refreshStatus: "Actualiser le statut",
    successBannerTitle: "Votre cadeau est prêt !",
    successBannerBody:
      "Partagez le lien ci-dessous, remettez la carte imprimée ou laissez le destinataire ouvrir son e-mail cadeau.",
    heading: "Votre bon cadeau Pictobook",
    headingForRecipient: "Bon cadeau pour {{name}}",
    lead: "Le destinataire peut activer ce bon une fois et créer un livre de coloriage personnalisé gratuitement.",
    printCard: "Imprimer la carte cadeau",
    shareLinkHeading: "Lien d’activation à partager",
    shareLinkDesc:
      "Envoyez ce lien par SMS, WhatsApp ou e-mail pour qu’il active son cadeau en un clic.",
    copyLink: "Copier le lien",
    copied: "Copié !",
    codeHeading: "Code cadeau",
    codeDesc:
      "Il peut aussi saisir ce code sur Pictobook pour activer son livre de coloriage.",
    copyCode: "Copier le code",
    emailHeading: "Envoi par e-mail au destinataire",
    emailRecipient: "Destinataire : {{email}}",
    emailSentAt: "Envoyé le {{date}}",
    emailPending: "Envoi imminent",
    resendCount: "renvoyé {{count}} sur {{max}}",
    resendEmail: "Renvoyer l’e-mail",
    resending: "Envoi…",
    resendSuccess: "E-mail cadeau renvoyé !",
    resendCooldown: "Veuillez patienter une minute avant de renvoyer l’e-mail.",
    resendLimitReached:
      "Vous avez atteint la limite de {{max}} renvois d’e-mail.",
    resendNotAvailable:
      "Ce cadeau ne peut plus être renvoyé car il a déjà été activé ou mis à jour.",
    resendFailed:
      "Impossible de renvoyer l’e-mail pour le moment. Veuillez réessayer.",
    printableHeading: "Carte cadeau imprimable",
    printableDesc:
      "Imprimez cette carte souvenir pour la glisser dans une enveloppe ou la remettre en main propre.",
    cardTagline:
      "Transformez vos photos de famille préférées en livre de coloriage imprimable",
    howToRedeem: "Comment l’utiliser",
    visitToRedeem: "Rendez-vous sur {{url}} et saisissez votre code",
    statusNotice: {
      claimed: {
        title: "Ce cadeau a été activé",
        body: "Le destinataire a activé ce bon sur son compte Pictobook et pourra créer son livre de coloriage quand il le souhaite. Le partage et l’impression sont désactivés une fois le cadeau activé.",
      },
      redeemed: {
        title: "Ce cadeau a été utilisé",
        body: "Le destinataire a utilisé ce bon cadeau pour débloquer son livre de coloriage personnalisé.",
      },
      refunded: {
        title: "Ce cadeau a été remboursé",
        body: "Ce bon cadeau a été remboursé et ne peut plus être activé ni utilisé.",
      },
      disputed: {
        title: "Paiement contesté",
        body: "Ce bon cadeau est suspendu suite à une contestation de paiement et ne peut plus être utilisé.",
      },
      expired: {
        title: "Paiement expiré",
        body: "Le paiement n’a pas été finalisé avant l’expiration de la session, ce bon n’a donc jamais été activé.",
      },
      default: {
        title: "Bon cadeau inactif",
        body: "Ce bon cadeau ne peut plus être partagé ni imprimé.",
      },
    },
  },

  redeemGift: {
    loading: "Ouverture de votre cadeau…",
    claimCta: "Activer le cadeau et créer mon livre",
    claiming: "Activation de votre cadeau…",
    signInToClaim: "Se connecter pour activer votre cadeau",
    signUpToClaim: "Créer un compte gratuit",
    startGiftedBook: "Commencer votre livre offert →",
    goToBookshelf: "Aller à ma bibliothèque",
    buyAGift: "Offrir un Pictobook",
    entry: {
      eyebrow: "Utiliser un bon cadeau",
      heading: "Vous avez un code cadeau Pictobook ?",
      lead: "Saisissez le code figurant dans votre e-mail ou sur votre carte imprimée pour ouvrir votre livre de coloriage personnalisé.",
      codeLabel: "Code cadeau",
      codePlaceholder: "PICTO-XXXX-XXXX",
      submitCta: "Ouvrir le cadeau",
      codeHint:
        "Les codes ressemblent à PICTO-7K9M-4X2P (majuscules ou minuscules).",
      codeRequired: "Veuillez saisir votre code cadeau.",
    },
    card: {
      kicker: "Un cadeau rien que pour vous",
      upToPages: "Jusqu’à {{count}} pages à colorier",
      heading: "Vous avez reçu un livre de coloriage sur mesure !",
      headingForRecipient: "Un livre de coloriage sur mesure pour {{name}} !",
      subtitleFromBuyer:
        "{{buyer}} vous offre un livre de coloriage personnalisé pouvant contenir jusqu’à {{count}} pages.",
      subtitle:
        "Quelqu’un de spécial vous offre un livre de coloriage personnalisé pouvant contenir jusqu’à {{count}} pages.",
      perkPages:
        "Choisissez jusqu’à {{count}} de vos photos de famille préférées",
      perkFree: "Débloquez votre livre de coloriage gratuitement (0,00 €)",
      perkPrint: "Imprimez chez vous au format A4 ou US Letter",
    },
    claimedSuccess: {
      badge: "Cadeau activé !",
      heading: "Votre cadeau est dans votre compte",
      bodyWithBuyer:
        "Votre cadeau de {{count}} pages de {{buyer}} est prêt quand vous voulez.",
      body: "Votre cadeau de {{count}} pages est prêt quand vous voulez.",
    },
    alreadyOwned: {
      badge: "Déjà dans votre compte",
      heading: "Ce cadeau vous attend dans votre compte",
      bodyWithBuyer:
        "Vous avez déjà activé le cadeau de {{count}} pages de {{buyer}} — commencez votre livre quand vous êtes prêt.",
      body: "Vous avez déjà activé ce cadeau de {{count}} pages — commencez votre livre quand vous êtes prêt.",
    },
    notFound: {
      title: "Nous n’avons pas trouvé ce cadeau",
      body: "Vérifiez le lien ou le code cadeau et réessayez. Si vous avez reçu une carte imprimée, assurez-vous que chaque caractère correspond.",
      tryAnotherCode: "Saisir un code cadeau",
    },
    status: {
      claimed: {
        title: "Ce cadeau a déjà été activé",
        body: "Quelqu’un a déjà ajouté ce bon cadeau à son compte Pictobook.",
        signInIfYours: "Se connecter si c’est le vôtre",
      },
      redeemed: {
        title: "Ce cadeau a déjà été utilisé",
        body: "Ce bon cadeau a déjà servi à débloquer un livre de coloriage.",
      },
      refunded: {
        title: "Ce cadeau n’est plus disponible",
        body: "Ce bon cadeau a été remboursé et ne peut plus être activé ni utilisé.",
      },
      disputed: {
        title: "Ce cadeau est actuellement indisponible",
        body: "Ce bon cadeau est suspendu et ne peut plus être activé ni utilisé.",
      },
      expired: {
        title: "Ce lien cadeau a expiré",
        body: "Ce bon cadeau n’a pas été activé et ne peut plus être réclamé.",
      },
      default: {
        title: "Ce cadeau n’est plus disponible",
        body: "Ce bon cadeau ne peut pas être activé pour le moment.",
      },
    },
    errors: {
      alreadyClaimed: "Ce cadeau a déjà été activé par un autre compte.",
      alreadyRedeemed: "Ce cadeau a déjà été utilisé.",
      notClaimable: "Ce cadeau n’est plus disponible.",
      claimFailed:
        "Impossible d’activer votre cadeau pour le moment. Veuillez réessayer.",
    },
  },
};
