---
name: frontend
description: >-
  How a web front end is designed and built, or an existing project adjusted for one. Use
  whenever a web app's screens are designed, built or changed: a new app, page, layout or
  component, a change to colours, type or spacing, sign-in, roles and who may see or do what
  (owner, contributor, reviewer, guest), row-level security and access checks for any table
  or stored file a screen reads or writes, React hooks and state, and loading data in Next.js
  with Supabase. Also use when asked to design a screen, write a frontend design document,
  or use RGC UI, the internal component library.
---

# Frontend

This is how a web front end is designed and built, and how an existing project is adjusted
for one. It is short on purpose: the components and their look come from RGC UI, the internal
library, so this skill covers what the library cannot decide. It is guidance with reasons.
When the situation calls for something else, do that and say why in one line. Two points are
not open to that: access (point 1) and the design document (point 2) hold every time.

**The owner**, throughout this skill, is the person who actively maintains and works on the
project. They approve a design and hold the `owner` role in the finished app. Written as
`owner`, it is that role, which others may hold too.

## Size the work

| Case | What to do |
| --- | --- |
| A change inside an existing page that adds no page, region, variable or difference between roles | Say in one line what you will change, then build it from library components and tokens. |
| A new page, a new view for a role, or a change to the look | The frontend design document first, approved by the owner. Then build. |
| A new app | The same document, with its access table sent to the owner first, on its own. `tech-stack` picks the stack; `architecture-design` applies when the app adds a deployed part or a data store. |

A screen is looked at on a preview, which shows mock data only. A check that needs real data
is made on a laptop, against a downloaded snapshot in a local stack. What people decide on a
screen, a review verdict for one, is written in production only. A merge authorizes deployment after the applicable PR checks. The deployment record shows when the screen is live. `tech-stack` has the three
environments.

## What matters most

**1. Who may see what is decided before any screen is drawn, and the database enforces it.**
There are four roles with fixed meanings: owner, contributor, reviewer and guest. Access is
set per role, never per person. For each project, a table of areas against roles is agreed
with the owner first, who decides what a contributor, a reviewer and a guest reach.
Each role then gets its own policies on the tables and stored files behind those
areas, and that row-level security is what enforces the table. Server code checks again
before any privileged work. Hiding a control
makes a screen clearer and protects nothing. A person with no role is refused. Every rule has
a test that proves the refusal. See [references/access-and-roles.md](references/access-and-roles.md).

**2. A design document before any implementation.** No screen is built and no look is changed
until a written document names every variable of the look (colours, type, spacing, layout,
all as tokens) and shows the structure of each page as a diagram, and the owner has
approved it.
A large app may keep one file per page. See
[references/frontend-design-doc.md](references/frontend-design-doc.md).

**3. Build from RGC UI, and look it up instead of guessing.** Every screen is made of library
components. No colour, size or spacing is written as a raw value: change a token, not a
component. Before writing a component call, read its record with `scripts/rgc_ui.py`, which
also says when a component is the wrong one. A plain shadcn component is for the extra case
the library cannot cover, and only with the owner's approval. See
[references/rgc-ui.md](references/rgc-ui.md).

**4. Keep things apart.** Most front-end damage comes from two things merged that should have
stayed separate.

- **Who a person is, and what they may do.** Supabase Auth holds the first. Our own tables
  hold the second. Nothing of ours is written into Auth.
- **Server and browser.** Secrets, the service client and every check that grants something
  stay on the server. The browser holds only the publishable key and the person's session.
- **Data and display.** Client components do not query. They call one read hook per model and
  a separate hook for writes, both kept in the database folder.
- **Application state and appearance.** A change of theme or density never resets a filter
  or a form.
- **One role's view and another's.** A page a role must not see is refused on the server, and
  its data is read as the signed-in person, so a mistake on screen cannot leak rows.

**5. State has one home, and data is loaded once.** Filters and selections live in the URL,
rows in the SWR cache, drafts in the component. The server reads the first rows and seeds the
hook. Nothing is copied from a hook into state, and nothing is derived in an effect. See
[references/nextjs.md](references/nextjs.md).

## Where agents go wrong

- **Access as decoration**: a hidden button over an open table, a role read from a stale
  token, a `using (true)` policy "for now", the service client used to get past a refusal.
- **Building before the document**, or building something the document does not show.
- **Hand-written components and raw values** where the library has a component and a token,
  or a shadcn component added without the owner's approval.
- **Showing a reviewer or guest more than the table allows** because it was already on the
  page: run controls, spend, history.
- **Effects that copy and derive state**, and code written for an older Next.js.

## Reference files

Read only what the task needs.

| File | Read it when |
| --- | --- |
| [references/access-and-roles.md](references/access-and-roles.md) | A screen is behind sign-in, people see different things, or the app reads or writes a table. |
| [references/frontend-design-doc.md](references/frontend-design-doc.md) | Any design work, before it reaches code. |
| [references/rgc-ui.md](references/rgc-ui.md) | Building or changing any screen. |
| [references/nextjs.md](references/nextjs.md) | Writing React code: hooks, state, loading and saving data, the session. |

| Ready to copy or run | What it is |
| --- | --- |
| [templates/frontend-design.md](templates/frontend-design.md) | The design document, empty. |
| [templates/access/access_roles.sql](templates/access/access_roles.sql) | The migration for roles and the function policies ask. |
| [templates/access/example_policies.sql](templates/access/example_policies.sql) | Policies for the four roles on three kinds of table and two Storage buckets. |
| [templates/access/test/run.sh](templates/access/test/run.sh) | Proves the two files above on a throwaway Postgres. Most of its checks are refusals. It proves the template, not a project: a project's denial tests run in the pipeline. |
| [scripts/rgc_ui.py](scripts/rgc_ui.py) | Finds a library component and prints its record. |

## Companion skills

- `tech-stack`: the products (Next.js, Supabase, SWR) and the repository layout.
- `architecture-design`: when the work adds a part, a store or a contract.
- `testing-principles`: the stages of the test pipeline, and where the denial tests live and
  run.
- `functional-coding`: how the functions, records and files behind a screen are written.
