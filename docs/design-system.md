# Design system

The product app (`apps/web`) and the shared primitives (`packages/ui`) follow one
system: neutral, dense and typographic for staff work, with colour reserved for
status, progress and the single primary action.

## Principles

1. **Colour means something.** Neutrals carry the layout. Blue marks the primary
   action and the current location. Green, amber, red and cyan are status only.
2. **Borders before shadows.** Surfaces are separated by hairlines. Shadows are
   reserved for things that float: menus, popovers, dialogs, sheets.
3. **Dense where people work, roomy where people read.** Tables and forms stay
   compact on desktop; touch targets grow to 44px on phones.
4. **Semantic tokens only.** No raw palette classes (`bg-blue-500`,
   `text-emerald-600`), hex values or per-component `dark:` colour overrides in
   new code.
5. **CSS-first motion.** Transitions animate colour, opacity and transform only,
   150–300ms, and collapse under `prefers-reduced-motion`.

## Tokens

Defined in `apps/web/src/styles/globals.css` as OKLCH custom properties with a
light (`:root`) and dark (`.dark`) value, and exposed to Tailwind through
`@theme inline`.

| Role | Utility | Use |
| --- | --- | --- |
| Canvas | `bg-background` | Page background, dialogs, sheets |
| Surface | `bg-card` | Cards, panels, table containers |
| Floating | `bg-popover` | Menus, popovers, tooltips |
| Navigation | `bg-sidebar`, `bg-sidebar-accent` | Sidebar and its hover/active rows |
| Subtle fill | `bg-muted`, `bg-secondary` | Table headers, chips, skeletons |
| Hover fill | `bg-accent` | Hover and selected rows |
| Text | `text-foreground`, `text-muted-foreground` | Primary and secondary text |
| Lines | `border-border`, `border-input` | Dividers; form control outlines |
| Primary | `bg-primary`, `text-primary` | Primary action, links, active nav |
| Status | `success`, `warning`, `info`, `destructive` | Text plus a tint, e.g. `bg-success/12 text-success` |
| Focus | `ring-ring` | Focus rings |
| Charts | `chart-1` … `chart-5` | Categorical series, in order |

Every text/background pair above meets WCAG 2 AA (4.5:1) in both themes; white
on `primary` and on `destructive` is at least 4.5:1. In dark mode `text-primary`
and `text-destructive` resolve to lighter values (`--primary-text`,
`--destructive-text`) than the fills, so the same class stays readable as text
and as a button background.

**Radius** `--radius` is 8px: `rounded-md` (6px) for controls, `rounded-lg`
(8px) for inputs in groups and menus, `rounded-xl` (12px) for cards and dialogs.

**Elevation** `shadow-xs` for cards and outline buttons, `shadow-md`/`shadow-lg`
for menus and popovers, `shadow-xl` for dialogs and sheets. Shadow colour comes
from `--shadow-color`, which is stronger in dark mode.

**Type** Geist for UI, Geist Mono (`font-mono`) for code, IDs and scores.

| Style | Classes |
| --- | --- |
| Page title | `text-xl sm:text-2xl font-semibold tracking-tight` |
| Section title | `text-base font-semibold` |
| Body | `text-sm` |
| Secondary | `text-sm text-muted-foreground` |
| Caption, table header | `text-xs`/`text-[13px] font-medium text-muted-foreground` |

12px is the smallest size for anything a user needs to read. Numbers in tables
use tabular figures (applied globally to `td`/`th`).

**Motion** Default transition is 150ms on `--ease-standard`. Overlays use
`tw-animate-css` enter/exit classes at 200–300ms.

## Components

Import from `@tutly/ui/*`. Prefer a variant over a one-off class.

- **Button** `default` (one per view), `outline`, `secondary`, `ghost`,
  `destructive`, `link`; sizes `sm` 32px, `default` 36px, `lg` 40px, `icon`.
  Icon-only buttons need an `aria-label`.
- **Badge** `default`, `secondary`, `outline`, `muted`, and the status variants
  `success`, `warning`, `info`, `danger`.
- **PageHeader** title, optional description, eyebrow and right-aligned actions.
  Every page starts with one; it renders the only `h1`.
- **EmptyState** icon, title, description and one action. Use it (or
  `NoDataFound`) instead of inline "nothing here" text.
- **Card** bordered surface with `shadow-xs`. Do not hand-roll
  `rounded-* border bg-*` boxes.
- **Table** 40px header, 13px muted header text, `px-3 py-2.5` cells. Keep
  sticky headers and columns opaque (`bg-card` or `bg-background`).
- **Dialog / Sheet** dialogs for short forms and confirmations, sheets for
  navigation and long side panels.
- **Skeleton** for content that is loading; spinners only inside buttons.

## Layout and navigation

- Desktop: 240px sidebar (collapsible to icons) and a 56px header with
  breadcrumbs, search (`⌘K`), theme, notifications and the user menu.
- Phone: the header keeps the organisation, notifications and user menu; a
  bottom tab bar shows up to four destinations for the role plus **More**, which
  opens the full navigation.
- Page content uses `p-4` on phones and `p-6` from `sm` up. Stack sections with
  `gap-6`.
- The current location is shown by a tinted row, a primary-coloured icon and a
  2px rail, never by a solid colour fill.

## Accessibility

- Focus is always visible: a 2px `ring` outline on links and buttons, a 3px ring
  on form controls.
- Interactive targets are at least 36px on desktop and 44px on touch layouts.
- Do not rely on colour alone for status; pair it with a label or icon.
- Form controls keep 16px text on phones to avoid zoom on focus.

## Known exceptions

These are intentional and should not be "fixed" to tokens:

- Video player overlays and offline playback surfaces stay black with white
  controls.
- Certificate artwork and email templates use fixed colours because they are
  exported or rendered outside the app.
- Third-party brand marks keep their own colours and a white backing where the
  mark needs it.
- Monaco and Sandpack editor themes are defined as theme objects.
- Chat bubbles use a 16px radius.
- Full-bleed tools (community, evaluation, playground) do not render
  `PageHeader`.
