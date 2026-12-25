# Interface conventions

Use the [application shell](../apps/web/src/layout/Shell.tsx), [shared UI](../apps/web/src/components/ui.tsx) and [workspace components](../apps/web/src/components/Workspace.tsx) when adding a page. Keep the record, its current state and the next permitted action visible together.

The visual world is financial precision: midnight navy navigation, cool paper, Inter titles, IBM Plex Mono identifiers, financial teal for action, dusty blue for information, amber for attention, and terracotta for missing evidence or risk. Daily event volume uses the shared activity pulse chart on the dashboard, compliance, reports, and administration.

## Layout and interaction

- Use the existing navigation and permission map. Add a route and its permission together. Check direct navigation with a user who lacks the grant.
- Start a workspace with `PageHeader`. Put the main action beside the title. Use `Summary` for concise counts and `RecordTable` for repeatable rows.
- Separate a loading state, a failed request, an empty collection and a filter with no matches. Clearing search should restore page one without another submit. An absent license is a valid empty state.
- Keep the header search shortcut Ctrl+K or Cmd+K. Keep keyboard focus visible, name icon-only actions and support keyboard dismissal of dialogs.
- Check wide tables at narrow widths. At the 960px breakpoint, verify that navigation can open and close and the document stays within the viewport.
- Prefer a split workspace, register strip, or table over a grid of identical cards. Use elevation only for overlays such as dialogs, notices and the mobile drawer.
- Dashboard figures come from `/compliance/dashboard`, `/controls`, `/audits`, `/audit-requests`, and `/notifications`. Coverage remains covered controls divided by applicable controls and is not a certification claim.

## Color and typography

Use the variables in [index.css](../apps/web/src/index.css) and the financial layer in [theme.css](../apps/web/src/theme.css). Prefer the token in components so the dark theme can override it.

| Purpose | Token | Light theme |
| --- | --- | --- |
| Body text | `--ink` | `#20313a` |
| Secondary text | `--muted` | `#5f6d75` |
| Workspace | `--paper` | `#f5f6f4` |
| Working surface | `--surface` | `#f0f3f1` |
| Raised surface | `--elevated` | `#ffffff` |
| Navigation | `--nav-bg` | `#172b3a` |
| Primary action | `--action` | `#2d6d69` |
| Information | `--cool` | `#4f6d84` |
| Supporting indigo | `--info` | `#5d648c` |
| Success | `--ok` | `#2d6d69` |
| Attention | `--gold` | `#8a6a2e` |
| Failure | `--danger` | `#9a5b4c` |

Dark theme surfaces step from `#0b0f14` charcoal paper through `#171e27` working surfaces to `#1e2732` raised fields. Body text is `#f3f6f8` and secondary text is `#a8b4be`. Action teal is `#4eb3aa`.

Inter is the English interface face. Persian uses Vazirmatn for body text, headings, dates, and numbers. Use IBM Plex Mono for Latin identifiers such as control codes and checksums. Pair color with a status label, value or icon. Chart labels should state the measure, units and period. Distinguish zero from missing data. Persian pages keep extra padding on navigation, tables, fields, and chips so Vazirmatn stays readable.

Status chips use a compact rectangle, a text label and a semantic fill. Draft and archived records use the indigo muted treatment.

The activity pulse chart plots audit-log events by day as an area and a trend line. Select a day to read its count. Keep the time axis chronological in both languages. Quiet days stay on the baseline so a spike remains readable.

## English and Persian

Use one language switch showing the destination language. Keep shared labels in [messages](../apps/web/src/i18n/messages.ts). Persian labels should read as native product language, including navigation, empty states, and form hints. Use logical CSS properties so spacing follows direction. Isolate identifiers, URLs and version strings with `bdi` where mixed text would reorder them. Preserve user-entered names.

Date fields show a real locale date. Empty optional filters show today’s date as the placeholder. English uses a Gregorian calendar. Persian uses a Jalali calendar with Persian digits. Counts, scores, versions, and chart ticks also use Persian digits. Submitted values stay Gregorian ISO dates.

Check English Gregorian dates and Persian Jalali dates with Persian digits. Test a long title in both themes, keyboard-only navigation, reduced motion and a mobile viewport. The [workspace tests](../apps/web/e2e/workspace.spec.ts) cover language switching, mobile layout, workflow ordering, license refresh and search reset.
