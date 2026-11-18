# The frontend design document

## The rule

No screen is built, and no look is changed, before a written design document exists and the
owner has approved it. The document fixes three things in this order: who may see what, every
variable of the look, and the structure of each page. Code then follows the document. A value
or a region that is not in it does not appear in code.

It is needed for a new app, a new page, a new view for a role, and any change to colours,
type, spacing or layout. It is not needed for a change inside an existing page that adds no
page, no region, no variable and no difference between roles: say in one line what you will
change, then build it.

## Where it lives

`docs/design/frontend.md` in the project. The page diagrams may move to one file per page
under `docs/design/pages/` when there are more than about six pages. Start from
[templates/frontend-design.md](../templates/frontend-design.md).

The document stays true. A later change to a variable or to a page's structure changes the
document in the same pull request.

## What it holds

The template has the four sections in order. What matters in each:

1. **Access.** The table of areas against roles from
   [access-and-roles.md](access-and-roles.md), with the tables and Storage buckets behind
   each area. It is agreed first: what each role may see shapes every page.
2. **The look: every variable, by name.** The six library settings
   ([rgc-ui.md](rgc-ui.md)), every colour override with its token, its light and dark value
   and its reason, which type token each kind of text uses, the spacing tokens, the layout
   constants, any motion, and each component the project has to make itself or takes from
   shadcn with the owner's approval. A new colour or
   size is a token in this section, never a value in a component.
3. **The pages.** A list of pages with the roles that reach each, a map of how they connect,
   and one structure diagram per page with its states and its actions.
4. **Decisions for the owner.** One per line, each with a recommendation.

## The diagrams

Draw a page as a box diagram in a fenced text block. It needs no tool, reads in any editor
and shows up in a diff.

- Each box is a region. Its label is the region's name and the component that fills it.
- Mark what only some roles see, in the diagram, with the role in square brackets.
- Draw the desktop width. Say in one line under the diagram what changes when narrow.
- The map of pages is a Mermaid flowchart, or a list when the app has fewer than five pages.

```text
/review/[order]                                        roles: owner, reviewer
┌────────────────────────────────────────────────────────────────────────┐
│ AppShell.Bar   brand · order picker                         user menu   │
├──────────────┬─────────────────────────────────────────────────────────┤
│ Sidebar      │ ScreenHeader   "Review" · order name · progress count     │
│  Queue       ├─────────────────────────────────────────────────────────┤
│  Done        │ Table (TableScrollRegion)   one row per pair to judge     │
│  [owner]     │   product · candidate · score · verdict                   │
│  Runs        │   row action: Verdict (SegmentedControl)  [write: own]    │
│  Spend       ├─────────────────────────────────────────────────────────┤
│              │ StatusBar   saved state                                   │
└──────────────┴─────────────────────────────────────────────────────────┘
Narrow: the sidebar becomes a drawer behind AppShell.NavTrigger.
A reviewer never sees Runs or Spend, in the sidebar or by address.
```

## Limits

- Tables and diagrams, not prose. Sections 1, 2 and 4 together fit on three printed sheets.
- Every component named in it has been looked up with `rgc_ui.py`. No invented names.
- It contains no code.
- It is read by someone who did not write it before it goes to the owner. An agent in
  a fresh context counts.
