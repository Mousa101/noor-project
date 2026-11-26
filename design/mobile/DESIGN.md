---
name: Noor Spiritual Serenity
colors:
  surface: '#fbf9f2'
  surface-dim: '#dcdad3'
  surface-bright: '#fbf9f2'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f5f4ed'
  surface-container: '#f0eee7'
  surface-container-high: '#eae8e1'
  surface-container-highest: '#e4e2dc'
  on-surface: '#1b1c18'
  on-surface-variant: '#414845'
  inverse-surface: '#30312c'
  inverse-on-surface: '#f3f1ea'
  outline: '#717975'
  outline-variant: '#c1c8c4'
  surface-tint: '#41655a'
  primary: '#00261d'
  on-primary: '#ffffff'
  primary-container: '#173c32'
  on-primary-container: '#80a799'
  inverse-primary: '#a8cfc1'
  secondary: '#406654'
  on-secondary: '#ffffff'
  secondary-container: '#bfe9d2'
  on-secondary-container: '#446a58'
  tertiary: '#2b1f00'
  on-tertiary: '#ffffff'
  tertiary-container: '#453300'
  on-tertiary-container: '#b69b5d'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#c3ebdc'
  primary-fixed-dim: '#a8cfc1'
  on-primary-fixed: '#002019'
  on-primary-fixed-variant: '#294d43'
  secondary-fixed: '#c2ecd5'
  secondary-fixed-dim: '#a6d0ba'
  on-secondary-fixed: '#002115'
  on-secondary-fixed-variant: '#284e3d'
  tertiary-fixed: '#fedf9b'
  tertiary-fixed-dim: '#e1c381'
  on-tertiary-fixed: '#251a00'
  on-tertiary-fixed-variant: '#58440e'
  background: '#fbf9f2'
  on-background: '#1b1c18'
  surface-variant: '#e4e2dc'
typography:
  headline-xl:
    fontFamily: IBM Plex Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.01em
  headline-xl-mobile:
    fontFamily: IBM Plex Sans
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 36px
  headline-lg:
    fontFamily: IBM Plex Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 34px
  headline-sm:
    fontFamily: IBM Plex Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
  quran-display:
    fontFamily: Amiri
    fontSize: 30px
    fontWeight: '400'
    lineHeight: 62px
  quran-display-mobile:
    fontFamily: Amiri
    fontSize: 24px
    fontWeight: '400'
    lineHeight: 52px
  body-lg:
    fontFamily: IBM Plex Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 26px
  body-md:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 22px
  body-secondary-en:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 19px
  label-md:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  label-numeric:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 18px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1.25rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.25rem
---

## Brand & Style

This design system embodies a serene, contemplative, and refined sanctuary for daily spiritual connection. Created for contemporary Muslim practitioners seeking a calm, clutter-free digital companion, the design evokes quiet mindfulness, reverence, and effortless legibility. 

The aesthetic is grounded in **Minimalism fused with Tactile Warmth**:
- Generous breathing room inspired by traditional manuscript margins.
- Rejection of kitsch, cartoonish tropes, or overwhelming gilded ornaments in favor of architectural purity, authentic typography, and fine-line sacred geometric accents.
- Tactile reassurance through precise micro-borders, organic warm surfaces, and delicate gold accents reserved for moments of focus, transition, or spiritual completion (e.g., Ayah end-markers, active prayer indicators).
- RTL-native ergonomics, designed fundamentally from right-to-left with seamless mirrored flows for Latin alphabets.

## Colors

The color architecture is built upon deep botanical emeralds, warm sunlit ivories, and restrained golden hues that ground the eye and soothe cognitive fatigue.

### Light Mode (Default)
- **Primary (`#173C32`)**: Deep Forest Emerald. Anchors headers, primary interactive buttons, and high-emphasis states.
- **Secondary (`#547B68`)**: Muted Sage Green. Used for inactive states, subheadings, supporting badges, and subtle iconography.
- **Tertiary / Accent (`#D6B978`)**: Warm Burnished Gold. Reserved for focal points: current prayer highlights, active counter indicators, Ayah markers, and celebratory completion rings.
- **Canvas / Background (`#F8F6EF`)**: Warm Ivory. Replaces stark optical white with the textured comfort of archival vellum.
- **Surface / Card (`#FFFFFF`)**: Pure White. Provides elevated clarity for interactive modules against the ivory canvas.
- **Text Main (`#252B27`)**: Deep Charcoal Moss. High contrast readability without the harshness of pitch black.
- **Text Secondary (`#777D75`)**: Muted Olive Slate. For metadata, timestamps, translations, and captions.
- **Border / Divider (`#E8E4D8`)**: Subtle Warm Taupe. Delivers whisper-quiet micro-borders without visual fragmentation.

### Dark Mode (Deep Night Slate)
- **Canvas / Background**: `#0E1A16` (Nocturnal Emerald Slate).
- **Surface / Card**: `#162621`.
- **Text Main**: `#E8ECE9`.
- **Text Secondary**: `#98A29A`.
- **Border / Divider**: `#233830`.
- **Primary Action**: `#245447` with `#D6B978` active accents.

## Typography

The typographic hierarchy accommodates a tripartite script role:
1. **Application UI & Flow (Arabic Primary)**: Set in `IBM Plex Sans` (Arabic subset), delivering structural balance, legible diacritics, and exceptional rhythmic spacing across condensed mobile viewports.
2. **Sacred Script (Quran & Hadith)**: Rendered in `Amiri`. Line heights are intentionally expanded (52px to 62px) to accommodate Tashkeel (harakat), Maddah, and Waqf vocalization marks without glyph clipping or vertical crowding.
3. **Secondary Translation & Western Numerals**: Set in `Inter` for clear, non-competing translations, references, timestamps, and international settings.

### Rules of Engagement
- Always pair Quranic passages with at least `1.8x` line-height ratio.
- Keep English translations indented and distinguished using `body-secondary-en` in muted tones (`#777D75`).
- Ensure all directional layouts mirror seamlessly when swapping between RTL Arabic and LTR Latin.

## Layout & Spacing

The layout model is optimized strictly for tactile mobile devices (360px to 430px base viewports), expanding fluidly to small tablets.

### Principles
- **Screen Margins**: Fixed `1.25rem` (20px) horizontal gutter to ensure content remains clear of bezel boundaries and curved glass corners.
- **Component Breathing Room**: Vertical stacks between major feature blocks (e.g., Prayer Tracker to Daily Inspiration) maintain `space-xl` (36px) rhythm, cultivating an unhurried, calm headspace.
- **Vertical Safe Areas**: System status bars receive a baseline `48px` offset; bottom navigation reserves `84px` (including home indicator clear zone).

## Elevation & Depth

To avoid noisy visual competition, this system relies on **layered surfaces and hairline structural borders** rather than deep, murky drop shadows.

- **Level 0 (Canvas)**: Background tint (`#F8F6EF` / `#0E1A16`), receptive and matte.
- **Level 1 (Card & Module)**: Crisp flat fill (`#FFFFFF` / `#162621`) enclosed by a 1px border of `#E8E4D8` (Light) or `#233830` (Dark). No shadow blur.
- **Level 2 (Floating Action / Sticky Controls)**: Audio bar, bottom tab navigation, and modal sheets use ambient elevation:
  - Y: 4px, Blur: 20px, Spread: -2px, Color: `rgba(23, 60, 50, 0.06)`.
- **Level 3 (Focused Spiritual Element)**: Interactive Tasbih button or active Ayah player card features a subtle double rim: 1px internal gold border (`rgba(214, 185, 120, 0.45)`) combined with a soft golden outer bloom: `0 0 16px rgba(214, 185, 120, 0.15)`.

## Shapes

The geometric tone balances soft, organic curves with clean architectural precision:
- **Cards and Containers**: Employs `rounded-lg` (16px) for cards and `rounded-xl` (24px) for prominent hero banners (e.g., Qibla compass, Next Prayer hero card).
- **Interactive Badges & Chips**: Strict full-radius pills (`9999px`) for prayer time indicators, category filters, and audio tags.
- **Tasbih Click Surface**: Perfectly circular (`rounded-full`), generating an organic pebble-like presence under thumb interactions.
- **Subtle Cultural Accentuation**: Framing motifs (such as Ayah number holders) use subtle geometric octagons or 8-point star florets drawn with hairline 1px gold strokes.

## Components

### 1. Native Mobile Bottom Navigation
- **Structure**: 5 items mirrored RTL: 
  - `الرئيسية` (Home) | `القرآن` (Quran) | `المقاطع` (Shorts) | `الأذكار` (Adhkar) | `حسابي` (Profile).
- **Style**: Frosted glass surface (`rgba(255, 255, 255, 0.94)` in Light mode; `rgba(22, 38, 33, 0.94)` in Dark mode) with 1px top border.
- **States**: Inactive icons in `#777D75`; active item highlighted with `#173C32` icon and a 4px warm gold indicator dot underneath.

### 2. Prayer Time Tracker (Horizontal Scroll / Grid)
- **Component**: Compact capsule chips displaying Waqt name, dynamic icon (fajr, dhuhr, asr, maghrib, isha), and numerical time.
- **Current / Next Prayer**: Elevated container dressed in `#173C32` with `#D6B978` text accents and an integrated countdown timer. Upcoming prayers rest in soft `#FFFFFF` with muted taupe borders.

### 3. Ayah Reader Card
- **Structure**:
  - Top meta header: Surah name, Ayah badge, bookmark toggle, and audio play action.
  - Center: Large `Amiri` script rendered in `#252B27`, followed by the decorative golden Ayah separator `۝`.
  - Bottom: Translation in `#777D75` (`body-secondary-en` / Urdu / French), set with comfortable breathing room.
- **Playback Active State**: Background shifts to a delicate warm cream tint (`#F4EFE0`), flanked by a 3px right-hand emerald indicator bar.

### 4. Tasbih (Dhikr) Counter
- **Core Unit**: A central oversized circular tap zone (`180px × 180px`) styled like smooth polished stone.
- **Feedback**: Dynamic ripple effect on touch, subtle haptic vibration, with an outer SVG progress ring filling in `#D6B978` across 33 / 99 count targets.
- **Controls**: Micro-reset and Dhikr cycle picker nestled discreetly beneath the main tap area.

### 5. Buttons & Controls
- **Primary Button**: Solid `#173C32` background, white label, full pill radius, `52px` standard mobile touch height.
- **Secondary Button**: `#FFFFFF` background with 1px `#173C32` border and `#173C32` text.
- **Tertiary / Ghost**: Transparent background with `#547B68` text and minimal padding.

### 6. Floating Audio Player
- Docked directly above the bottom navigation bar.
- Houses reciter avatar/name, current Surah/Ayah progress, playback toggle (`#173C32` circle with gold icon), and mini scrubber bar.