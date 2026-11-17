# Next.js: hooks, state and data

Written for Next.js 16 and React 19. Training knowledge of Next.js is often a version behind:
in Next 16 `cookies()`, `params` and `searchParams` are awaited, the session file is
`proxy.ts` and not `middleware.ts`, `fetch` is not cached by default, and `revalidateTag`
takes a second argument. Read the installed version's documentation before writing anything
you are not sure of.

## Where each piece of code runs

- **Server Components draw the first paint.** Client Components are the interactive leaves.
  Put `'use client'` as low in the tree as it will go.
- **A page reads its first rows on the server**, as the signed-in person, and hands them to the
  client hook, so the first paint has data in it. A page file is the one place outside the
  database folder that queries.
- **Start independent reads together** with `Promise.all`. A slow read gets its own component
  inside `<Suspense>`. Server Actions run one at a time, so they are never used to read.
- **Anything that needs a secret, or a check the database cannot make, is a Server Action.**
  It treats its input as untrusted and checks the session, the role and the record itself
  ([access-and-roles.md](access-and-roles.md)).
- **Rows filtered by who is asking are never put in a cache shared between requests.**

```tsx
export default async function RunsPage() {
  const supabase = createServerSupabase(await cookies())
  const { data } = await supabase.auth.getClaims()          // verified; never getSession()
  if (!data?.claims) redirect('/sign-in')
  const { data: access } = await supabase.rpc('my_access')  // the role as the tables have it
  if (!access || !['owner', 'contributor'].includes(access.role)) notFound()  // as the access table says
  const { data: runs } = await supabase
    .from('runs').select('id, status, started_at').order('started_at', { ascending: false }).range(0, 49)
  return <RunsTable initialData={runs ?? []} />
}
```

The first four lines belong in one helper that every page behind sign-in calls, wrapped in
React's `cache` so a request asks once.

## Data in the browser

All of it lives in the database folder (`packages/db`, or `lib/db` in a single app).
Components never call `supabase.from()` themselves.

- **One browser client**, reached through `useSupabase()`.
- **One read hook per model**, `use<Model>`, built on SWR with Supabase Cache Helpers. It
  returns `data`, `error`, `isLoading` and `isValidating`, and loads large tables by page or
  by cursor. It takes the server's rows as its own `initialData` option and hands them to SWR
  as `fallbackData`, the name SWR knows. Passed to SWR as `initialData` they are ignored.
- **Writes live in a separate hook, `use<Model>Actions`**, so a component that only writes
  does not load the data. A write the policies allow goes straight from the browser. Anything
  else calls a Server Action and then updates the cache.
- **Live updates are a `live` flag on the hook, off unless the screen needs them.** A
  subscription is filtered on the server, has a unique channel name, and is removed when the
  component goes away.
- **Show rows whenever there is data.** `isLoading` stays true while seeded rows are being
  re-read, so a skeleton shown on `isLoading` hides data that is already there. Show the
  skeleton only when `data` is missing, and at most a small hint on `isValidating`.

```tsx
'use client'
export function RunsTable({ initialData }: { initialData: Run[] }) {
  const { data: runs, error } = useRuns({ initialData })
  if (error) return <Alert tone="danger">Runs could not be loaded. {error.message}</Alert>
  if (!runs) return <Skeleton />
  if (runs.length === 0) return <EmptyState title="No runs yet" />
  return <RunRows runs={runs} />
}
```

Queries:

- Name the columns. Never `select('*')`.
- Every `range` has an `order`, or the pages overlap. `range` counts from zero and includes
  both ends.
- Related rows come in the same select, or from a view or a function made as
  [access-and-roles.md](access-and-roles.md) requires. Never one query per row.
- Index every column a policy filters on.

## State

Each piece of state has one home.

| State | Home |
| --- | --- |
| Filter, sort, page, tab, selected id | The URL (`searchParams`), so a link reopens the same view |
| Rows from the database | The SWR cache, through the model hook |
| Open or closed, a draft being typed | `useState` in the component |
| The Supabase client, the person's claims, the theme | Context, mounted as low as it will go |

- **Never copy rows from a hook into `useState`.** Revalidation, live updates and writes make
  the copy stale. Read from the hook and derive.
- **Keep an id, not the object**: `selectedId`. Keep one status value in place of several
  booleans that can contradict each other.
- **Update without mutating**, and use the updater form (`set(previous => …)`) in anything
  asynchronous.
- **No store library.** SWR is already the shared store for server data.

## Hooks

- **Compute during render. Do not copy into state with an effect.** A value that can be
  worked out from props or state is a `const`.
- **An effect is for syncing with something outside React**: a subscription, a timer, a
  browser API. What a click causes belongs in the click handler. A chain of effects that set
  each other's state is one handler that computes every next value.
- **Reset a subtree with `key={id}`**, not with an effect that clears state.
- **A ref holds what never shows on screen.** It is not read or written during render.
- **A custom hook shares logic, not state.** The `use` prefix is only for functions that call
  hooks.
- **Hooks are called at the top level, every render.** Only `use` may sit in a condition.
- **`useEffectEvent`** reads the latest props inside an effect without subscribing again.
- **Forms**: `<form action={serverAction}>` with `useActionState`. The action returns its
  errors as state (`{ ok, message }`) and does not throw.
- **Optimistic updates**: SWR's `mutate` with `optimisticData`, which rolls back on error, or
  `useOptimistic`, whose setter is called inside a transition or an action.
- The React Compiler is off in the standard setup, so `useMemo` and `useCallback` still
  matter where identity matters: an effect's dependencies, a context value.

## The session

- **`proxy.ts` refreshes the session** on every request: it builds the server client over the
  request's cookies and calls `getClaims()` straight away. It may send a signed-out person to
  the sign-in page. It is not the access check.
- **Every page behind sign-in and every Server Action calls `getClaims()` itself.** It
  verifies the token's signature.
- **`getSession()` is never trusted on the server.** It reads the cookie without verifying it.
- **A new server client per request**, never a global one.
- **The secret key's module starts with `import 'server-only'`.** The key never appears in a
  `NEXT_PUBLIC_` variable.
