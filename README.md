# Khotwa

A personal goal tracker: set goals, log a step each day, and see if you are on pace.
Arabic, French and English.

- Plain HTML, CSS and JavaScript: no build step.
- Accounts and data: Supabase (`js/config.js` holds the project URL and the **publishable** key only).
- Database setup: `supabase/schema.sql`.

## Run locally (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

Then open http://127.0.0.1:5173/
