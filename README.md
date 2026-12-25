# Khotwa

A personal goal tracker for one person: daily, weekly and monthly goals, a line for every day,
and a month that starts the day the goals are written. In Moroccan Darija.

- Plain HTML, CSS and JavaScript: no build step.
- Accounts and data: Supabase (`js/config.js` holds the project URL and the **publishable** key only).
- Database setup: `supabase/schema.sql`.

## Run locally (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

Then open http://localhost:5173/

## Tests

```powershell
node --test
```

## Deploy

The `Dockerfile` serves the site with nginx (Easypanel or any Docker host).
After the first deploy, set the site address in Supabase (Authentication → URL Configuration)
and allow `https://<address>/auth.html?mode=newpass`, or the forgotten-password link will not work.
