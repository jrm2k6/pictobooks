import type {
  SeoPageContent,
  SeoPageSlug,
  SeoPageUiLabels,
} from "./seoPages.types";

export const EN_SEO_UI_LABELS: SeoPageUiLabels = {
  homeBreadcrumb: "Home",
  backToHome: "Back to Pictobook home",
  relatedHeading: "More ways families use Pictobook",
  relatedSubheading:
    "Explore our other printable coloring book guides by age, occasion, and trip.",
  relatedHomeTitle: "Pictobook Home",
  relatedHomeSummary:
    "Overview, age comparison, and full one-time pricing breakdown.",
  footerGuidesHeading: "Guides",
  questionsPrefix: "Questions? Write to",
};

export const EN_SEO_PAGES: Record<SeoPageSlug, SeoPageContent> = {
  "photo-to-coloring-page": {
    navLabel: "Photo to Coloring Page",
    navSummary: "Turn real family photos into crisp black-and-white line art.",
    breadcrumbLabel: "Photo to Coloring Page",
    seoTitle: "Turn a Photo Into a Coloring Page — Clean Printable PDFs",
    seoDescription:
      "Convert 5–30 family photos into crisp black-and-white coloring pages with real line art, not noisy gray filters. Preview 5 pages free. US Letter & A4 PDF from $4.99.",
    productName: "Pictobook Photo-to-Coloring-Page Printable PDF",
    productDescription:
      'Turn 5–30 family photos into clean black-and-white printable coloring pages sized for US Letter (8.5×11") or A4, with custom cover, dedication note, and age-matched line weight.',
    hero: {
      eyebrow: "Photo to Line Art · Instant PDF",
      h1Line1: "Turn any family photo into a",
      h1Accent: "clean coloring page",
      lead: "Most photo-to-sketch filters leave muddy gray shadows and tiny black speckles that kids hate coloring. Pictobook redraws your photos as crisp black outlines on pure white paper, ready to print on US Letter or A4.",
      primaryCta: "Preview 5 Pages Free",
      footnote:
        "Start with 5–30 photos · Preview your first 5 pages free · Printable PDF from $4.99 (+$0.75/extra page) · One-time payment",
      imageAlt:
        "Before and after example showing a family photo redrawn as a crisp black-and-white coloring page",
      floatingTopLabel: "Pure White Paper",
      floatingTopValue: "No Gray Filter Noise",
      floatingBottomLabel: "2 Line Styles",
      floatingBottomValue: "Ages 3–6 & 7–11",
    },
    highlights: {
      eyebrow: "Why It Prints Better",
      heading: "Built for real crayons and home printers",
      items: [
        {
          icon: "✏️",
          title: "True black outlines, zero muddy shading",
          body: "Edge-detection apps leave dark blotches on hair, grass, and shadows that waste printer ink. Pictobook draws closed, clear shapes on clean white backgrounds so crayons and markers stay bright.",
        },
        {
          icon: "👧",
          title: "Pick bold lines or detailed scenes",
          body: "Choose Preschool (ages 3–6) for thick outlines and open spaces, or Elementary (ages 7–11) for finer facial features, clothing details, and backgrounds.",
        },
        {
          icon: "👀",
          title: "See 5 actual pages before you pay",
          body: "Upload your photos and generate the first 5 pages free with no credit card. Check the likeness and line weight yourself before unlocking the full PDF.",
        },
        {
          icon: "🖨️",
          title: "Sized for home printers and copy shops",
          body: 'Download a single high-resolution PDF formatted for US Letter (8.5×11") or A4 (210×297 mm), complete with a custom cover and dedication page.',
        },
      ],
    },
    howItWorks: {
      eyebrow: "How It Works",
      heading: "From camera roll to printable PDF in minutes",
      subheading: "Skip Photoshop, hand-tracing, and monthly subscriptions.",
      steps: [
        {
          num: "01",
          title: "Pick 5 to 30 photos",
          body: "Upload snapshots of your kids, pets, house, or trips straight from your phone or computer. Add a cover title and short dedication.",
        },
        {
          num: "02",
          title: "Check your 5 free previews",
          body: "Pick Preschool (3–6) or Elementary (7–11). We redraw your first 5 photos free so you can verify every face and outline before paying.",
        },
        {
          num: "03",
          title: "Download & print anywhere",
          body: "Pay once, starting at $4.99 for 5 pages, and download your print-ready US Letter or A4 PDF immediately.",
        },
      ],
    },
    tips: {
      eyebrow: "Photo Tips That Work",
      heading: "How to pick photos that convert cleanly",
      intro:
        "You don't need studio portraits. Everyday phone shots work great as long as the main subject is easy to see.",
      items: [
        {
          title: "Use bright, even daylight",
          detail:
            "Outdoor shade or near a window beats dim living-room lamps. Clear faces turn into much friendlier expressions in line art.",
        },
        {
          title: "Keep 1–3 main subjects in frame",
          detail:
            "Close-ups of your child, a sibling pair, or the family dog leave generous spaces to color. Big crowd shots from far away lose recognizable faces.",
        },
        {
          title: "Skip heavy backlight and motion blur",
          detail:
            "If faces are in dark silhouette against a bright sunset or mid-sprint blur, details soften. Pick frames where eyes and smiles are sharp.",
        },
        {
          title: "Mix portraits with a favorite object or place",
          detail:
            "Kids love coloring their own bike, backyard swing, or the family cat alongside portraits of themselves.",
        },
      ],
    },
    faq: {
      eyebrow: "Common Questions",
      heading: "Photo to coloring page FAQ",
      items: [
        {
          question: "How is Pictobook different from a free sketch filter?",
          answer:
            "Standard photo filters run edge detection on pixels, which turns hair, dark shirts, and messy backgrounds into cluttered gray static. Pictobook redraws the scene into clean, closed black outlines on pure white paper so kids can actually color inside the shapes.",
        },
        {
          question: "Can I convert just one photo, or do I need a full book?",
          answer:
            "Books start at 5 pages for $4.99, and you can preview all 5 pages free before deciding. Most parents quickly find 5 to 15 favorite shots on their phone—kids, pets, grandparents, and a recent trip—and print whichever pages they want whenever they need them.",
        },
        {
          question: "What paper sizes are supported?",
          answer:
            'Every download is a print-ready PDF formatted for either US Letter (8.5×11") or A4 (210×297 mm), so nothing gets awkwardly cropped on a home printer or at a local print shop.',
        },
        {
          question: "Are my family photos kept private?",
          answer:
            "Yes. Your photos are stored privately and used only to generate your coloring pages. They are never shared publicly or used to train public AI models.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Try It With Your Own Photos",
      heading: "See your first 5 photos as coloring pages for free",
      body: "Upload 5 to 30 photos, check the line art on screen with no credit card required, and download your printable PDF from $4.99 only if you love how they turned out.",
      primaryCta: "Start Your Free 5-Page Preview",
      footnote: "One-time payment · Starting at $4.99 · No subscription",
    },
  },

  "personalized-coloring-book": {
    navLabel: "Personalized Coloring Book",
    navSummary:
      "Custom cover, dedication note, and 5–30 pages from your photos.",
    breadcrumbLabel: "Personalized Coloring Book",
    seoTitle: "Personalized Coloring Book From Your Photos — Printable PDF",
    seoDescription:
      "Make a custom coloring book starring your child, family, and pets. Custom cover, dedication note, and 5–30 pages. Preview 5 pages free; printable PDF from $4.99.",
    productName: "Pictobook Personalized Printable Coloring Book",
    productDescription:
      "Custom printable coloring book made from 5–30 of your own family photos, including a personalized cover, dedication page, and age-adapted line art for ages 3–11.",
    hero: {
      eyebrow: "Custom Cover · Dedication · 5–30 Pages",
      h1Line1: "A personalized coloring book",
      h1Accent: "starring your own family",
      lead: "Skip generic name-swap templates and two-week shipping waits. Build a real 5 to 30 page coloring book from your own camera roll, with a custom cover, a dedication note, and instant US Letter or A4 printing.",
      primaryCta: "Build Your Book (5 Pages Free)",
      footnote:
        "5–30 pages · Custom cover & dedication included · From $4.99 (+$0.75/extra page) · Instant PDF download",
      imageAlt:
        "Printed personalized coloring book featuring custom family illustrations and cover",
      floatingTopLabel: "Custom Cover",
      floatingTopValue: "+ Dedication Page",
      floatingBottomLabel: "No Shipping Wait",
      floatingBottomValue: "Print Today",
    },
    highlights: {
      eyebrow: "What Makes It Personal",
      heading: "Real people and places on every page",
      items: [
        {
          icon: "📖",
          title: "Custom cover & personal dedication note",
          body: "Put your child's name on the cover and write a short note on the inside page for a birthday, a new baby sibling, or a holiday morning.",
        },
        {
          icon: "🐾",
          title: "Your kids, your pets, your actual home",
          body: "Kids notice immediately when the dog on page 4 has the exact floppy ears of their own dog, or when Grandma's kitchen is right there in the drawing.",
        },
        {
          icon: "💵",
          title: "Pay once, reprint favorites anytime",
          body: "A 15-page book costs $12.49 total (less than half of most mail-order custom books), and because you own the PDF, you can reprint a favorite page if juice spills on it.",
        },
        {
          icon: "🎯",
          title: "Tailored to ages 3–6 or 7–11",
          body: "Pick Preschool for chunky shapes or Elementary for storybook detail, so the book actually fits your child's hand and attention span.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Three Quick Steps",
      heading: "Ready to print before bedtime",
      subheading:
        "Upload your photos and approve your book in under ten minutes.",
      steps: [
        {
          num: "01",
          title: "Gather 5–30 favorite photos",
          body: "Pick moments from the past year, a family trip, or everyday life at home. Add your cover title and dedication message.",
        },
        {
          num: "02",
          title: "Preview 5 pages free",
          body: "Choose Preschool or Elementary line art and inspect your first 5 pages free, with no credit card needed.",
        },
        {
          num: "03",
          title: "Download, print, and bind",
          body: "Unlock the full US Letter or A4 PDF starting at $4.99. Print at home, staple along the edge, or spiral-bind at a local copy shop.",
        },
      ],
    },
    tips: {
      eyebrow: "Book-Building Ideas",
      heading: "Easy ways to turn a stack of pages into a real gift",
      intro:
        "A few small touches at print time make a home-printed PDF feel like a bookstore edition.",
      items: [
        {
          title: "Tell a mini story from page 1 to the end",
          detail:
            "Open with a smiling solo shot of your child, follow with family members and pets, include a favorite trip or park, and end with a goofy face.",
        },
        {
          title: "Use slightly heavier paper for markers",
          detail:
            "Standard 20lb copy paper works fine for crayons and colored pencils. For washable markers, 28–32lb (105–120 gsm) paper prevents bleed-through.",
        },
        {
          title: "Print single-sided",
          detail:
            "Single-sided pages let kids tear out finished drawings for the fridge without sacrificing the illustration on the back.",
        },
        {
          title: "Bind it in two minutes",
          detail:
            "Drop the pages into a clear-front report folder, tie them with ribbon through a three-hole punch, or ask any local print shop for a $3–$5 coil bind.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Personalized coloring book questions",
      items: [
        {
          question: "How much does a personalized coloring book cost?",
          answer:
            "Every book starts at $4.99 for 5 pages, plus $0.75 for each additional page up to 30 pages ($23.74 max). For example, a 10-page book is $8.74, 15 pages is $12.49, and 20 pages is $16.24. It's a one-time payment with no subscription.",
        },
        {
          question: "Is Pictobook a physical mailed book or a printable PDF?",
          answer:
            "Pictobook delivers an instant high-resolution printable PDF (US Letter or A4). That means zero shipping fees, no waiting two weeks for delivery, and the freedom to reprint favorite pages whenever you want.",
        },
        {
          question: "Do I get to see the pages before I pay?",
          answer:
            "Yes. Your first 5 pages are generated free so you can check how your actual photos look as coloring pages before paying anything.",
        },
        {
          question: "Can I add a custom title and dedication note?",
          answer:
            "Yes. Every book includes a personalized cover page and a dedication note at no extra cost.",
        },
        {
          question: "Can I make two books for siblings using the same photos?",
          answer:
            "Yes. Many families upload the same vacation photos twice—once in Preschool mode (ages 3–6) for the younger sibling and once in Elementary mode (ages 7–11) for the older one.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Start Tonight · Print Anytime",
      heading: "Turn this year's camera roll into their favorite coloring book",
      body: "Preview your first 5 pages free, add a custom cover and dedication note, and download a print-ready US Letter or A4 PDF starting at $4.99.",
      primaryCta: "Start Your Free 5-Page Preview",
      footnote: "5–30 pages · Starting at $4.99 · No credit card to preview",
    },
  },

  "coloring-book-for-toddlers": {
    navLabel: "Coloring Book for Toddlers",
    navSummary: "Big shapes and thick outlines made for ages 3–6 and crayons.",
    breadcrumbLabel: "Coloring Book for Toddlers",
    seoTitle:
      "Personalized Coloring Book for Toddlers & Preschoolers (Ages 3–6)",
    seoDescription:
      "Turn family photos into bold, chunky coloring pages built for toddlers and preschoolers (ages 3–6). Big simple shapes made for crayons. Preview 5 pages free; PDF from $4.99.",
    productName: "Pictobook Preschool & Toddler Coloring Book PDF (Ages 3–6)",
    productDescription:
      "Personalized printable PDF coloring book designed for ages 3–6 with thick outlines, simplified backgrounds, and big open shapes made for chunky crayons.",
    hero: {
      eyebrow: "Preschool Mode · Ages 3–6",
      h1Line1: "Big, bold coloring pages",
      h1Accent: "made for little hands",
      lead: "Most coloring books are too busy for three- and four-year-olds. Pictobook's Preschool mode simplifies your family photos into thick black outlines and wide open spaces so toddlers recognize Mom, Dad, and the dog right away.",
      primaryCta: "Preview 5 Toddler Pages Free",
      footnote:
        "Built for ages 3–6 · Thick outlines for crayons & washable markers · Printable PDF from $4.99",
      imageAlt:
        "Comparison showing thick bold coloring page outlines tailored for preschoolers and toddlers",
      floatingTopLabel: "Preschool Style",
      floatingTopValue: "Bold Thick Lines",
      floatingBottomLabel: "Best Tools",
      floatingBottomValue: "Chunky Crayons",
    },
    highlights: {
      eyebrow: "Designed for Ages 3–6",
      heading: "Why toddlers actually finish these pages",
      items: [
        {
          icon: "🖍️",
          title: "Wide shapes for chunky crayons",
          body: "Tiny fiddly details frustrate preschoolers. Preschool mode strips away background clutter and draws generous, open shapes that match a toddler's grip.",
        },
        {
          icon: "🐶",
          title: "Instant recognition keeps them pointing",
          body: "\"That's me! That's Coco!\" Seeing their own face, favorite stuffed animal, or family pet holds attention far longer than another generic cartoon truck.",
        },
        {
          icon: "🔄",
          title: "Reprint their #1 page five times",
          body: "Toddlers love repeating the exact same drawing. Because you get a printable PDF, you can print another copy of the family dog page in ten seconds.",
        },
        {
          icon: "✨",
          title: "Start small with 5–10 pages",
          body: "You don't need a 30-page binder for a three-year-old. A 5-page ($4.99) or 10-page ($8.74) book is the sweet spot for quiet afternoons.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Simple Setup",
      heading: "Ready for quiet time in five minutes",
      subheading:
        "Pick a handful of clear photos from your phone and let Preschool mode handle the simplification.",
      steps: [
        {
          num: "01",
          title: "Upload 5–10 clear photos",
          body: "Choose close-ups of your toddler, parents, siblings, pets, or favorite toys. Add their name to the cover.",
        },
        {
          num: "02",
          title: "Select Preschool (Ages 3–6)",
          body: "Preview your first 5 pages free and check that the shapes are big, friendly, and uncluttered.",
        },
        {
          num: "03",
          title: "Print & hand over the crayons",
          body: "Download the US Letter or A4 PDF from $4.99 and print single-sided sheets whenever you need a calm screen-free stretch.",
        },
      ],
    },
    tips: {
      eyebrow: "Parent Tips for Ages 3–6",
      heading: "Photos that work best for toddlers",
      intro:
        "For younger kids, simpler source photos produce the boldest, happiest pages.",
      items: [
        {
          title: "Stick to one or two people per photo",
          detail:
            "A close-up of your child holding a teddy bear or hugging the dog turns into huge, easy-to-color shapes.",
        },
        {
          title: "Include everyday favorites",
          detail:
            "Their balance bike, favorite rain boots, the family car, or Grandma's cat are often the pages toddlers ask to color first.",
        },
        {
          title: "Use washable chunky crayons or dot markers",
          detail:
            "The thick outlines in Preschool mode hold up nicely under beeswax crayons, triangular toddler crayons, and washable markers.",
        },
        {
          title: "Hand out 2 or 3 pages at a time",
          detail:
            "Keeping the rest of the printed stack tucked away turns a 10-page book into a full week of fresh afternoon activities.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Toddler & preschool coloring book FAQ",
      items: [
        {
          question: "Is this suitable for a 3-year-old?",
          answer:
            "Yes. Preschool mode is specifically designed for ages 3–6, with thick black outlines, simplified backgrounds, and big open areas built for crayons and chunky markers.",
        },
        {
          question: "How many pages should I make for a toddler?",
          answer:
            "For 3- to 5-year-olds, 5 pages ($4.99) or 10 pages ($8.74) is a comfortable starting size. Since it's a PDF, you can always reprint their favorite pages as many times as you like.",
        },
        {
          question: "What if a photo has a messy living room behind my child?",
          answer:
            "Preschool mode automatically simplifies busy backgrounds so your child stays the clear focus of the page. You can also preview your first 5 pages free to confirm before paying.",
        },
        {
          question: "Does it print on normal home printer paper?",
          answer:
            'Yes. You choose US Letter (8.5×11") or A4 (210×297 mm) and print right on standard printer paper—or slightly thicker paper if your toddler uses heavy washable markers.',
        },
      ],
    },
    finalCta: {
      eyebrow: "Preview 5 Pages Free",
      heading: "See them spot themselves on the very first page",
      body: "Try Preschool mode on 5 of your own photos for free, no credit card needed. Unlock your printable PDF from $4.99.",
      primaryCta: "Preview 5 Toddler Pages Free",
      footnote: "Ages 3–6 Preschool mode · From $4.99 · Instant PDF",
    },
  },

  "coloring-book-for-kids": {
    navLabel: "Coloring Book for Kids",
    navSummary: "Richer storybook scenes and detail for ages 7–11.",
    breadcrumbLabel: "Coloring Book for Kids",
    seoTitle: "Personalized Coloring Book for Kids (Ages 7–11) — Printable PDF",
    seoDescription:
      "Turn real vacation, sports, and family photos into detailed storybook coloring pages for kids ages 7–11. Made for colored pencils. Preview 5 pages free; PDF from $4.99.",
    productName: "Pictobook Elementary Kids Coloring Book PDF (Ages 7–11)",
    productDescription:
      "Detailed printable PDF coloring book for kids ages 7–11, transforming 5–30 real photos into rich storybook scenes built for colored pencils and fine-tip markers.",
    hero: {
      eyebrow: "Elementary Mode · Ages 7–11",
      h1Line1: "Detailed coloring books",
      h1Accent: "older kids won't outgrow",
      lead: "Seven- to eleven-year-olds roll their eyes at babyish outlines. Pictobook's Elementary mode turns your family trips, sports moments, and pets into rich, storybook-style line art made for colored pencils and fine markers.",
      primaryCta: "Preview 5 Pages Free",
      footnote:
        "Elementary detail mode (ages 7–11) · 5–30 pages · US Letter & A4 PDF from $4.99",
      imageAlt:
        "Detailed storybook-style coloring page generated from a family photo for elementary-age kids",
      floatingTopLabel: "Elementary Style",
      floatingTopValue: "Richer Scene Detail",
      floatingBottomLabel: "Best Tools",
      floatingBottomValue: "Colored Pencils",
    },
    highlights: {
      eyebrow: "Made for Ages 7–11",
      heading: "Real detail that holds an older kid's focus",
      items: [
        {
          icon: "🏔️",
          title: "Keeps the scenery, clothes, and props",
          body: "Elementary mode preserves trees, waves, backpacks, jerseys, and architecture so a single page can easily fill a rainy Saturday afternoon.",
        },
        {
          icon: "⚽",
          title: "Turn hobbies and trips into a themed edition",
          body: "Build a soccer season book, a summer beach-trip journal, or a pet-portrait edition with up to 30 pages and a custom cover title.",
        },
        {
          icon: "🎨",
          title: "Clean lines built for shading and blending",
          body: "Fine, crisp black outlines give older kids room to shade with colored pencils, gel pens, or fine-tip markers without dark photo noise getting in the way.",
        },
        {
          icon: "👫",
          title: "Same photos, different difficulty for siblings",
          body: "Have a 4-year-old and a 9-year-old? Generate the exact same family trip in Preschool mode for one and Elementary mode for the other.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "How It Works",
      heading: "Build a custom 5 to 30 page edition in minutes",
      subheading:
        "Let your kid help pick the photos. At this age, choosing what goes in the book is half the fun.",
      steps: [
        {
          num: "01",
          title: "Pick 5 to 30 favorite shots",
          body: "Choose vacation landscapes, sports action, pets, or group shots with cousins and friends. Write a custom cover title and dedication.",
        },
        {
          num: "02",
          title: "Choose Elementary (Ages 7–11)",
          body: "Generate your first 5 pages free so you and your child can inspect the level of detail before paying.",
        },
        {
          num: "03",
          title: "Download & print your PDF",
          body: "Pay once (from $4.99 for 5 pages up to $23.74 for 30 pages) and print on US Letter or A4 paper immediately.",
        },
      ],
    },
    tips: {
      eyebrow: "Ideas Older Kids Love",
      heading: "Themes that make a 7–11 year old actually want to color",
      intro:
        "Kids in elementary school love feeling like the book was made specifically for their world.",
      items: [
        {
          title: "Sports, dance, or music recitals",
          detail:
            "Action photos on the soccer pitch, riding a bike, or holding a guitar translate into dynamic scenes with uniforms, gear, and fields to color.",
        },
        {
          title: "Summer vacation scrapbook",
          detail:
            "Combine 15–20 photos from a camping trip, beach week, or city visit. Let them color the scenes and write captions underneath each page.",
        },
        {
          title: "Pets and backyard wildlife",
          detail:
            "Close-ups of the family dog, cat, guinea pig, or horses at riding camp give colored-pencil fans plenty of fur and background texture to play with.",
        },
        {
          title: "Pair with a fresh 24-pack of colored pencils",
          detail:
            "Printing on heavier 28–32lb paper alongside a new tin of colored pencils makes an instant birthday or holiday gift under $20.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Kids coloring book questions (ages 7–11)",
      items: [
        {
          question: "How is Elementary mode different from Preschool mode?",
          answer:
            "Preschool mode (ages 3–6) uses thick outlines and simplified backgrounds for crayons. Elementary mode (ages 7–11) keeps richer storybook detail (clothing patterns, scenery, and finer features) built for colored pencils and fine-tip markers.",
        },
        {
          question: "How many pages work best for an older child?",
          answer:
            "For ages 7–11, 15 pages ($12.49) to 20 pages ($16.24) gives plenty of scenes to work through, and you can go up to 30 pages ($23.74) for a big holiday or summer-break edition.",
        },
        {
          question: "Can my child preview the pages before I buy?",
          answer:
            "Yes. The first 5 pages are generated free with no credit card required, so you can check the detail level together before unlocking the full book.",
        },
        {
          question: "Does it work with group photos of friends or cousins?",
          answer:
            "Yes. Photos with 2 to 4 kids in clear daylight work well in Elementary mode. Very wide crowd shots with tiny faces work better as tighter crops.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Preview 5 Pages Free",
      heading: "Give them a coloring book that actually matches their age",
      body: "Upload 5 to 30 photos, pick Elementary mode, and preview your first 5 detailed pages free before paying a cent.",
      primaryCta: "Start Your Free 5-Page Preview",
      footnote: "Elementary mode (ages 7–11) · From $4.99 · No subscription",
    },
  },

  "personalized-gift-for-grandparents": {
    navLabel: "Gift for Grandparents",
    navSummary:
      "Make a grandchild coloring book or send an instant gift voucher.",
    breadcrumbLabel: "Personalized Gift for Grandparents",
    seoTitle: "Personalized Gift for Grandparents — Grandkids Coloring Book",
    seoDescription:
      "Turn photos of the grandkids into a printable coloring book for Grandma and Grandpa—or send a Pictobook gift voucher instantly. Preview 5 pages free; PDF from $4.99.",
    productName:
      "Pictobook Personalized Grandparents Coloring Book & Gift Voucher",
    productDescription:
      "Thoughtful printable coloring book starring the grandkids and grandparents, with custom cover and dedication note—or send an instant Pictobook gift voucher.",
    hero: {
      eyebrow: "Two Ways to Gift · Zero Shipping Deadlines",
      h1Line1: "A personalized gift",
      h1Accent: "grandparents actually use",
      lead: "Grandparents don't need another mug for the back of the cupboard. Turn photos of the grandkids into a custom coloring book they can color together at the kitchen table, or send an instant gift voucher so they pick the photos themselves.",
      primaryCta: "Make Their Book (5 Pages Free)",
      secondaryGiftCta: "Send a Gift Voucher",
      footnote:
        "Print today from $4.99 (5–30 pages) · Or send a Pictobook gift voucher in 2 minutes · No shipping wait",
      imageAlt:
        "Family photo with grandchildren transformed into a printable coloring book page for grandparents",
      floatingTopLabel: "Custom Dedication",
      floatingTopValue: "Included Free",
      floatingBottomLabel: "Last-Minute Friendly",
      floatingBottomValue: "Instant PDF or Voucher",
    },
    highlights: {
      eyebrow: "Why Grandparents Love It",
      heading: "Personal, screen-free, and ready for the next visit",
      items: [
        {
          icon: "💛",
          title: "An activity for the next visit",
          body: "Print two copies of the PDF so Grandma or Grandpa can sit beside the grandkids and color the same family photo together.",
        },
        {
          icon: "✍️",
          title: "Includes a personal dedication page",
          body: "Add a custom cover title like “Nana & Pop-Pop's Coloring Book” and a personal dedication signed by all the grandkids.",
        },
        {
          icon: "🎟️",
          title: "Not sure which photos to pick? Send a gift voucher",
          body: "Buy a Pictobook gift voucher in two minutes so grandparents (or another parent in the family) can upload their own favorite photos whenever they're ready.",
        },
        {
          icon: "⏱️",
          title: "Zero shipping stress for last-minute occasions",
          body: "For Mother's Day tomorrow morning, a birthday dinner tonight, or Christmas Eve, your high-res US Letter or A4 PDF is ready in minutes.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Make It Yourself or Send a Voucher",
      heading: "Thoughtful in ten minutes flat",
      subheading:
        "Build the printed book yourself from your phone, or email a gift voucher right away.",
      steps: [
        {
          num: "01",
          title: "Pick 5–30 family photos",
          body: "Mix photos of the grandkids with moments spent baking, gardening, reading, or hugging Grandma and Grandpa.",
        },
        {
          num: "02",
          title: "Add a cover & preview 5 pages free",
          body: "Write your cover title and dedication note, pick Preschool or Elementary line art, and check 5 pages free before paying.",
        },
        {
          num: "03",
          title: "Print, wrap, or send a voucher",
          body: "Download your PDF from $4.99 and tuck it into a folder with fresh colored pencils—or send a digital gift voucher directly.",
        },
      ],
    },
    tips: {
      eyebrow: "Gifting Ideas",
      heading: "How families wrap and present a Pictobook for grandparents",
      intro:
        "A few simple touches turn a printable PDF into the gift everyone passes around the table.",
      items: [
        {
          title: "Put Grandma and Grandpa in the pages too",
          detail:
            "Don't just upload solo shots of the kids. Photos of Grandpa pushing a swing or Grandma baking cookies get the biggest smiles.",
        },
        {
          title: "Print two copies: one for their house, one to color now",
          detail:
            "Grandparents love keeping a fresh stack of coloring pages in the kitchen drawer for whenever the grandkids drop by.",
        },
        {
          title: "Pair with colored pencils in a simple gift bag",
          detail:
            "Slip the printed pages into a kraft folder or have a local copy shop spiral-bind it for a few dollars, then tie a pack of colored pencils on top.",
        },
        {
          title: "Have the kids color the cover before gifting",
          detail:
            "Let the grandkids color the cover page and sign the dedication page in their own handwriting before you hand it over.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Grandparents gift FAQ",
      items: [
        {
          question: "How does the Pictobook gift voucher work?",
          answer:
            "Purchase a voucher through our gift page and share it with Grandma, Grandpa, or another parent. They redeem it in the Pictobook Studio to upload their own photos, customize the cover and dedication, and download their printable PDF.",
        },
        {
          question:
            "Which age level should I pick if there are multiple grandkids?",
          answer:
            "If most of the grandkids are 3–6, pick Preschool for bold, easy shapes. If the book is for older grandkids (7–11) or for grandparents to enjoy coloring themselves, Elementary mode gives richer detail for colored pencils.",
        },
        {
          question: "Can I preview the pages before paying?",
          answer:
            "Yes. When you build a book yourself, the first 5 pages are generated free with no credit card required so you can make sure the likenesses look great.",
        },
        {
          question: "How much does a 15- or 20-page gift book cost?",
          answer:
            "Books start at $4.99 for 5 pages plus $0.75 per extra page. A 15-page gift book is $12.49 and a 20-page book is $16.24, one-time payment, printable as many times as you like.",
        },
      ],
    },
    finalCta: {
      eyebrow: "Ready in Minutes",
      heading: "Give them a gift the whole table will gather around",
      body: "Build a custom grandkids coloring book from $4.99 (first 5 pages free to preview) or send an instant Pictobook gift voucher.",
      primaryCta: "Start Your Free 5-Page Preview",
      secondaryGiftCta: "Give a Gift Voucher",
      footnote:
        "Instant PDF or Gift Voucher · One-time payment · No subscription",
    },
  },

  "screen-free-travel-activity-kids": {
    navLabel: "Screen-Free Travel Activity",
    navSummary:
      "Packable, zero-battery coloring PDFs for flights and road trips.",
    breadcrumbLabel: "Screen-Free Travel Activity for Kids",
    seoTitle: "Screen-Free Travel Activity for Kids — Printable Coloring Book",
    seoDescription:
      "Pack a lightweight, screen-free travel coloring book starring your own family, pets, and destination. Instant US Letter & A4 PDF from $4.99. Preview 5 pages free.",
    productName: "Pictobook Screen-Free Travel Coloring Book PDF",
    productDescription:
      "Lightweight printable travel coloring book made from 5–30 family and destination photos for flights, trains, and road trips. Instant US Letter or A4 PDF.",
    hero: {
      eyebrow: "Flights · Road Trips · Restaurants",
      h1Line1: "The screen-free travel activity",
      h1Accent: "that actually buys you quiet",
      lead: "Generic airport coloring pads last about six minutes. A lightweight stack of coloring pages starring your own dog, your family, and the place you're visiting keeps kids happily busy on planes, trains, and long drives, with no batteries or Wi-Fi.",
      primaryCta: "Make a Travel Book (5 Pages Free)",
      footnote:
        "Print 5–30 pages on US Letter or A4 · Fits in a seatback pocket · From $4.99 one-time payment",
      imageAlt:
        "Uploading family and vacation photos to create a printable screen-free travel coloring book",
      floatingTopLabel: "Zero Batteries",
      floatingTopValue: "100% Screen-Free",
      floatingBottomLabel: "Packable PDF",
      floatingBottomValue: "Print Before Boarding",
    },
    highlights: {
      eyebrow: "Built for Real Trips",
      heading: "Why parents pack a Pictobook before every flight",
      items: [
        {
          icon: "✈️",
          title: "Fits flat in any carry-on or seatback pocket",
          body: "No bulky plastic kits or loose puzzle pieces rolling under row 14. Print 10–20 sheets, clip them to a slim clipboard, and slip it into a backpack.",
        },
        {
          icon: "🔋",
          title: "Works without chargers, headphones, or Wi-Fi",
          body: "Works during takeoff, landing, restaurant waits, and the last ninety minutes of a drive when tablets are dead or put away.",
        },
        {
          icon: "🗺️",
          title: "Mix home favorites with trip previews",
          body: "Upload photos of your family pet alongside a photo of the beach, cabin, or grandparents' house you're heading to. Kids love coloring where they're going.",
        },
        {
          icon: "🧃",
          title: "Spilled juice? You still have the PDF",
          body: "Print an extra set before you leave or reprint a single crumpled page at your destination without buying a whole new book.",
        },
      ],
    },
    howItWorks: {
      eyebrow: "Night-Before Prep",
      heading: "Print it the evening before you leave",
      subheading:
        "Even if you're packing at 10 p.m. before an early flight, you can have a custom travel book ready in ten minutes.",
      steps: [
        {
          num: "01",
          title: "Pick 10–20 photos on your phone",
          body: "Combine familiar family and pet photos with a few shots of where you're traveling or who you're visiting.",
        },
        {
          num: "02",
          title: "Preview 5 pages free",
          body: "Choose Preschool (ages 3–6) or Elementary (ages 7–11) and check the first 5 pages free before paying.",
        },
        {
          num: "03",
          title: "Print & clip to a travel board",
          body: "Download the US Letter or A4 PDF from $4.99, print single-sided, and pack it with a small pouch of twistable crayons.",
        },
      ],
    },
    tips: {
      eyebrow: "Travel Packing Checklist",
      heading: "A simple travel coloring kit that doesn't spill everywhere",
      intro:
        "After a few flights with kids, here is the lightest setup that actually stays neat on a tray table.",
      items: [
        {
          title: "Bring a slim clipboard or stiff folder",
          detail:
            "Gives kids a flat drawing surface in the car seat or on a bouncy train, and keeps finished pages from getting crushed in a tote.",
        },
        {
          title: "Pack 8–10 twistable crayons instead of a 64-box",
          detail:
            "Twistable crayons don't snap in half, don't need a sharpener on an airplane, and won't roll as far as round pencils.",
        },
        {
          title: "Match page count to trip length",
          detail:
            "10 pages ($8.74) is plenty for a 2-hour flight or weekend drive; 20 pages ($16.24) covers a round-trip international flight plus restaurant waits.",
        },
        {
          title: "Save half the pages for the trip home",
          detail:
            "Tuck the second half of the printed stack in your own bag so they get a fresh batch of pages for the return leg.",
        },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Travel coloring book questions",
      items: [
        {
          question: "How fast can I get the PDF before our flight?",
          answer:
            "Immediately. Upload your photos, preview the first 5 pages free, and download the full printable PDF in about 5 to 10 minutes.",
        },
        {
          question:
            "Can I use photos of our vacation destination, not just family?",
          answer:
            "Yes. Photos of the grandparents' house, a favorite park, a train, a beach, or your family pet all convert cleanly alongside portraits of your kids.",
        },
        {
          question:
            "What if I have two kids of different ages traveling together?",
          answer:
            "You can create a Preschool book (ages 3–6, bold shapes) for your younger child and an Elementary book (ages 7–11, detailed scenes) for your older child, even from the exact same photos.",
        },
        {
          question: "Does it print on both US Letter and European A4 paper?",
          answer:
            'Yes. You can download your PDF sized for US Letter (8.5×11") or A4 (210×297 mm), which is handy if you want to reprint pages while traveling abroad.',
        },
      ],
    },
    finalCta: {
      eyebrow: "Pack Lighter · Less Screen Time",
      heading: "Build their travel coloring book before your next trip",
      body: "Preview your first 5 pages free, print on US Letter or A4 paper tonight, and keep little hands happy from boarding to landing. Starting at $4.99.",
      primaryCta: "Start Your Free 5-Page Preview",
      footnote: "Instant printable PDF · Starting at $4.99 · No subscription",
    },
  },
};
