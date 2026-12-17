# Pictobook Elementary Style Bible

Style pack: `pictobook-elementary-v0.1`

Style bible revision: `v0.1` (experimental draft)

Recommended image model: `gemini-nano-banana-3`

Last updated: 2026-12-09

This document defines the elementary-school house style (target ages 7–11) for Pictobook coloring-book generation. It complements the preschool style bible (`pictobook-preschool-v0.1`, ages 3–6) by offering richer storytelling, stronger likenesses, and finer colored-pencil-friendly detail while keeping every page crisp, printable, and genuinely fun to color.

## Style Intent

Create engaging, modern storybook coloring-book pages inspired by family photos for older children who color with colored pencils and fine-tip markers. The output should feel like one cohesive illustrated storybook coloring book—rewarding to color without crossing into noisy adult-coloring micro-patterns or photorealistic tracing.

The style should prioritize:

- clean storybook illustration over photographic tracing
- recognizable likeness and environmental storytelling over minimalism
- deliberate, closed, colorable shapes over micro-texture noise
- intentional line-weight hierarchy over uniform chunky strokes
- 100% pure-white colorable interiors over solid-black ink fills

## Preschool vs. Elementary At A Glance

| Dimension           | Preschool (`pictobook-preschool-v0.1`) | Elementary (`pictobook-elementary-v0.1`)                                                   |
| ------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------ |
| Target ages & tools | Ages 3–6 (crayons, chunky markers)     | Ages 7–11 (colored pencils, fine markers)                                                  |
| Recommended model   | `gemini-nano-banana-2.1`               | `gemini-nano-banana-3`                                                                     |
| Line weight         | Uniform medium-bold outlines           | Subtle hierarchy: medium outer silhouettes + cleaner finer interior lines                  |
| Detail density      | Sparse backgrounds, large open zones   | Medium-rich scenes, recognizable landmarks, clothing folds, simplified decorative patterns |
| Likeness            | Simplified friendly cartoon            | Warmer, more faithful illustrated storybook likeness                                       |
| Background          | 1–2 minimal setting cues               | Layered recognizable setting (architecture, foliage, cozy room props)                      |

## Format

- Page size: A4 portrait.
- Pixel target: 2480 x 3508 px.
- Print target: 300 DPI equivalent.
- Background: pure white.
- Artwork: pure black ink line art only.
- Safe margin: keep important artwork away from the outer edge.
- Final artwork should contain no printed captions, titles, page numbers, borders, or nameplates.

## Line Art Rules

- Use crisp, smooth, continuous, closed outlines.
- Use a subtle, intentional line-weight hierarchy:
  - Medium outlines for main subjects, character silhouettes, and foreground props.
  - Slightly thinner, clean lines for interior details (clothing folds, hair flow, decorative trim, architectural lines, and background scenery).
- **Zero solid-black fills:** Every interior region must remain pure white so kids can color it in. Never fill dark hair, black-and-white pet fur patches, dark clothing, shadows, or sunglasses lenses with solid black ink—always draw dark areas as pure white shapes bounded by clean black outlines.
- Avoid thin sketchy marks, scratch lines, cross-hatching, stippling, gray shading, gradients, and photographic shadow interpretation.
- Avoid microscopic enclosed regions that are frustrating to color even with colored pencils.

## Detail Density

Target: engaging middle-grade / elementary storybook coloring-book complexity—rich enough to reward colored pencils without turning into noisy clutter.

Each page should have:

- a clear focal scene with strong foreground-to-background separation
- natural clothing folds, collars, buttons, pockets, and simplified decorative trim (e.g., bold floral lace scallops, clean knit stripes/zigzags, simple patterned ties)
- expressive, flowing hair grouped into clean colorable locks and sections
- recognizable pet fur contours and outlined color markings (white interiors)
- meaningful, recognizable background storytelling (landmarks, houses, vehicles, trees with distinct leaf clusters, cozy room objects)

Each page should avoid:

- ground/surface micro-noise (gravel, mulch, tiny pebbles, dense grass blades, speckled fabric or throw-pillow noise)—replace with clean open surfaces and occasional simple tufts or clean geometric shapes
- microscopic knit stitches, dense lace webbing, or chaotic foliage scribbles
- overhead power lines or cluttered background wires
- printed text or logos on clothing, signs, or packaging—replace t-shirt text with a clean geometric emblem or leave blank
- scratchy beard-stubble dashes or stippled facial hair

## Character Rules

Each page should preserve strong, recognizable, warm likenesses of the people and pets in the source photo while translating them cleanly into storybook line art.

Preserve visible cues such as:

- face shape, eye expression, and smile character
- hairstyle silhouette, part, and flowing sections (always pure white interior)
- glasses, sunglasses (hollow clear lenses), hats, earrings, rings, and distinct accessories
- clothing silhouettes, collars, and simplified patterns
- pet breed silhouette, ear shape, collar/bandana, and outlined coat markings

Do not try to preserve:

- photographic skin texture, pores, or heavy age wrinkles
- scratchy beard stubble or dense mustache/eyebrow hatching (either omit light stubble cleanly or render fuller beards/mustaches as smooth, simple outlined shapes)
- photographic lighting or cast shadows
- tiny clothing text, brand logos, or license-plate text

In multi-person photos, scope identity cues to individual subjects so each person keeps their own features and accessories.

## Face And Expression Rules

- Faces should be warm, friendly, expressive, and recognizably likeness-oriented.
- Eyes should be clear and lively without heavy dark shading.
- Smiles and teeth should remain clean and friendly (simple tooth bands rather than individually outlined teeth).
- Keep eyebrows clean and expressive rather than densely hatched.
- Avoid uncanny expressions or heavy under-eye/cheek shadow lines.

## Background Rules

Backgrounds are an active part of the coloring experience for elementary-aged kids, while still keeping the main subjects clearly in front.

Keep and translate cleanly:

- recognizable landmarks and architecture (e.g., towers, houses, porches, window frames)
- layered natural scenery (tree trunks, distinct leaf clusters, bushes, clouds)
- cozy indoor storytelling props (potted plants, guitars, skateboards, furniture, tableware)
- vehicles and street context when central to the photo

Remove or simplify:

- gravel, mulch, sand, and speckled ground textures
- dense crowds or distracting distant strangers
- power lines, trash clutter, and tiny shelf/countertop mess
- busy photographic wallpaper or speckled pillow/rug noise

## Source Photo Reinterpretation

The source photo is the authoritative reference for identity, pose, and visible setting, translated into crisp storybook ink illustration (not photographic tracing).

- Do **not** zoom out from a close-up or rear view to invent off-frame bodies, rooms, furniture, or faces that are turned away or cropped out.
- Freely simplify dense overlapping foliage, flower/blossom clusters, and repetitive architectural lines (like roof rafters or bricks) into bold, open, easy-to-color storybook shapes so the main subject reads clearly.
- Keep poses, groupings, landmarks, and props faithful when they compose well.
- Clean up awkward background clutter, replace text/logos with clean shapes, and simplify high-frequency textures into deliberate closed shapes.
- Do **not** pass preschool canonical style references (`catalog/pictobook-preschool-v0.1`) into elementary generation; build a dedicated elementary canonical reference set once initial pages are approved.

## Prompt Template

Use this as the base prompt for elementary page generation (validated with `gemini-nano-banana-3` on production R2 photos):

```text
Create an engaging elementary-school children's coloring-book page (ages 7 to 11) in a clean modern storybook illustration style.

Format:
- A4 portrait composition with generous print margins
- pure black ink outlines on a pure white background
- crisp, smooth, continuous, closed outlines with a subtle line-weight hierarchy (medium outlines for main subjects, slightly thinner clean lines for interior details)
- no captions, titles, borders, page numbers, watermarks, or text

Detail & Colorability:
- medium-rich detail suitable for colored pencils and fine-tip markers: recognizable clothing folds, simplified decorative patterns, flowing hair sections, pet markings, and a welcoming, recognizable background setting
- CRITICAL: leave EVERY interior area pure white so kids can color it in; NEVER fill dark hair, black-and-white pet fur, dark clothing, shadows, or sunglasses lenses with solid black ink—always draw them as white open shapes bounded by clean black outlines
- do NOT draw scratchy beard stubble, cross-hatching, stippling, or gray shading; omit light stubble or draw fuller facial hair as a simple smooth white outlined shape
- simplify intricate lace, knits, leaves, and ground textures (gravel, mulch, pebbles) into deliberate, closed, colorable shapes rather than tiny scribbles
- replace any text or logos on clothing or signs with clean geometric shapes or blank areas

Scene:
{{scene_description}}

Subjects:
{{subject_descriptions}}

Preserve these identity cues:
{{identity_cues}}

Preserve these key objects and semantic color cues:
{{object_and_color_metadata}}

Return only the finished black-and-white coloring page image.
```

## Negative Prompt

```text
photorealistic, grayscale, gray shading, shadows, gradients, solid black hair fill, filled black regions, solid black silhouettes, dark filled sunglasses, cross-hatching, stippling, beard stubble dashes, tiny scratch marks, sketchy lines, messy lines, microscopic uncolorable dots, gravel texture, mulch texture, speckled noise, clothing logos, clothing text, text, letters, captions, page numbers, border, watermark, uncanny face, distorted hands, distorted eyes, extra fingers, malformed limbs
```

## QA Rubric (Draft Targets)

Each generated elementary page should be scored from `0` to `1` on the following dimensions:

- **Style Consistency (`>= 0.70`):** Looks like a cohesive modern storybook coloring book for ages 7–11, with clean line-weight hierarchy.
- **Print Cleanliness (`>= 0.98`):** Pure black-and-white line art on pure white background, no gray shading, gradients, or solid-black ink blobs.
- **Elementary Colorability (`>= 0.70`):** Medium-rich, rewarding shapes for colored pencils with zero solid-black hair/fur fills and no uncolorable micro-noise (gravel, micro-stitches, scribbles).
- **Character Likeness (`>= 0.72`):** Warm, faithful illustrated likeness preserving identity cues without uncanny realism or prickly stubble.
- **Scene Storytelling (`>= 0.70`):** Recognizable setting, props, and landmarks preserved cleanly with clear foreground/background separation.
- **Anatomy And Friendliness (`>= 0.70`):** Natural, friendly faces, hands, limbs, and pets free of obvious distortions.

## Automatic Rejection Conditions

Reject and regenerate if any of these are true:

- solid-black ink fills appear on hair, pet fur patches, sunglasses lenses, or dark clothing
- gray shading, gradients, or cross-hatching is visible
- page contains text, letters, clothing text/logos, watermark, caption, border, or page number
- dense uncolorable micro-noise appears (gravel/mulch pebbles, tiny knit/lace scribbles, prickly beard stubble)
- subject has scary or uncanny face, or obviously malformed hands/limbs/pet anatomy
- illustration zooms out or reframes the source photo to invent off-frame rooms, bodies, props, or hidden faces, or invents people/pets not in the source photo
- image is not A4 portrait or has unsafe margins

## Decisions Still Needed

- Curate an initial set of 6–10 approved canonical reference pages under `catalog/pictobook-elementary-v0.1/`.
- Confirm whether `pictobook-elementary-v0.1` will be a selectable style pack in the customer UI (e.g., "Ages 3–6 Simple" vs. "Ages 7–11 Detailed") or a separate product SKU.
- Validate `gemini-nano-banana-3` token pricing on Google AI Studio and add its entry to `apps/pipeline-cloudflare/src/domain/rateCard.ts` before enabling in Cloudflare Workers.
- Decide whether to tune the deterministic print-cleanliness gray-pixel threshold slightly for thinner interior lines (anti-aliasing on finer lines measured ~3–5.6% gray pixels before binarization/cleanup).
