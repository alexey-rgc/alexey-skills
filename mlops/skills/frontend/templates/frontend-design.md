# Frontend design: <project>

Status: draft, not approved. Written <date>. RGC UI version looked up: <version>.

Decision asked for: <one or two lines: what the owner is approving>.

## 1. Access

Access is set per role, never per person. A cell is `none`, `read`, `write` or
`write, own rows`. An area that is not listed is owner-only. Delete the columns for roles this
project does not use.

| Area | Tables and buckets | owner | contributor | reviewer | guest |
| --- | --- | --- | --- | --- | --- |
| <area> | `<table>`, bucket `<bucket>` | write | none | none | none |

## 2. The look

| Setting | Choice | Why |
| --- | --- | --- |
| Theme | <name> | |
| Mode | <light, dark or system> | |
| Density | <rung> | |
| Font pairing | <name>; the app loads <faces> | |
| Style set | <name> | |
| Paint | none | |

Colour overrides (delete the table when the theme is used as it is):

| Token | Light | Dark | Why |
| --- | --- | --- | --- |
| `--rgc-accent` | <value> | <value> | |

Type, spacing and layout:

| What | Value |
| --- | --- |
| Page heading | `text-title` |
| Section and card titles | `text-emphasis` |
| Sentences and descriptions | `text-body` |
| Labels, cells, navigation | `text-ui` |
| Column heads, group labels | `text-label` |
| Space between regions | `--rgc-space-<n>` |
| Space inside a panel | `--rgc-space-<n>` |
| Regions with their own density | <region: rung, or none> |
| Shell | <AppShell or PageShell> |
| Navigation width | <value> |
| Widest content | <value> |
| When narrow | <what changes> |
| Motion | <none, or what moves and its duration token> |

Components the project makes itself, or takes from shadcn with the owner's approval (delete
when there are none):

| Component | Why the library does not cover it | Built from |
| --- | --- | --- |

## 3. Pages

| Route | Purpose | Roles | Reads | Writes |
| --- | --- | --- | --- | --- |
| `/<route>` | | | | |

How they connect:

```mermaid
flowchart LR
  signin[/sign-in/] --> home[/<route>/]
```

### `/<route>`

```text
/<route>                                               roles: <roles>
┌────────────────────────────────────────────────────────────────────────┐
│ <region>   <component>                                                  │
├──────────────┬─────────────────────────────────────────────────────────┤
│ <region>     │ <region>   <component>                                    │
│ <component>  │                                                           │
└──────────────┴─────────────────────────────────────────────────────────┘
Narrow: <what changes>.
```

| State | What the person sees |
| --- | --- |
| Loading, no data yet | |
| Empty | |
| Failed | |

| Action | Who may use it | Where it runs |
| --- | --- | --- |
| <action> | <roles> | <browser write under a policy, or a Server Action> |

## 4. Decisions for the owner

- <decision>. Recommended: <one option>. If no answer comes: <what happens>.
