# Interface conventions

Use the [application shell](../apps/web/src/layout/Shell.tsx), [shared UI](../apps/web/src/components/ui.tsx) and [workspace components](../apps/web/src/components/Workspace.tsx) when adding a page. Keep the record, its current state and the next permitted action visible together.

## Layout and interaction

- Use the existing navigation and permission map. Add a route and its permission together. Check direct navigation with a user who lacks the grant.
- Start a workspace with `PageHeader`. Put the main action beside the title. Use `Summary` for concise counts and `RecordTable` for repeatable rows.
- Separate a loading state, a failed request, an empty collection and a filter with no matches. Clearing search should restore page one without another submit. An absent license is a valid empty state.
- Keep the header search shortcut Ctrl+K or Cmd+K. Keep keyboard focus visible, name icon-only actions and support keyboard dismissal of dialogs.
- Check wide tables at narrow widths. At the 960px breakpoint, verify that navigation can open and close and the document stays within the viewport.

## Color and typography

Use the variables in [index.css](../apps/web/src/index.css). The light theme uses the following defaults. Prefer the token in components so the dark theme can override it.

| Purpose | Token | Light theme |
| --- | --- | --- |
| Body text | `--ink` | `#172c2a` |
| Secondary text | `--muted` | `#576966` |
| Workspace and surface | `--paper`, `--surface` | `#f5f7f6`, `#fff` |
| Navigation | `--nav-bg` | `#102f2c` |
| Primary action | `--action` | `#09634f` |
| Success | `--ok` | `#128066` |
| Attention | `--gold` | `#976010` |
| Failure | `--danger` | `#b74439` |

Public Sans is the English body face. Persian uses Vazirmatn. Use the measurement font, Source Code Pro, for compatible numeric labels and identifiers. Pair color with a status label, value or icon. Chart labels should state the measure, units and period. Distinguish zero from missing data.

## English and Persian

Use one language switch showing the destination language. Keep shared labels in [messages](../apps/web/src/i18n/messages.ts). Use logical CSS properties so spacing follows direction. Isolate identifiers, URLs and version strings with `bdi` where mixed text would reorder them. Preserve user-entered names.

Check English Gregorian dates and Persian Jalali dates with Persian digits. Test a long title in both themes, keyboard-only navigation, reduced motion and a mobile viewport. The [workspace tests](../apps/web/e2e/workspace.spec.ts) cover language switching, mobile layout, workflow ordering, license refresh and search reset.
