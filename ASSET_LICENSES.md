# Visual asset provenance

The app never hotlinks visual assets. Interface controls, portals, environments,
mascot, and reward artwork remain original project artwork.

The four local `public/speech/drawing-*.mp3` clips were generated for this
project on 2026-12-12 with Azure Speech's `he-IL-HilaNeural` voice. They name
a house, snail, turtle and hot-air balloon in Hebrew. Other drawing effects,
including the lion's growl, are synthesized locally; no microphone, hosted
speech service or system voice is used during play.

The standalone Hebrew letter names in `letter-pairs-names-he-v2.mp3` are
original synthetic readings, made from `he-IL-AvriNeural` with youthful
pitch shaping, not a recording of a child. `short-feedback-v1.mp3` contains
two short original acknowledgements for each supported locale. Both packs
are served locally; gameplay does not submit audio or text to a voice service.

Current boards use `letter-pairs-names-he-v3.mp3`: 22 standalone readings
by Azure Speech's adult `he-IL-AvriNeural`, at −5% rate without pitch or
formant shifting. `short-feedback-v2.mp3` contains four original short
acknowledgements in each locale (Avri, US Ana and GB Maisie). The previous
scoped packs remain available to already-open offline tabs.

## Generated vocabulary set

The seven vocabulary images below were generated specifically for this project
with Azure Foundry GPT-Image-2 on 2026-07-16. They are AI-generated outputs,
not third-party stock photographs, so no USDA, Unsplash, or other stock-photo
license or attribution applies to these files.

The shared prompt intent was a single familiar object or animal, centered and
fully visible, rendered as a coherent photorealistic studio image on a clean
white seamless background with soft natural lighting and shadow. The images
avoid text, logos, people, extra props, confusing context, and cropped body
parts so each concept remains immediately recognizable to a young child.

| Local file | Model and source | Generated source | Local processing |
| --- | --- | --- | --- |
| `public/assets/vocabulary/apple.webp` | Azure Foundry GPT-Image-2 | 1024 by 1024 PNG generated 2026-07-16 | Resized proportionally to 900 by 900, metadata omitted, encoded as high-quality WebP |
| `public/assets/vocabulary/banana.webp` | Azure Foundry GPT-Image-2 | 1024 by 1024 PNG generated 2026-07-16 | Resized proportionally to 900 by 900, metadata omitted, encoded as high-quality WebP |
| `public/assets/vocabulary/ball.webp` | Azure Foundry GPT-Image-2 | 1024 by 1024 PNG generated 2026-07-16 | Resized proportionally to 900 by 900, metadata omitted, encoded as high-quality WebP |
| `public/assets/vocabulary/car.webp` | Azure Foundry GPT-Image-2 | 1024 by 1024 PNG generated 2026-07-16 | Resized proportionally to 900 by 900, metadata omitted, encoded as high-quality WebP |
| `public/assets/vocabulary/shoe.webp` | Azure Foundry GPT-Image-2 | 1024 by 1024 PNG generated 2026-07-16 | Resized proportionally to 900 by 900, metadata omitted, encoded as high-quality WebP |
| `public/assets/vocabulary/dog.webp` | Azure Foundry GPT-Image-2 | 1024 by 1024 PNG generated 2026-07-16 | Resized proportionally to 900 by 900, metadata omitted, encoded as high-quality WebP |
| `public/assets/vocabulary/cat.webp` | Azure Foundry GPT-Image-2 | 1024 by 1024 PNG generated 2026-07-16 | Resized proportionally to 900 by 900, metadata omitted, encoded as high-quality WebP |

The estimated total Azure generation cost for this approved batch was $0.2114.
The original PNG outputs remain in the generating session artifacts rather
than the application bundle.

## Original emotion illustrations

The six files matching `public/assets/vocabulary/emotion-*.svg` are original
local vector illustrations created specifically for this repository. They have
no third-party source, no network dependency, and may be distributed under this
repository's license.

## Garden station and portrait treatment

`public/assets/garden/station.webp` is an illustrated garden railway stop generated
for this project with a text-only GPT-Image-2 request. No portrait, photograph
or reference image was submitted. The bundled Sean portrait was masked locally
on its original pixel canvas; device-selected portraits are not modified.

## Garden story drawings

`public/assets/garden/story-art.svg` contains original vector illustrations of the garden, fruit and plant stages made for this game. It contains no uploaded or personal media. The story scenes also reuse the existing bundled paintings.
