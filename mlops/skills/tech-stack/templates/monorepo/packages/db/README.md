# packages/db

The Supabase clients, each with a stated identity: browser session, Next.js server session, Node, the service client (secret key, server-only files), and Python in `python/`. Every read and write of a row goes through one of them. No Postgres connection string in application code.
