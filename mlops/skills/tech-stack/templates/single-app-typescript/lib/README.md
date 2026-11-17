# lib/

Code shared across the app. `lib/db` holds the Supabase clients, each with a stated identity:
browser session, Next.js server session, and the service client (secret key, server-only files).
