# RGC UI, the component library

RGC UI is RGC's own React library: the packages `@rgc-labs/ui` and `@rgc-labs/tokens`. Base UI
gives the behaviour and accessibility, Tailwind 4 the styling, and one layer of tokens every
colour, size and spacing. Screens are built from it. In the project's `rgc-engineering.yaml`
the `ui` answer is `rgc-ui`.

## Look it up. Do not guess

The library is large and it changes. Never write a component call from memory.

```bash
python3 <this skill>/scripts/rgc_ui.py find table sort     # what exists
python3 <this skill>/scripts/rgc_ui.py show data-table     # one full record
python3 <this skill>/scripts/rgc_ui.py tokens              # themes, densities, token names
```

- `show` prints the import line, when to use the component, when not to, the common mistakes,
  its props and an example. Read the "do not use it when" lines: they name the right component.
- The script reads the library's public pages, which describe one release. Compare its
  `version` with the installed one (`pnpm list @rgc-labs/ui`) and follow the installed types
  where they differ.
- Worked compositions are at `https://ui.rgclabs.dev/kitchen-sink.md`, also public. The
  written guides on that site need an RGC ID sign-in: ask the person to open one, or work from
  the public records.
- The library has its own private agent skills (`ui`, `ui-forms`, `ui-theming`,
  `ui-elements`, `ui-replicate`). When the session has them, use them for depth.

## Setting it up in an app

```bash
pnpm add @rgc-labs/ui @rgc-labs/tokens @base-ui/react
```

The packages come from RGC's registry, which needs access a person sets up. An agent never
handles that token.

```css
/* app/globals.css. The theme comes last: it ties with the base, and the later one wins. */
@import "tailwindcss";
@import "@rgc-labs/ui/styles.css";
@import "@rgc-labs/tokens/themes/rgc/theme.css";
```

Mount one `ThemeProvider` at the root, and `prepaintScript` (both from `@rgc-labs/ui/system`)
in `<head>` with the same themes and defaults, so the first frame already has the stored
theme. Run `show theme-provider` for the exact call. A region that needs tighter rows is wrapped in `<Density>`, not in a second
provider.

Each font pairing other than `system` is delivered by the app, with `next/font`. Groups such
as charts, dates and flow need their own peer packages: `show` lists them.

## The rules the props do not show

- **Tokens only.** No colour, radius, spacing or font size is written as a raw value in a
  `className` or a style. Use the token utilities (`bg-surface-1`, `text-fg-muted`,
  `h-control-md`, `rounded-control`). To change how something looks, override the token under
  the project's `[data-theme]` block, as the design document records.
- **Size through the `size` prop**, never a fixed height. A fixed height stops following
  density.
- **Compose with `render`**, not `asChild`: `<Button render={<Link href="/runs" />}>`.
- **Import from the path the record gives.** A similar name in another group or pack is a
  different component.
- **One primary button in a view.** The default variant is the default for a reason.
- **RGC UI first. A plain shadcn component only in an extra case, with the owner's
  approval.** Ask before adding one, and record it in the design document beside the
  components the project makes itself. The two systems name their colours differently
  (`accent` is the brand colour here and a hover background there), so map the shadcn
  component's colours onto the tokens, or the screen looks inconsistent.
- **No hand-written component** while the library has one. When `find` shows nothing that
  fits, build the piece from library parts and tokens, and say in the design document that it
  is the project's own.

## The choices that make a look

A look is one choice on each of six separate settings. The design document records them.

| Setting | Decides | Choices |
| --- | --- | --- |
| Theme | Colour | A named palette. `rgc_ui.py tokens` lists them |
| Mode | Light or dark | `light`, `dark`, `system` |
| Density | Control heights, type sizes, padding, radii | `ultra-compact`, `compact` (the library's default, for dense data screens), `normal`, `large`, `ultra-large` |
| Font pairing | Sans, mono and display faces | A named pairing |
| Style set | Shape, section rhythm, control cut | A named set. `standard` is the default |
| Paint | Finish: glow, glass, grain | A named pack. `none` unless asked for |

Colour and geometry never mix: no theme moves a size and no density moves a colour.

## Type sizes are jobs

| Token | For |
| --- | --- |
| `text-micro` | A unit, a count, a keycap. Never a sentence |
| `text-label` | An uppercase caption: a column head, a group label. Never a sentence |
| `text-ui` | What a person operates: control labels, table cells, navigation, tabs |
| `text-body` | What a person reads: a sentence, a paragraph, a description |
| `text-emphasis` | A subheading, a card title, a figure's value |
| `text-title` | The page heading, once per page |

A sentence set in `micro` or `label` is the most common way a screen built with this library
comes out unreadable.

## Layout and states

- **`AppShell`** frames a workspace: navigation and actions stay put and exactly one area
  scrolls. **`PageShell`** frames a page that scrolls as a whole, such as a report or a
  settings form.
- **Appearance and application state stay apart.** A change of theme or density never resets
  a filter, a selection or a form.
- Every view that shows data has four states, each from the library: loading (a `Skeleton`,
  shown only while there is no data at all), empty (`EmptyState`), failed (`Alert`, saying
  what happened and what to do) and loaded.
- A routine destructive action uses `TwoStepButton`. A rare and costly one uses `AlertDialog`.
- A table that can be wider than its container sits in `TableScrollRegion`, with a caption.
