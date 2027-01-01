# Design System: StreamKart D2C Platform

## 1. Visual Theme & Atmosphere
Precision obsidian developer-workbench aesthetic: a quiet, technical, dark-first direct-to-consumer digital commerce experience built on stepped matte charcoal surfaces, crisp 1px hairline dividers, high-legibility warm-white typography, tabular monospaced figures, and a single restrained neon-violet accent reserved for primary actions, active selections, and key conversion states. Zero ambient gradients, zero glassmorphism blobs, zero emoji UI decoration, and zero card clutter.

## 2. Color Palette & Roles
- **Obsidian Shell** (`#0A0A0C`) — Deepest application chrome background used for the admin sidebar, top header chrome, and footer frame.
- **Matte Charcoal Canvas** (`#0F0F12`) — Primary page background canvas across customer storefront and dashboard views.
- **Elevated Graphite Card** (`#16161A`) — Standard surface container for product cards, checkout summary panels, table wrappers, and admin content blocks.
- **Raised Control Surface** (`#1F1F26`) — Interactive surface for form inputs, active sidebar navigation rows, dropdown menus, and hover states.
- **Hairline Divider** (`#FFFFFF14` / `rgba(255, 255, 255, 0.08)`) — Crisp 1px structural borders separating cards, table rows, and panels without drop shadows.
- **Warm Off-White Primary Ink** (`#F4F4F5`) — High-contrast primary headings, product titles, monetary totals, and active label ink.
- **Muted Slate Secondary Ink** (`#A1A1AA`) — Body copy, product descriptions, table sub-rows, and supporting labels.
- **Quiet Metadata Ink** (`#71717A`) — Table headers, timestamps, monospaced order IDs, and inactive navigation icons.
- **Restrained Neon Purple Accent** (`#7C3AED` fill / `#8B5CF6` active highlight / `#6D28D9` hover) — Reserved strictly for primary CTAs, active duration selectors, focused input rings, and active chart series. Contrast-safe crisp white (`#FFFFFF`) text sits on filled accent controls.
- **High-Contrast Inverse Action** (`#F4F4F5` fill with `#0A0A0C` dark ink) — High-clarity primary button option on dark editorial heroes.
- **Semantic Status Colors** — Verified/Active emerald (`#34D399` text on `#10B9811A` tint), Warning/Expired amber (`#FBBF24` text on `#F59E0B1A` tint), Error/Revoked crimson (`#F87171` text on `#EF44441A` tint).

## 3. Typography Rules
- **Display & Headings:** `Plus Jakarta Sans` — Sentence case, weights `500`–`600` (avoiding bloated 800/900 weights), tight tracking (`-0.02em` to `-0.03em`) only on large hero/page titles (`32px`–`56px`).
- **Interface & Body Copy:** `Inter` — Regular (`400`) and Medium (`500`), crisp `14px`–`15px` UI density, `16px` readable descriptions, zero negative tracking on small text.
- **Figures, Prices & Technical Meta:** `JetBrains Mono` — Applied with `tabular-nums` for INR pricing (`₹999`), duration badges, order IDs, license key masks, download counters, and UTC timestamps.

## 4. Component Stylings
- **Buttons:** Subtly rounded (`8px` radius), `36px` height in navigation/toolbars and `44px` in hero/checkout actions. Solid fill without outer glow shadows; subtle top inner highlight (`inset 0 1px 0 rgba(255,255,255,0.12)`) on dark controls.
- **Cards & Tables:** Nested `12px` radius (`rounded-xl`) with `1px` neutral hairline border (`rgba(255,255,255,0.08)`) and surface elevation `#16161A`. Data-heavy admin views prioritize crisp border-divided data tables over stacked cards.
- **Inputs & Selectors:** `#1F1F26` background, `#FFFFFF14` border, `8px` radius, crisp `#8B5CF6` focus outline (`2px`).
- **Duration Option Selectors:** Segmented interactive pills (`1 Week`, `1 Month`, `Lifetime`) displaying backend-configured pricing and delivery type clearly without marketing hype badges.
- **Icons:** Consistent `16px`–`18px` line icons (`stroke-width: 1.5`), monochrome in secondary/muted ink aligned cleanly with text baselines.

## 5. Layout Principles
- **4px Baseline Rhythm:** All padding, gaps, row heights (`36px` nav rows), and section cadence strictly adhere to the 4px grid.
- **Storefront Proportions:** `1280px`–`1440px` max container with balanced horizontal padding (`24px`–`32px`), asymmetric two-column hero with clean product preview focus, and purposeful vertical breathing room (`64px`–`96px` between landing sections).
- **App & Admin Shell:** Fixed `256px` left sidebar on desktop (collapsible drawer on mobile/tablet) paired with a `64px` quiet top utility header and fluid scrollable content workspace.
- **Responsive Breakpoints:** Desktop (`>=1280px`), Laptop (`1024px`), Tablet (`768px`), Mobile (`375px`) with stacked grids, responsive horizontal-scroll or card-fallback data tables, and keyboard-accessible focus navigation (`WCAG 2.2 AA`).
