# Off Day design standards (permanent)

Decided by Aubrey Wright, founder, on 18 Dec 2026. These are product standards, not suggestions for one
release. Change them only with Aubrey's explicit approval, and record the change here with its date.
Tests that enforce them: `tests/unit/designStandards.test.ts`, `tests/unit/nativeMotion.test.ts` (shared tokens),
`tests/unit/sheetScroll.test.ts`.

## 1. Identity: 70% modern product, 30% editorial travel

Off Day is a modern dating app with an editorial personality, not a magazine with dating features.
The four parts of the identity: modern dating product, editorial travel brand, personal city guide, private network.

| Screen | Character |
|---|---|
| Crossroads | The most editorial and travel-led: the city and the day off feel distinctive |
| Discover | Modern dating: large, beautiful member photos and simple interactions |
| Profile | Photo-led, personal, easy to navigate; the shared route clearly presented |
| Messages | Usability first: clear and familiar. No editorial styling |
| Me | Clean, modern and personal |

Avoid making the product overly editorial, bohemian, decorative or excessively minimal.

## 2. One design system for iOS, Android and web

The tokens are defined once per platform and must match: `app/styles/base.css` (web) and
`mobile/src/lib/motionTokens.ts` (app). A test fails if they differ.

- **Colour:** cobalt `#2944e6` is the only action colour, and also marks "Both off". Deep navy `#111a33` is for dark
  surfaces (the tab bar, photo captions). Warm white `#f7f5f1` is the page. Ink `#1b1b1f` is for text. Green
  `#136c3a` is only for Work checked and Matched. Everything else is neutral.
- **Type:** Fraunces (600, and 500 italic for quotes) for city names, screen titles and member names only. Never
  for buttons, body text, form fields or messages. The interface face is the sans-serif (Plus Jakarta Sans on the
  web, the system face in the app). Scale: hero 44, title 32, header 22, name 20, body 16, small 13, label 11.
  Datelines and section labels are small, bold, letter-spaced capitals ("SAT 19 DEC · IN 2 DAYS").
- **Space and shape:** 16 page margin, 12–14 between blocks; cards 18 corner radius, buttons 14, chips and pills
  fully round; every touch target at least 44.
- **Buttons:** one primary (cobalt, filled) per screen area; secondary is outlined; destructive actions are
  only in menus and confirmations.
- **Icons:** one stroke style, 2.2 weight, rounded ends.
- **Motion:** the approved 1 Dec spec (fades, sheet slides, the match moment) is unchanged, with reduced-motion
  versions. Transitions are consistent across screens.
- **Readability and performance:** Fraunces ships inside the app (no download at runtime) and loads with
  `display=swap` on the web. Text over photos always sits on a solid or dark-washed area that meets 4.5:1.

## 3. City photography

The hero supports licensed city photography, but nothing is purchased or licensed until the cities with real
member activity are known (Aubrey, 18 Dec). Every screen must look complete and attractive without photos. When
photos come: one licensed image per city, stored on our own storage, with a dark wash behind any text.

## 4. Member photos

Onboarding gives helpful guidance (good light, face visible, no group shots) and sensible technical limits
(minimum size, accepted formats, resized on the phone). Photo quality must never be an unnecessary barrier to
finishing a profile, and members can always update their photos.

## 5. Matching language must be true

"Looks like you're both off" appears only when both members genuinely have an off day in the same city on the
same day. Otherwise the line describes the actual overlap (for example "You cross paths in Denver on Saturday"
or "You're off Saturday, they're working"). The wording comes from one shared function, `lib/overlap.ts`, on
every platform.

## 6. Privacy: permanent principle

Member routes, city and date overlaps, location information and identifiable travel behaviour are never shared
with commercial partners, in any form, now or later. Any future local recommendations or partnerships are built
so partners never receive member data. This is a permanent product principle, not a launch restriction.
Existing rules stay: others only see the days they share a city with you; no live location; tour and company
names stay private unless the member shares them.

## 7. Scope discipline

Design work preserves all existing functionality and privacy rules and adds no unnecessary features.
"Your day in [City]" is a few prompts that use the existing plan types (coffee, a walk, food, live music, which is
the "show" plan type), not a travel guide.
