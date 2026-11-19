# Sign-in, roles and access

## The four roles

Their meaning is the same in every project. A project uses only the ones it needs.

| Role | Who | May | May not |
| --- | --- | --- | --- |
| `owner` | The owner, and anyone they name | Everything: every screen and action, starting any task, granting roles | Nothing is closed |
| `contributor` | A person who works on the project | The areas this project opens to contributors, which can be a few or all | Anything the project has not opened to the role |
| `reviewer` | A person doing manual review, in projects that have it | Read and write the review tables. Read what the project chooses to show them | Start or stop anything. See runs, run history, spend or settings |
| `guest` | A person who only looks | Read the parts the project opens to guests | Write anything at all |

- Access is set per role, never per person. Everyone who holds a role gets exactly what that
  role gets in this project. What a contributor, a reviewer and a guest reach differs from
  project to project and is written once, in the access table below.
- There are two tiers. The `owner` role, and the project's own programs with the secret key,
  have the same access everywhere. Every other role gets only what its policies allow.
- An outside system that needs access signs in like a person and holds one of the roles, so
  the same policies cover it. It gets no key of its own, and never the secret key.
- A guest is a signed-in, invited person with the `guest` role, the lowest level of access.
  Someone who is not signed in sees the sign-in page and nothing else.
- A signed-in person with no role is refused, with a message telling them to ask the owner.
  Never fall back to the lowest role: a forgotten grant must show as a refusal, not as access.
- People are invited. Public sign-up and anonymous sign-in are turned off in Supabase Auth,
  in `config.toml` and on every hosted project. Every signed-in person becomes the database
  role `authenticated`, so with sign-up open a stranger gets everything granted to that role
  without a role check.
- Each environment has its own database, so its own people and roles. The access migration,
  the policies and the two Auth settings are the same in all three. Preview's databases, one
  per pull request, hold only invented people, one per role, from the seed. Real people are
  invited to staging and to production separately.

## The access table comes before the screens

For each project, write one table of areas against roles and get the owner's approval
before any layout is drawn. Each row names the tables and the Storage buckets behind the area.
A cell is `none`, `read`, `write` or `write, own rows`. What a contributor, a reviewer and a
guest reach are the owner's decisions, never an agent's. An area missing from the
table is owner-only.

| Area | Tables and buckets | owner | contributor | reviewer | guest |
| --- | --- | --- | --- | --- | --- |
| Runs: start | `runs` | write | none | none | none |
| Runs: progress, history | `runs`, bucket `run-logs` | read | read | none | none |
| Spend | `spend` | read | none | none | none |
| Review verdicts | `qa_reviews` | write | none | write, own rows | none |
| Results | `results`, bucket `result-files` | read | read | read | read |
| People and roles | the `access` schema | write | none | none | none |

The table is section 1 of the frontend design document
([frontend-design-doc.md](frontend-design-doc.md)). For a new app, send it to the
owner on its own first, because every page depends on it. Each row becomes policies, one per
table or bucket and operation, and denial tests.

## Three places check access. Only one decides

1. **The database decides.** Row-level security is on for every table, with one policy per
   operation that names the roles. Files in Storage are closed the same way, by policies on
   `storage.objects`. Everything else is there for the person's convenience.
2. **Server code checks again before privileged work.** Every Server Action and Route Handler
   checks, inside itself and every time: the session (`getClaims()`), the role as the tables
   have it now (`rpc('my_access')`), and the caller's right to this one record. Only then may
   it use the service client. Anyone who can send the same request reaches the action, so a
   check in `proxy.ts` or a hidden button does not stand in for it. It returns only what the
   screen shows: its return value is sent to the browser.
3. **The screen hides what a person cannot use.** That keeps the screen clear. It protects
   nothing: a hidden button over an open table is an open table.

A page a role must not see is refused on the server before anything is sent: the page asks
`my_access()` and answers "not found" for the wrong role. Its data is read as the signed-in
person, under row-level security, so a mistake on screen cannot leak rows. The service client
is never used to read what a page shows a person.

## How it is built on Supabase

Supabase Auth says who a person is. Our own tables say what they may do. The two stay apart.

- **Nothing of ours is written into Auth.** No SQL writes to the `auth` schema. No role or
  permission goes in `app_metadata` or `user_metadata`. We read the caller with `auth.uid()`
  and point at `auth.users (id)` with a foreign key. Auth then stays exactly as Supabase ships
  it, and the roles travel with our data.
- **The migration** is [templates/access/access_roles.sql](../templates/access/access_roles.sql).
  Copy it as it is. It creates an `access` schema, which the Data API does not expose, with
  the roles and one role per person.
- **Policies ask one function**, `access.my_role()`. It reads the table, so a change of role
  holds from the next statement. A policy names every role it lets through, `owner` included:
  `(select access.my_role()) in ('owner', 'contributor')`.
- **Every table follows the four steps** in
  [example_policies.sql](../templates/access/example_policies.sql): revoke, enable row-level
  security, grant only the operations needed, one policy per operation. The secret key skips
  policies but still needs a grant for each table server code writes.
- **A row a person writes carries their user id**, checked against `auth.uid()` in the policy.
  The id is the record of who did it. A display name can be changed by its owner and proves
  nothing.
- **The token carries a copy of the role**, the claim `user_role`, added by a hook. It can be
  one token lifetime old. Use it only to choose which navigation and controls to show. Any
  refusal, and anything that reads or changes data, asks the tables.
- **The app reaches the access tables through three functions only.** `my_access()` gives
  the caller's own role. `list_people()` gives an owner everyone's. `set_user_role` changes
  one, and only the secret key may call it: the people screen calls a Server Action that
  first checks the caller is an owner. The first owner is granted once, by hand. The last
  owner cannot be removed.
- **The service client** is built with `createClient` and the secret key, in a server-only
  file kept out of the browser by an import check. Built over a person's cookies it would run
  as that person. It bypasses every policy, so it is never the fix for a refused read.

Session handling in Next.js (`proxy.ts`, `getClaims()`) is in [nextjs.md](nextjs.md).

## Ways around a table's policies

Each of these reaches rows without passing the table's policies. Close each one when adding it.

- **A view** reads as its owner. Create every view `with (security_invoker = true)`. A
  materialized view has no row-level security at all: grant it to nobody.
- **A function** can be run by everyone the moment it is created. Revoke it from `public`
  and `anon`, grant it to the role that needs it, and check the caller's role inside it.
- **A Storage bucket** is private, with one policy per bucket and operation on
  `storage.objects` that names the roles. A public bucket ignores access entirely. A signed
  URL gives the file to anyone who holds the link until it expires: create one only after
  the role check, with a short life.
- **Live updates.** Adding a table to the `supabase_realtime` publication exposes its changes
  to subscribers: inserts and updates follow the policies, delete events do not. A broadcast
  channel is private, with its own policies, which are read once per connection.
- **The browser's cache** keeps the previous person's rows. Clear the SWR cache at sign-out.

## Tests that prove denial

A rule that is not tested is a hope. For every role, tests show what it cannot do, table by
table and action by action: a reviewer reads no runs, a guest writes nothing, nobody grants
themselves a role, a token claiming a role it was never given gets nothing.

A project's denial tests are deployment tests, as the `testing-principles` skill lays them
out. They live in `tests/deployment/`, run on every pull request, and run in the pipeline
only, against the pull request's own hosted test database, built from its migrations. A pass
against a local database does not count. The seed gives the test environment one invented
person per role, and one with no role. Each test signs in as the person who must be refused,
tries the read or the write and expects nothing back, then shows that a person who is allowed
still can. A Server Action's test calls it signed in as each role that must be refused and
expects the refusal. A new table, policy or action is not finished until its denial test
exists and fails when the rule is loosened.

[templates/access/test/](../templates/access/test/) proves the template itself. It is not a
project's test. `run.sh` applies the migration and the example policies to a throwaway
Postgres and runs `checks.sql` in a few seconds, under both sets of Supabase defaults. Run it
after changing either template file. Read `checks.sql` for the refusals worth covering. Its
last checks are an inventory (every table has row-level security on, and `anon` holds no
right anywhere), which a project repeats against its own tables.

A fifth role is never added, and nobody gets an access of their own. A need that fits none of
the four roles is a decision for the owner.
