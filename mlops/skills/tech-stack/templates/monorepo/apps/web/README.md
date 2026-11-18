# apps/web

The web app: people watch runs, start and stop them, and review results here.

- **Stack**: Next.js (App Router) on Vercel, Tailwind 4, and RGC UI (`@rgc-labs/ui`) for the
  components. A plain shadcn component only in an extra case, with the owner's approval.
- **Entry point**: the Next.js app in this folder. Create it here; lint and format come from the
  root `biome.json`, not ESLint.
- **Data**: rows are read and written through the Supabase clients in `packages/db`, as the
  signed-in user. Anything that needs a secret goes through a Server Action.
