# Design system

## Direction

Clearing desk for Demo Bank audit evidence. Cool limestone workspace, ink-navy navigation, cobalt for the primary action, forest for approved records, and a matched gold for pending review, gaps, and expiry. The desk is used in daylight office light; dark mode remains available for late review.

## Color

Light:

- Ink `oklch(24% 0.028 250)`
- Paper `oklch(96.4% 0.008 230)`
- Surface `oklch(99.2% 0.004 230)`
- Nav `oklch(23% 0.036 250)`
- Action `oklch(46% 0.14 255)`
- Cool `oklch(46% 0.12 230)`
- Ok `oklch(42% 0.11 155)`
- Gold `oklch(50% 0.13 88)`
- Danger `oklch(50% 0.17 25)`

Dark: ink-navy ground, cobalt action, forest approved, gold pending.

Accent is reserved for primary actions, links, and current focus. Approved uses the forest tone. Pending, in-review, gaps, and expiry use gold. Rejected and expired records use danger. Charts follow the same roles: forest for covered and approved, gold for pending and missing, cobalt for activity.

## Type

Public Sans for the English interface. Vazirmatn for Persian. Source Code Pro for counts, dates, and identifiers. Body is 16px. English and فارسی use the same header buttons as Dark mode. Persian sets `dir=rtl`.

## Layout

Ink-navy navigation with line icons, sticky top bar, tables before cards, inspector on the inline-end. The side menu opens and closes with a short slide. Menu items appear only for pages the signed-in user can open. Each page opens with an ink-navy hero that carries the title, scope, and any page action. Controls are 40px with 12px inline padding. Primary buttons are cobalt; secondary buttons use a cobalt wash; approve uses forest; reject uses danger. Forms use a shared field stack. Date filters sit in a bordered filter well and open on today. Changing a date applies the filter; Clear filters restores today and shows the full list. Lists page through the API. Tables use a cobalt-tinted header, alternating row wash, and status chips in forest, gold, or danger. Reports open with the readiness finding, then coverage, review, ledger work, and activity. The assistant is a full-height chat with a question box that holds the field and send action, plus a numbered citation pane.

## Analytics

Live ledger figures only. Dashboard uses grouped bars for coverage, labeled horizontal bars for evidence status, a line with axis labels for activity, and lollipops for finding severity. Reports use the same labeled bars for gaps, evidence, audits, and remediation, plus stacked findings and documents and expiry bars. Gap and expiry marks use gold. No pie, donut, or gauge.

## Motion

Chart bars and columns grow, the activity line draws once, page entry is a short rise, and the side menu slides open and closed. Respect `prefers-reduced-motion`.
