---
name: Equalify
colors:
  surface: '#f8f9fb'
  surface-dim: '#d8dadc'
  surface-bright: '#f8f9fb'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f4f6'
  surface-container: '#eceef0'
  surface-container-high: '#e6e8ea'
  surface-container-highest: '#e0e3e5'
  on-surface: '#191c1e'
  on-surface-variant: '#44474c'
  inverse-surface: '#2d3133'
  inverse-on-surface: '#eff1f3'
  outline: '#75777d'
  outline-variant: '#c5c6cd'
  surface-tint: '#535f72'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#101c2c'
  on-primary-container: '#798498'
  inverse-primary: '#bbc7dd'
  secondary: '#006b58'
  on-secondary: '#ffffff'
  secondary-container: '#74f9d8'
  on-secondary-container: '#00725e'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#002114'
  on-tertiary-container: '#009768'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d7e3f9'
  primary-fixed-dim: '#bbc7dd'
  on-primary-fixed: '#101c2c'
  on-primary-fixed-variant: '#3c4759'
  secondary-fixed: '#74f9d8'
  secondary-fixed-dim: '#54dcbc'
  on-secondary-fixed: '#002019'
  on-secondary-fixed-variant: '#005142'
  tertiary-fixed: '#6ffbbe'
  tertiary-fixed-dim: '#4edea3'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#f8f9fb'
  on-background: '#191c1e'
  surface-variant: '#e0e3e5'
typography:
  display-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: '800'
    lineHeight: 44px
    letterSpacing: -0.03em
  display-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  title-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 17px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 10px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.04em
  currency-display:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '800'
    lineHeight: 40px
    letterSpacing: -0.03em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

The brand balances precision with human warmth in the peer-to-peer and group financial domain. The design philosophy centers on eliminating friction, social awkwardness, and ambiguity around communal balances through structured clarity, calm authority, and frictionless interactions.

The visual direction follows a **Modern Premium Fintech** aesthetic—drawing cues from leading contemporary neobanks. It prioritizes clarity over visual noise: crisp surface divisions, generous breathing room, intentional typographic hierarchy, and tactile feedback tailored for high-density transactional data on Android viewports. Micro-interactions should feel immediate, tactile, and secure.

## Colors

The palette uses a tailored light mode scheme designed for high financial clarity and immediate legibility under varied ambient lighting conditions.

- **Primary (`#101C2C`)**: Deep midnight navy. Used for core brand touchpoints, primary call-to-action buttons, high-priority numerals, and primary headers.
- **Secondary / Accent (`#20B89A`)**: Vivid teal emerald. Reserved for interactive focus states, primary progress fills, and active toggles.
- **Positive / "You Are Owed" (`#10B981`)**: Mint emerald. Applied exclusively to credit figures, settled balances, and positive directional trends.
- **Alert / "You Owe" (`#E54B4B`)**: Crimson rose / warm coral. Applied to liabilities, debts owed to groups, destructive actions, and validation warnings.
- **Neutral Background (`#F5F7F9`)**: Canvas backdrop ensuring maximum contrast with pure white card surfaces.
- **Surface Elevation (`#FFFFFF`)**: Pure white reserved for modular cards, sheets, and persistent navigation bars.
- **Muted Text / Borders (`#64748B` / `#E2E8F0`)**: Low-contrast structural lines and secondary descriptive metadata.

## Typography

The typographic hierarchy relies on **Plus Jakarta Sans** for expressive, humanistic geometric headlines and fluid numerical rendering, paired with **Inter** for dense transactional labels, tabular summaries, and utility text.

- **Indian Rupee (₹) Symbol Integration**: Ensure tabular lining figures (`font-variant-numeric: tabular-nums`) are enabled for all balance lists and expense feeds to prevent horizontal jitter during updates.
- **Status Contrast**: Currency strings use medium-to-bold weights. Balances owed highlight in `#E54B4B`, balances receivable in `#10B981`, and settled states in `#64748B`.
- **Letter Spacing**: Generous negative letter spacing is applied to large numerical displays for a condensed, executive visual impact; micro-labels use positive tracking for legibility at small scale.

## Layout & Spacing

The layout is built around mobile-first portrait screens with strict Android edge-to-edge support:

- **System Bars**: Top status bar and bottom gesture navigation pill are translucent or surface-matched with non-overlapping inset padding (`WindowInsetsCompat`).
- **Canvas Margins**: Standard horizontal padding is `1rem` (16px) on compact handhelds, expanding to `1.5rem` (24px) on large-screen Android folding devices or mini-tablets.
- **Grid Structure**: Single-column vertical flow with nested split grids (2 or 3 equal-width columns) for dashboard metrics, quick action tiles, and participant chips.
- **Rhythm**: Internal card padding standardizes to `1.25rem` (20px) to balance density with premium breathing space.

## Elevation & Depth

Visual separation utilizes soft ambient light diffusion combined with low-contrast structural boundaries instead of aggressive drop shadows:

- **Base Cards (Resting)**: `#FFFFFF` background elevated with an ambient shadow: `0 4px 20px -2px rgba(16, 28, 44, 0.06)`, framed by a subtle 1px border (`rgba(16, 28, 44, 0.04)`).
- **Floating Modals & Bottom Sheets**: Elevated layered surfaces carry `0 12px 32px -4px rgba(16, 28, 44, 0.12)` alongside an internal top edge highlight line for tactile depth.
- **Active / Pressed Elements**: Buttons and card tiles depress physically through slight downward translation (`scale(0.985)`) and shadow deflation to indicate tactile contact.

## Shapes

The design system incorporates generous rounded contours that feel modern and approachable while preserving architectural structure:

- **Primary Cards & Containers**: Fixed radius between 18px (`1.125rem`) and 24px (`1.5rem`), softening the overall layout.
- **Pills, Badges & Action Buttons**: Fully rounded pill geometry (`9999px`) for chips, status tags, avatars, and floating settlement triggers.
- **Form Controls**: 14px to 16px radius on text inputs and numerical currency fields to align seamlessly with surrounding cards.

## Components

### Buttons
- **Primary Action**: Deep navy (`#101C2C`) fill, pure white text, bold label, 52px height for thumb-reach ergonomics, pill-rounded corners (`9999px`).
- **Secondary / Quick Settle**: Accent green (`#20B89A`) fill with dark slate text, or crisp white surface with 1px border (`#E2E8F0`).
- **Destructive / Delete**: Transparent surface with `#E54B4B` text and matching low-opacity border.

### Currency Input Field
- Oversized centered input (`display-lg` sizing) pre-filled with the `₹` prefix in neutral slate.
- Dynamic color-coding: switches to `#E54B4B` or `#10B981` based on whether the active user is splitting an expense paid by self or another group member.

### Cards & Expense Feed Items
- **Group Metric Card**: 20px internal padding, pure white surface, top summary metric with micro avatar stacks, progress bar showing debt reduction.
- **Transaction Row**: Left-aligned category icon within a circular slate background (`#F1F5F9`), title and timestamp grouped centrally, right-aligned amount in bold tabular digits accompanied by subtitle stating "You paid" or "Lent".

### Chips & Participant Selectors
- Compact horizontal scroll pills with 32px height, 8px padding, dynamic border changing to `#20B89A` with 10% opacity tint when selected.
- Avatars feature rounded-full treatment with 2px borders separating overlapping members.

### Checkboxes & Split Toggles
- Custom circular checkboxes (20px diameter) filling with `#20B89A` and a white check icon when checked.
- Custom segmented control tabs for split types ("Split Equally", "Unequally", "By Shares") using smooth sliding white caps over a `#F1F5F9` tray.