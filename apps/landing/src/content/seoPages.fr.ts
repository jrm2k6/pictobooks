import type {
  SeoPageContent,
  SeoPageSlug,
  SeoPageUiLabels,
} from "./seoPages.types";

export const FR_SEO_UI_LABELS: SeoPageUiLabels = {
  homeBreadcrumb: "Accueil",
  backToHome: "Retour à l'accueil Pictobook",
  relatedHeading: "Autres façons d'utiliser Pictobook en famille",
  relatedSubheading:
    "Découvrez nos autres guides de coloriages personnalisés selon l'âge, l'occasion ou le voyage.",
  relatedHomeTitle: "Accueil Pictobook",
  relatedHomeSummary:
    "Présentation complète, comparaison par âge et détail des tarifs sans abonnement.",
  footerGuidesHeading: "Guides",
  questionsPrefix: "Une question ? Écrivez-nous à",
};

export const FR_SEO_PAGES: Record<SeoPageSlug, SeoPageContent> = {
  "photo-to-coloring-page": {
    navLabel: "Transformer une photo en coloriage",
    navSummary:
      "Des contours noirs nets sur fond blanc, loin des filtres gris brouillons.",
    breadcrumbLabel: "Transformer une photo en coloriage",
    seoTitle: "Transformer une photo en coloriage à imprimer — PDF propre",
    seoDescription:
      "Transformez 5 à 30 photos de famille en vrais coloriages noir et blanc au trait net, sans grain gris. 5 pages d'essai gratuites. PDF A4 & Lettre US dès 4,99 €.",
    productName: "Coloriages PDF imprimables Pictobook à partir de vos photos",
    productDescription:
      "Transformez 5 à 30 photos de famille en pages de coloriage noir et blanc prêtes à imprimer (formats A4 ou Lettre US), avec couverture personnalisée, dédicace et trait adapté à l'âge.",
    hero: {
      eyebrow: "Photo en coloriage · PDF instantané",
      h1Line1: "Transformez vos photos de famille en",
      h1Accent: "vrais coloriages nets",
      lead: "Les filtres « effet crayon » laissent des taches grises et des milliers de petits points noirs impossibles à colorier. Pictobook redessine vos photos avec des contours francs sur fond blanc pur, prêts à imprimer en A4 ou Lettre US.",
      primaryCta: "Essayer 5 pages gratuitement",
      footnote:
        "5 à 30 photos · 5 premières pages offertes en aperçu · PDF imprimable dès 4,99 € (+0,75 € / page en plus) · Paiement unique",
      imageAlt:
        "Exemple avant/après d'une photo de famille redessinée en page de coloriage noir et blanc",
      floatingTopLabel: "Fond blanc pur",
      floatingTopValue: "Sans grain gris",
      floatingBottomLabel: "2 styles de trait",
      floatingBottomValue: "3–6 ans & 7–11 ans",
    },
    highlights: {
      eyebrow: "Pensé pour l'impression",
      heading: "Pensé pour les vrais feutres et votre imprimante",
      items: [
        {
          icon: "✏️",
          title: "Des contours noirs fermés, zéro zone grise",
          body: "Les filtres classiques noircissent les cheveux, l'herbe et les ombres tout en vidant la cartouche d'encre. Pictobook trace des formes claires sur fond blanc pour que les couleurs ressortent vraiment.",
        },
        {
          icon: "👧",
          title: "Trait épais ou décor détaillé selon l'âge",
          body: "Choisissez Maternelle (3–6 ans) pour de grandes zones ouvertes, ou Primaire (7–11 ans) pour garder les détails des vêtements, des visages et du décor.",
        },
        {
          icon: "👀",
          title: "Vérifiez 5 pages gratuites avant de payer",
          body: "Importez vos photos et générez vos 5 premières pages gratuitement, sans carte bancaire. Vous jugez la ressemblance et le trait avant d'acheter.",
        },
        {
          icon: "🖨️",
          title: "Calibré pour votre imprimante A4",
          body: "Téléchargez un seul PDF haute résolution au format A4 (21 × 29,7 cm) ou Lettre US, avec couverture personnalisée et page de dédicace incluses.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Comment ça marche",
      heading: "De votre téléphone à la feuille imprimée en quelques minutes",
      subheading:
        "Tout se fait depuis votre navigateur, sans retouche manuelle ni abonnement.",
      steps: [
        {
          num: "01",
          title: "Choisissez 5 à 30 photos",
          body: "Importez des photos de vos enfants, animaux, maison ou vacances depuis votre téléphone ou ordinateur. Ajoutez un titre et une dédicace.",
        },
        {
          num: "02",
          title: "Découvrez 5 pages gratuitement",
          body: "Sélectionnez Maternelle (3–6 ans) ou Primaire (7–11 ans). Vos 5 premières pages sont générées gratuitement pour valider le rendu.",
        },
        {
          num: "03",
          title: "Téléchargez et imprimez",
          body: "Réglez en une seule fois, dès 4,99 € pour 5 pages, et récupérez aussitôt votre PDF prêt à imprimer en A4.",
        },
      ],
    },
    tips: {
      eyebrow: "Conseils photo",
      heading: "Quelles photos donnent les plus beaux coloriages ?",
      intro:
        "Inutile d'avoir des photos de studio : des clichés pris au téléphone marchent très bien dès que le sujet est bien lisible.",
      items: [
        {
          title: "Privilégiez la lumière naturelle",
          detail:
            "Dehors à l'ombre ou près d'une fenêtre, les visages sont plus lisibles que sous un plafonnier le soir, et les sourires ressortent beaucoup mieux au trait.",
        },
        {
          title: "Restez sur 1 à 3 personnes par photo",
          detail:
            "Un portrait rapproché de votre enfant, d'une fratrie ou du chien de la famille offre de belles surfaces à colorier. Les photos de foule de loin perdent vite la ressemblance.",
        },
        {
          title: "Évitez le contre-jour et le flou de mouvement",
          detail:
            "Si les visages sont dans l'ombre devant un coucher de soleil ou flous en pleine course, le dessin sera moins fidèle. Gardez des clichés nets.",
        },
        {
          title: "Glissez un objet ou un lieu qu'il connaît par cœur",
          detail:
            "Les enfants adorent colorier leur vélo, leur doudou, la balançoire du jardin ou le chat de la maison entre deux portraits.",
        },
      ],
    },
    faq: {
      eyebrow: "Questions fréquentes",
      heading: "Transformer une photo en coloriage : vos questions",
      items: [
        {
          question:
            "Quelle est la différence avec un filtre « photo en dessin » gratuit ?",
          answer:
            "Un filtre détecte simplement les contrastes pixel par pixel : cela laisse des zones grises, des ombres sales et des micro-points sur les visages. Pictobook redessine la scène au trait noir net sur fond blanc, avec de vraies zones faciles à colorier.",
        },
        {
          question:
            "Puis-je tester avec une seule photo ou faut-il un cahier ?",
          answer:
            "Les livres commencent à 5 pages pour 4,99 €, et vos 5 premières pages sont générées gratuitement en aperçu. En pratique, on trouve très vite 5 à 15 photos chouettes sur son téléphone et vous imprimez ensuite les pages que vous voulez.",
        },
        {
          question: "Quel format de papier est proposé ?",
          answer:
            "Vous pouvez télécharger votre PDF au format A4 (21 × 29,7 cm) pour les imprimantes européennes ou au format Lettre US (21,6 × 27,9 cm), sans recadrage bancal.",
        },
        {
          question: "Mes photos de famille restent-elles privées ?",
          answer:
            "Oui. Vos photos sont stockées de manière privée et servent uniquement à générer votre cahier. Elles ne sont jamais publiées ni utilisées pour entraîner des modèles d'IA publics.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Testez avec vos propres photos",
      heading: "Découvrez vos 5 premières photos en coloriage gratuitement",
      body: "Importez 5 à 30 photos, vérifiez le résultat sur écran sans carte bancaire, puis téléchargez votre PDF imprimable dès 4,99 € si le rendu vous plaît.",
      primaryCta: "Essayer 5 pages gratuitement",
      footnote: "Paiement unique · Dès 4,99 € · Sans abonnement",
    },
  },

  "personalized-coloring-book": {
    navLabel: "Livre de coloriage personnalisé",
    navSummary:
      "Couverture sur mesure, dédicace et 5 à 30 pages créées depuis vos photos.",
    breadcrumbLabel: "Livre de coloriage personnalisé",
    seoTitle:
      "Livre de coloriage personnalisé avec vos photos — PDF à imprimer",
    seoDescription:
      "Créez un livre de coloriage personnalisé avec votre enfant, sa famille et ses animaux. Couverture, dédicace et 5 à 30 pages. 5 pages gratuites ; PDF A4 dès 4,99 €.",
    productName: "Livre de coloriage personnalisé imprimable Pictobook",
    productDescription:
      "Livre de coloriage PDF personnalisé à partir de 5 à 30 photos de famille, incluant couverture sur mesure, mot de dédicace et niveau de détail adapté de 3 à 11 ans.",
    hero: {
      eyebrow: "Couverture sur mesure · Dédicace · 5 à 30 pages",
      h1Line1: "Un livre de coloriage personnalisé",
      h1Accent: "avec les visages de votre famille",
      lead: "Oubliez les modèles génériques où l'on change seulement le prénom et les deux semaines d'attente par la poste. Créez un vrai cahier de 5 à 30 pages depuis vos propres photos, avec couverture et dédicace, prêt à imprimer en A4 dès aujourd'hui.",
      primaryCta: "Créer mon livre (5 pages offertes)",
      footnote:
        "5 à 30 pages · Couverture & dédicace incluses · Dès 4,99 € (+0,75 € / page en plus) · Téléchargement immédiat",
      imageAlt:
        "Livre de coloriage personnalisé imprimé avec couverture sur mesure et illustrations de famille",
      floatingTopLabel: "Couverture perso",
      floatingTopValue: "+ Page de dédicace",
      floatingBottomLabel: "Zéro délai postal",
      floatingBottomValue: "Imprimé ce soir",
    },
    highlights: {
      eyebrow: "Vraiment personnalisé",
      heading: "Vos proches et vos lieux sur chaque page",
      items: [
        {
          icon: "📖",
          title: "Couverture au prénom et dédicace personnelle",
          body: "Choisissez le titre en couverture et écrivez un petit mot sur la première page pour un anniversaire, Noël ou l'arrivée d'un petit frère.",
        },
        {
          icon: "🐾",
          title: "Vos enfants, vos animaux, votre quotidien",
          body: "Un enfant remarque tout de suite que c'est vraiment son chien sur la page 4 ou la cuisine de Mamie en arrière-plan.",
        },
        {
          icon: "💶",
          title: "Payez une fois, réimprimez autant que voulu",
          body: "Un livre de 15 pages coûte 12,49 € tout compris (moins de la moitié d'un livre expédié), et vous gardez le PDF pour réimprimer une page tachée ou adorée.",
        },
        {
          icon: "🎯",
          title: "Adapté aux 3–6 ans comme aux 7–11 ans",
          body: "Mode Maternelle aux formes simples ou mode Primaire plus fouillé : le dessin suit réellement la motricité et la patience de l'enfant.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "En trois étapes",
      heading: "Prêt à imprimer avant le coucher",
      subheading:
        "Importez vos photos et validez votre cahier en moins de dix minutes.",
      steps: [
        {
          num: "01",
          title: "Sélectionnez 5 à 30 photos",
          body: "Choisissez les moments marquants de l'année, des vacances ou du quotidien. Ajoutez le titre de couverture et votre dédicace.",
        },
        {
          num: "02",
          title: "Validez 5 pages gratuitement",
          body: "Choisissez le niveau Maternelle ou Primaire et vérifiez vos 5 premières pages gratuites sans entrer de carte bancaire.",
        },
        {
          num: "03",
          title: "Téléchargez, imprimez et reliez",
          body: "Débloquez le PDF complet en A4 (ou Lettre US) dès 4,99 €. Imprimez à la maison ou faites-le relier en spirale chez un imprimeur.",
        },
      ],
    },
    tips: {
      eyebrow: "Idées de finition",
      heading: "Comment transformer votre PDF en vrai beau cahier",
      intro:
        "Quelques détails tout simples à l'impression donnent immédiatement l'allure d'un livre de librairie.",
      items: [
        {
          title: "Racontez une petite histoire du début à la fin",
          detail:
            "Ouvrez sur un portrait souriant de l'enfant, enchaînez avec les parents, les grands-parents et l'animal de la maison, ajoutez un souvenir de vacances et terminez sur une grimace.",
        },
        {
          title: "Prenez un papier un peu plus épais pour les feutres",
          detail:
            "Le papier 80 g classique convient très bien aux crayons. Pour les feutres lavables, un papier 100 à 120 g évite que l'encre ne traverse.",
        },
        {
          title: "Imprimez en recto simple",
          detail:
            "Chaque dessin peut ensuite être détaché et affiché sur le frigo sans sacrifier l'illustration au dos.",
        },
        {
          title: "Reliez-le en deux minutes",
          detail:
            "Glissez les feuilles dans une chemise à couverture transparente, nouez un ruban avec une perforatrice, ou demandez une reliure spirale à 3–5 € en boutique de reprographie.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Questions sur le livre de coloriage personnalisé",
      items: [
        {
          question: "Combien coûte un livre de coloriage personnalisé ?",
          answer:
            "Chaque livre démarre à 4,99 € pour 5 pages, puis 0,75 € par page supplémentaire jusqu'à 30 pages (23,74 € maximum). Un cahier de 10 pages revient à 8,74 €, 15 pages à 12,49 € et 20 pages à 16,24 €. Paiement unique, sans abonnement.",
        },
        {
          question: "S'agit-il d'un livre expédié par la poste ou d'un PDF ?",
          answer:
            "Pictobook fournit un PDF haute résolution prêt à imprimer immédiatement (formats A4 et Lettre US). Pas de frais de port, pas de délai postal, et vous pouvez réimprimer les pages préférées quand vous voulez.",
        },
        {
          question: "Est-ce que je vois les pages avant de payer ?",
          answer:
            "Oui. Vos 5 premières pages sont générées gratuitement pour vérifier que vos photos rendent bien en coloriage avant de régler quoi que ce soit.",
        },
        {
          question: "La couverture et la dédicace sont-elles comprises ?",
          answer:
            "Oui, chaque livre inclut une couverture personnalisée et une page de dédicace sans supplément.",
        },
        {
          question:
            "Puis-je faire deux versions pour une fratrie avec les mêmes photos ?",
          answer:
            "Oui : beaucoup de familles utilisent les mêmes photos de vacances une fois en mode Maternelle (3–6 ans) pour le cadet et une fois en mode Primaire (7–11 ans) pour l'aîné.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Prêt en quelques minutes",
      heading:
        "Faites de vos photos de l'année son cahier de coloriage préféré",
      body: "Essayez 5 pages gratuitement, personnalisez la couverture et la dédicace, puis téléchargez votre PDF imprimable dès 4,99 €.",
      primaryCta: "Essayer 5 pages gratuitement",
      footnote: "5 à 30 pages · Dès 4,99 € · Sans carte bancaire pour l'essai",
    },
  },

  "coloring-book-for-toddlers": {
    navLabel: "Coloriage personnalisé maternelle",
    navSummary:
      "Grandes formes et contours épais pensés pour les 3–6 ans et les gros crayons.",
    breadcrumbLabel: "Coloriage personnalisé maternelle",
    seoTitle: "Coloriage personnalisé maternelle (3–6 ans) — PDF à imprimer",
    seoDescription:
      "Transformez vos photos de famille en coloriages simples aux contours épais pour la maternelle (3–6 ans). Pensé pour les crayons gras et feutres. 5 pages gratuites ; PDF dès 4,99 €.",
    productName:
      "Cahier de coloriage personnalisé Maternelle Pictobook (3–6 ans)",
    productDescription:
      "Livre de coloriage PDF personnalisé pensé pour les enfants de 3 à 6 ans, avec contours épais, décors simplifiés et grandes formes faciles à colorier.",
    hero: {
      eyebrow: "Mode Maternelle · 3–6 ans",
      h1Line1: "Des coloriages aux gros traits",
      h1Accent: "pensés pour les petites mains",
      lead: "La plupart des coloriages sont trop chargés pour un enfant de 3 ou 4 ans. Le mode Maternelle de Pictobook simplifie vos photos en contours épais et grandes formes ouvertes : il reconnaît tout de suite Papa, Maman et le chien.",
      primaryCta: "Essayer 5 pages maternelle gratuites",
      footnote:
        "Pensé pour les 3–6 ans · Contours épais pour crayons gras et feutres lavables · PDF A4 dès 4,99 €",
      imageAlt:
        "Comparaison montrant un coloriage aux traits épais et formes simples adapté aux enfants de maternelle",
      floatingTopLabel: "Style Maternelle",
      floatingTopValue: "Contours bien épais",
      floatingBottomLabel: "Idéal avec",
      floatingBottomValue: "Crayons gras & feutres",
    },
    highlights: {
      eyebrow: "Conçu pour les 3–6 ans",
      heading: "Pourquoi les tout-petits vont au bout de leurs pages",
      items: [
        {
          icon: "🖍️",
          title: "De grandes zones pour les crayons gras",
          body: "Les tout petits détails découragent vite en maternelle. Le mode Maternelle allège l'arrière-plan et garde de larges formes adaptées à leur prise en main.",
        },
        {
          icon: "🐶",
          title: "Le plaisir de se reconnaître sur la feuille",
          body: "« C'est moi ! C'est le chat ! » Retrouver son propre visage, son doudou ou son vélo retient l'attention bien plus longtemps qu'un dessin anonyme.",
        },
        {
          icon: "🔄",
          title: "Réimprimez sa page préférée autant de fois qu'il le demande",
          body: "À cet âge, les enfants adorent refaire le même dessin trois jours de suite. Avec le PDF, une nouvelle copie sort de l'imprimante en dix secondes.",
        },
        {
          icon: "✨",
          title: "Inutile de faire trop long : 5 à 10 pages suffisent",
          body: "Un petit cahier de 5 pages (4,99 €) ou 10 pages (8,74 €) est souvent la bonne taille pour les après-midis calmes de maternelle.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Rapide à préparer",
      heading: "Un temps calme prêt en cinq minutes",
      subheading:
        "Choisissez quelques photos bien nettes sur votre téléphone : le mode Maternelle s'occupe de simplifier le décor.",
      steps: [
        {
          num: "01",
          title: "Importez 5 à 10 photos simples",
          body: "Prenez des portraits rapprochés de votre enfant, de ses parents, de son animal ou de son jouet favori, puis ajoutez son prénom en couverture.",
        },
        {
          num: "02",
          title: "Choisissez Maternelle (3–6 ans)",
          body: "Vérifiez vos 5 premières pages gratuitement pour vous assurer que les formes sont bien grandes et lisibles.",
        },
        {
          num: "03",
          title: "Imprimez et sortez les crayons",
          body: "Téléchargez le PDF A4 (ou Lettre US) dès 4,99 € et imprimez deux ou trois feuilles à la fois pour garder l'effet de surprise.",
        },
      ],
    },
    tips: {
      eyebrow: "Conseils pour les 3–6 ans",
      heading: "Les photos qui fonctionnent le mieux en maternelle",
      intro:
        "Plus la photo de départ est simple, plus le coloriage aura des formes franches et agréables à remplir.",
      items: [
        {
          title: "Une ou deux personnes maximum par photo",
          detail:
            "Un gros plan de votre enfant avec son doudou ou en train de câliner le chien donne de grandes formes très faciles à colorier.",
        },
        {
          title: "Ajoutez ses repères du quotidien",
          detail:
            "Sa draisienne, ses bottes de pluie, la voiture familiale ou le chat de Mamie sont souvent les pages qu'ils réclament en premier.",
        },
        {
          title: "Sortez les crayons cire ou les gros feutres lavables",
          detail:
            "Les contours épais du mode Maternelle restent bien nets même avec des crayons triangulaires épais ou des feutres à pointe large.",
        },
        {
          title: "Donnez les feuilles 2 ou 3 par 2 ou 3",
          detail:
            "Garder le reste de la pile de côté permet à un cahier de 10 pages d'occuper toute une semaine de vacances ou de mercredi après-midi.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Questions sur les coloriages maternelle (3–6 ans)",
      items: [
        {
          question: "Est-ce adapté dès 3 ans ?",
          answer:
            "Oui. Le mode Maternelle est conçu pour les 3–6 ans, avec des traits noirs épais, un arrière-plan épuré et de grandes zones adaptées aux crayons gras et aux gros feutres.",
        },
        {
          question: "Combien de pages choisir pour un enfant en maternelle ?",
          answer:
            "Pour un enfant de 3 à 5 ans, 5 pages (4,99 €) ou 10 pages (8,74 €) est un bon format de départ. Comme vous recevez un PDF, vous pouvez réimprimer ses pages favorites à volonté.",
        },
        {
          question: "Et si le salon est un peu encombré derrière mon enfant ?",
          answer:
            "Le mode Maternelle simplifie automatiquement les fonds chargés pour garder votre enfant bien au centre. Les 5 pages d'aperçu gratuites vous permettent de vérifier avant de payer.",
        },
        {
          question: "Faut-il un papier spécial pour imprimer ?",
          answer:
            "Non, du papier A4 classique fonctionne très bien pour les crayons de couleur et crayons cire. Si votre enfant appuie fort au feutre, un papier 100–120 g est encore plus confortable.",
        },
      ],
    },
    finalCta: {
      eyebrow: "5 pages d'essai gratuites",
      heading: "Regardez son sourire quand il se reconnaît sur la feuille",
      body: "Testez le mode Maternelle sur 5 de vos photos gratuitement, sans carte bancaire. Débloquez votre PDF imprimable dès 4,99 €.",
      primaryCta: "Essayer 5 pages maternelle gratuites",
      footnote: "Mode Maternelle (3–6 ans) · Dès 4,99 € · PDF instantané",
    },
  },

  "coloring-book-for-kids": {
    navLabel: "Coloriage personnalisé enfant",
    navSummary:
      "Des scènes riches façon album illustré pour les enfants de primaire (7–11 ans).",
    breadcrumbLabel: "Coloriage personnalisé enfant",
    seoTitle:
      "Coloriage personnalisé enfant (7–11 ans) — PDF détaillé à imprimer",
    seoDescription:
      "Transformez vos photos de vacances, sport et famille en coloriages détaillés façon album illustré pour les 7–11 ans. Idéal aux crayons de couleur. 5 pages gratuites ; PDF dès 4,99 €.",
    productName:
      "Cahier de coloriage personnalisé Primaire Pictobook (7–11 ans)",
    productDescription:
      "Livre de coloriage PDF détaillé pour les enfants de 7 à 11 ans, transformant 5 à 30 photos en scènes riches pensées pour les crayons de couleur et feutres fins.",
    hero: {
      eyebrow: "Mode Primaire · 7–11 ans",
      h1Line1: "Des coloriages détaillés",
      h1Accent: "qui plaisent encore à 9 ou 10 ans",
      lead: "À partir du CP ou du CE2, les gros dessins de bébé ne les intéressent plus. Le mode Primaire de Pictobook transforme vos voyages, matchs et animaux en scènes fouillées façon album illustré, taillées pour les crayons de couleur et feutres fins.",
      primaryCta: "Essayer 5 pages gratuitement",
      footnote:
        "Mode Primaire détaillé (7–11 ans) · 5 à 30 pages · PDF A4 & Lettre US dès 4,99 €",
      imageAlt:
        "Page de coloriage détaillée façon album illustré générée depuis une photo pour un enfant de 7 à 11 ans",
      floatingTopLabel: "Style Primaire",
      floatingTopValue: "Décors & détails fins",
      floatingBottomLabel: "Idéal avec",
      floatingBottomValue: "Crayons de couleur",
    },
    highlights: {
      eyebrow: "Pensé pour les 7–11 ans",
      heading: "Un vrai niveau de détail pour garder leur concentration",
      items: [
        {
          icon: "🏔️",
          title: "Conserve les paysages, les vêtements et les accessoires",
          body: "Le mode Primaire garde les arbres, les vagues, les maillots, les sacs à dos et l'architecture : une seule page peut facilement occuper un samedi pluvieux.",
        },
        {
          icon: "⚽",
          title: "Créez un album autour de sa passion ou d'un voyage",
          body: "Montez un cahier sur sa saison de foot ou de danse, ses vacances à la mer ou ses animaux préférés, jusqu'à 30 pages avec titre personnalisé.",
        },
        {
          icon: "🎨",
          title: "Un trait fin prêt pour les dégradés",
          body: "Des contours noirs nets sur papier blanc permettent de travailler les ombres aux crayons de couleur, feutres fins ou stylos gel sans bruit gris gênant.",
        },
        {
          icon: "👫",
          title: "Les mêmes photos, deux difficultés pour la fratrie",
          body: "Un enfant de 4 ans et un de 9 ans ? Générez le même voyage de famille en mode Maternelle pour le petit et en mode Primaire pour le grand.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Comment ça marche",
      heading: "Un cahier sur mesure de 5 à 30 pages en quelques minutes",
      subheading:
        "Laissez-le choisir les photos avec vous : à cet âge, composer son propre cahier fait déjà partie du jeu.",
      steps: [
        {
          num: "01",
          title: "Choisissez 5 à 30 photos marquantes",
          body: "Vacances, sorties vélo, animaux, cousins ou copains : importez vos clichés et rédigez un titre de couverture ainsi qu'une dédicace.",
        },
        {
          num: "02",
          title: "Sélectionnez Primaire (7–11 ans)",
          body: "Générez gratuitement les 5 premières pages pour vérifier ensemble la finesse du trait avant de payer.",
        },
        {
          num: "03",
          title: "Téléchargez et imprimez",
          body: "Réglez en une fois (de 4,99 € pour 5 pages à 23,74 € pour 30 pages) et imprimez aussitôt en A4 ou Lettre US.",
        },
      ],
    },
    tips: {
      eyebrow: "Thèmes qui marchent fort",
      heading: "Des idées de cahiers pour un enfant de 7 à 11 ans",
      intro:
        "Les enfants de primaire adhèrent d'autant plus quand le cahier parle vraiment de ce qu'ils aiment faire.",
      items: [
        {
          title: "Sport, musique ou spectacle de fin d'année",
          detail:
            "Les photos en action sur un terrain, à vélo, à poney ou avec un instrument donnent des scènes vivantes avec plein d'éléments à colorier.",
        },
        {
          title: "Carnet de vacances d'été",
          detail:
            "Rassemblez 15 à 20 photos de camping, de plage ou de montagne. Il peut colorier chaque scène et écrire la date ou une anecdote en bas de la page.",
        },
        {
          title: "Animaux de la famille et nature",
          detail:
            "Les portraits du chien, du chat, des lapins ou des chevaux au centre équestre offrent plein de textures à travailler au crayon de couleur.",
        },
        {
          title: "Accompagnez-le d'une belle boîte de 24 crayons",
          detail:
            "Imprimé sur papier 120 g avec une boîte neuve de crayons de couleur, cela fait un cadeau d'anniversaire complet à moins de 20 €.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Questions sur les coloriages enfant (7–11 ans)",
      items: [
        {
          question:
            "Quelle différence entre le mode Primaire et le mode Maternelle ?",
          answer:
            "Le mode Maternelle (3–6 ans) utilise des traits épais et simplifie les décors pour les crayons gras. Le mode Primaire (7–11 ans) conserve davantage de détails façon album illustré (vêtements, arrière-plans, expressions) pour les crayons de couleur et feutres fins.",
        },
        {
          question:
            "Quel nombre de pages choisir pour un enfant de 8 ou 10 ans ?",
          answer:
            "Entre 15 pages (12,49 €) et 20 pages (16,24 €), vous avez de quoi l'occuper sur plusieurs après-midis. Vous pouvez aller jusqu'à 30 pages (23,74 €) pour les grandes vacances.",
        },
        {
          question: "Peut-on voir le rendu avant d'acheter ?",
          answer:
            "Oui, les 5 premières pages sont générées gratuitement sans carte bancaire pour juger du niveau de détail ensemble avant de payer.",
        },
        {
          question:
            "Les photos avec des copains ou des cousins fonctionnent-elles ?",
          answer:
            "Oui, les photos de 2 à 4 enfants prises en bonne lumière ressortent très bien en mode Primaire. Évitez simplement les plans très larges où les visages sont minuscules.",
        },
      ],
    },
    finalCta: {
      eyebrow: "5 pages d'essai gratuites",
      heading: "Offrez-lui un cahier vraiment à la hauteur de son âge",
      body: "Importez 5 à 30 photos, choisissez le mode Primaire et découvrez vos 5 premières pages détaillées gratuitement avant de payer.",
      primaryCta: "Essayer 5 pages gratuitement",
      footnote: "Mode Primaire (7–11 ans) · Dès 4,99 € · Sans abonnement",
    },
  },

  "personalized-gift-for-grandparents": {
    navLabel: "Cadeau personnalisé grands-parents",
    navSummary:
      "Un cahier des petits-enfants à colorier ensemble ou une carte cadeau instantanée.",
    breadcrumbLabel: "Cadeau personnalisé grands-parents",
    seoTitle:
      "Cadeau personnalisé grands-parents — Coloriage des petits-enfants",
    seoDescription:
      "Transformez les photos des petits-enfants en cahier de coloriage pour Mamie et Papi, ou offrez une carte cadeau Pictobook instantanée. 5 pages gratuites ; PDF dès 4,99 €.",
    productName:
      "Cahier de coloriage personnalisé Grands-Parents & Carte Cadeau Pictobook",
    productDescription:
      "Cadeau personnalisé prêt à imprimer mettant en scène les petits-enfants et les grands-parents, avec couverture et dédicace — ou bon cadeau Pictobook envoyé aussitôt.",
    hero: {
      eyebrow: "Deux façons d'offrir · Zéro délai de livraison",
      h1Line1: "Un cadeau personnalisé que les grands-parents",
      h1Accent: "sortent vraiment du tiroir",
      lead: "Mamie et Papi ont déjà assez de mugs au fond du placard. Transformez les photos des petits-enfants en cahier de coloriage à partager autour de la table, ou offrez un bon cadeau instantané pour qu'ils choisissent eux-mêmes leurs clichés.",
      primaryCta: "Créer leur cahier (5 pages offertes)",
      secondaryGiftCta: "Offrir un bon cadeau",
      footnote:
        "Imprimez aujourd'hui dès 4,99 € (5–30 pages) · Ou envoyez un bon cadeau Pictobook en 2 minutes · Sans livraison",
      imageAlt:
        "Photo de famille avec les petits-enfants transformée en page de coloriage à offrir aux grands-parents",
      floatingTopLabel: "Dédicace perso",
      floatingTopValue: "Incluse gratuitement",
      floatingBottomLabel: "Dernière minute",
      floatingBottomValue: "PDF ou bon cadeau",
    },
    highlights: {
      eyebrow: "Pourquoi ça touche juste",
      heading: "Un vrai moment à partager dès la prochaine visite",
      items: [
        {
          icon: "💛",
          title: "Une activité à partager dès la prochaine visite",
          body: "Imprimez le PDF en deux exemplaires pour que Mamie ou Papi puisse colorier la même photo côte à côte avec les petits-enfants.",
        },
        {
          icon: "✍️",
          title: "Couverture dédiée et petit mot signé des petits-enfants",
          body: "Ajoutez un titre comme « Le cahier de Mamie et Papi » et une dédicace personnelle signée de tous les prénoms.",
        },
        {
          icon: "🎟️",
          title: "Vous hésitez sur les photos ? Envoyez un bon cadeau",
          body: "Offrez un bon cadeau Pictobook en deux minutes pour que les grands-parents (ou un autre parent de la famille) importent leurs propres photos préférées.",
        },
        {
          icon: "⏱️",
          title: "Sauveur des cadeaux de dernière minute",
          body: "Fête des Grands-Mères demain matin, anniversaire ce soir ou réveillon de Noël : votre PDF A4 haute résolution est prêt en quelques minutes.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "À préparer soi-même ou en bon cadeau",
      heading: "Un cadeau plein d'attention en dix minutes",
      subheading:
        "Créez et imprimez le cahier depuis votre téléphone, ou envoyez directement un bon cadeau par e-mail.",
      steps: [
        {
          num: "01",
          title: "Rassemblez 5 à 30 photos de famille",
          body: "Mélangez les portraits des petits-enfants avec des moments passés avec Mamie et Papi : gâteau en cuisine, jardinage, lecture ou câlins.",
        },
        {
          num: "02",
          title: "Ajoutez la dédicace et testez 5 pages",
          body: "Écrivez votre titre et votre mot personnel, choisissez le niveau de détail et vérifiez 5 pages gratuitement avant de payer.",
        },
        {
          num: "03",
          title: "Imprimez ou offrez un bon cadeau",
          body: "Téléchargez le PDF dès 4,99 € pour le glisser dans une pochette avec des crayons de couleur, ou envoyez un bon cadeau Pictobook.",
        },
      ],
    },
    tips: {
      eyebrow: "Idées de présentation",
      heading: "Comment les familles offrent un Pictobook aux grands-parents",
      intro:
        "Quelques attentions simples suffisent à en faire le cadeau que tout le monde se passe autour de la table.",
      items: [
        {
          title: "Mettez aussi Mamie et Papi sur les pages",
          detail:
            "Ne mettez pas que des photos des enfants seuls : Papi qui pousse la balançoire ou Mamie qui prépare des crêpes déclenchent les plus grands sourires.",
        },
        {
          title: "Imprimez un exemplaire en réserve pour chez eux",
          detail:
            "Les grands-parents adorent garder une pile de feuilles prêtes dans le tiroir de la cuisine pour les mercredis et les vacances scolaires.",
        },
        {
          title: "Glissez-le avec une boîte de crayons de couleur",
          detail:
            "Une chemise kraft ou une reliure spirale faite en boutique de copies + une boîte de crayons nouée par un ruban : prêt à offrir.",
        },
        {
          title: "Faites colorier la couverture par les petits-enfants",
          detail:
            "Laissez les enfants colorier la page de couverture et signer la dédicace à la main avant d'offrir le cahier.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Questions sur le cadeau grands-parents",
      items: [
        {
          question: "Comment fonctionne le bon cadeau Pictobook ?",
          answer:
            "Vous commandez un bon cadeau sur notre page dédiée puis vous le transmettez à Mamie, Papi ou un proche. Ils l'utilisent ensuite dans le Studio Pictobook pour importer leurs photos, personnaliser la couverture et télécharger leur PDF imprimable.",
        },
        {
          question:
            "Quel niveau de détail choisir s'il y a plusieurs petits-enfants ?",
          answer:
            "Si les petits-enfants ont surtout entre 3 et 6 ans, choisissez Maternelle pour des formes larges. S'ils ont 7–11 ans ou si les grands-parents aiment colorier eux-mêmes aux crayons de couleur, le mode Primaire offre des scènes plus riches.",
        },
        {
          question: "Puis-je voir les coloriages avant de payer ?",
          answer:
            "Oui. Lorsque vous créez le cahier vous-même, les 5 premières pages sont générées gratuitement sans carte bancaire pour vérifier le rendu.",
        },
        {
          question:
            "Quel est le prix pour un cahier cadeau de 15 ou 20 pages ?",
          answer:
            "Le tarif démarre à 4,99 € pour 5 pages puis 0,75 € par page en plus : 12,49 € pour 15 pages, 16,24 € pour 20 pages. Paiement unique, réimprimable à volonté.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Prêt en quelques minutes",
      heading: "Offrez un cadeau autour duquel toute la famille se retrouve",
      body: "Créez un cahier des petits-enfants dès 4,99 € (5 premières pages offertes en aperçu) ou envoyez un bon cadeau Pictobook instantané.",
      primaryCta: "Essayer 5 pages gratuitement",
      secondaryGiftCta: "Offrir un bon cadeau",
      footnote:
        "PDF instantané ou bon cadeau · Paiement unique · Sans abonnement",
    },
  },

  "screen-free-travel-activity-kids": {
    navLabel: "Activité sans écran en voyage",
    navSummary:
      "Un cahier léger, sans batterie ni Wi-Fi, pour l'avion, le train et la voiture.",
    breadcrumbLabel: "Activité sans écran en voyage",
    seoTitle:
      "Activité sans écran en voyage pour enfant — Coloriage personnalisé",
    seoDescription:
      "Préparez un cahier de coloriage léger et sans écran avec votre famille, vos animaux et votre destination pour l'avion, le train ou la voiture. PDF A4 dès 4,99 €.",
    productName: "Cahier de coloriage de voyage sans écran Pictobook (PDF)",
    productDescription:
      "Activité de voyage légère et sans écran pour enfants de 3 à 11 ans : 5 à 30 pages de coloriage créées depuis vos photos, en PDF A4 ou Lettre US prêt à imprimer.",
    hero: {
      eyebrow: "Avion · Train · Voiture · Restaurant",
      h1Line1: "L'activité sans écran en voyage",
      h1Accent: "qui les occupe vraiment",
      lead: "Un cahier acheté à l'aéroport tient rarement plus de dix minutes. Quelques feuilles légères mettant en scène leur chien, leur famille et le lieu des vacances occupent les enfants en avion, en TGV ou sur l'autoroute, sans batterie ni Wi-Fi.",
      primaryCta: "Préparer un cahier voyage (5 pages offertes)",
      footnote:
        "5 à 30 pages en A4 ou Lettre US · Se glisse dans n'importe quel sac · Dès 4,99 € paiement unique",
      imageAlt:
        "Sélection de photos de famille et de vacances pour imprimer un cahier de coloriage de voyage sans écran",
      floatingTopLabel: "Zéro batterie",
      floatingTopValue: "100 % sans écran",
      floatingBottomLabel: "Format sac à dos",
      floatingBottomValue: "Imprimé avant de partir",
    },
    highlights: {
      eyebrow: "Pensé pour les vrais trajets",
      heading: "Pourquoi les parents glissent un Pictobook dans le sac cabine",
      items: [
        {
          icon: "✈️",
          title: "Plat et léger dans la pochette du siège",
          body: "Pas de boîte en plastique encombrante ni de pièces de puzzle qui roulent sous le siège d'en face. Imprimez 10 à 20 feuilles, pincez-les sur un sous-main fin et c'est parti.",
        },
        {
          icon: "🔋",
          title: "Sans chargeur ni connexion internet",
          body: "Fonctionne au décollage, à l'atterrissage, dans le TGV, au restaurant et sur la dernière heure de route quand la tablette est rangée.",
        },
        {
          icon: "🗺️",
          title: "Mélangez la maison et la destination",
          body: "Glissez des photos de votre animal ou de la maison à côté de la plage, du chalet ou de la maison des grands-parents où vous partez : ils adorent colorier le programme du séjour.",
        },
        {
          icon: "🧃",
          title: "Un verre de jus renversé ? Vous avez toujours le PDF",
          body: "Imprimez un jeu d'avance avant de partir ou réimprimez juste une feuille abîmée une fois arrivés, sans rien racheter.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Prêt la veille du départ",
      heading: "Imprimez-le le soir même avant de boucler les valises",
      subheading:
        "Même à 22 h la veille d'un départ matinal, votre cahier de voyage personnalisé est prêt en dix minutes.",
      steps: [
        {
          num: "01",
          title: "Choisissez 10 à 20 photos sur votre téléphone",
          body: "Mélangez des photos familières (famille, animaux, maison) avec quelques clichés du lieu où vous partez ou des proches que vous allez voir.",
        },
        {
          num: "02",
          title: "Testez 5 pages gratuitement",
          body: "Choisissez le mode Maternelle (3–6 ans) ou Primaire (7–11 ans) et validez vos 5 premières pages gratuites avant de payer.",
        },
        {
          num: "03",
          title: "Imprimez et glissez dans le sac",
          body: "Téléchargez le PDF A4 ou Lettre US dès 4,99 €, imprimez en recto simple et ajoutez une petite trousse de crayons rétractables.",
        },
      ],
    },
    tips: {
      eyebrow: "Checklist kit voyage",
      heading: "Le mini-kit coloriage qui ne met pas le bazar sur la tablette",
      intro:
        "Après quelques trajets en train et en avion avec des enfants, voici l'équipement le plus léger et le plus pratique.",
      items: [
        {
          title: "Un petit porte-bloc rigide ou une chemise cartonnée",
          detail:
            "Offre un support plat dans le siège auto ou en train et évite que les dessins finis ne soient froissés au fond du sac.",
        },
        {
          title: "8 à 10 crayons rétractables plutôt qu'une boîte de 64",
          detail:
            "Ils ne cassent pas en deux, n'ont pas besoin de taille-crayon dans l'avion et ne roulent pas partout sur la tablette.",
        },
        {
          title: "Adaptez le nombre de pages à la durée du trajet",
          detail:
            "10 pages (8,74 €) suffisent pour un trajet en TGV ou un week-end ; 20 pages (16,24 €) couvrent un vol long-courrier aller-retour et les attentes au restaurant.",
        },
        {
          title: "Gardez la moitié des feuilles pour le retour",
          detail:
            "Rangez la deuxième moitié dans votre sac pour sortir des pages toutes neuves sur le trajet du retour.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Questions sur le cahier de voyage sans écran",
      items: [
        {
          question:
            "En combien de temps vais-je recevoir le PDF avant de partir ?",
          answer:
            "Tout de suite. Importez vos photos, vérifiez les 5 premières pages gratuites et téléchargez le PDF imprimable en 5 à 10 minutes.",
        },
        {
          question:
            "Peut-on mettre des photos du lieu de vacances en plus des portraits ?",
          answer:
            "Oui : la maison des grands-parents, une plage, un train, une montagne ou le chien de la famille passent tous très bien en coloriage aux côtés des portraits des enfants.",
        },
        {
          question: "Et si je voyage avec deux enfants d'âges différents ?",
          answer:
            "Vous pouvez générer un cahier Maternelle (3–6 ans, formes simples) pour le plus jeune et un cahier Primaire (7–11 ans, scènes détaillées) pour l'aîné, même avec les mêmes photos.",
        },
        {
          question:
            "Puis-je imprimer en A4 en France et en Lettre US à l'étranger ?",
          answer:
            "Oui, Pictobook propose les deux formats (A4 21 × 29,7 cm et Lettre US 21,6 × 27,9 cm), pratique si vous devez réimprimer quelques feuilles pendant un voyage en Amérique du Nord.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Sac léger · Trajet serein",
      heading: "Préparez leur cahier de coloriage avant le prochain départ",
      body: "Essayez 5 pages gratuitement, imprimez en A4 ce soir et gardez les mains occupées de l'embarquement jusqu'à l'arrivée. Dès 4,99 €.",
      primaryCta: "Essayer 5 pages gratuitement",
      footnote: "PDF imprimable instantané · Dès 4,99 € · Sans abonnement",
    },
  },
};
