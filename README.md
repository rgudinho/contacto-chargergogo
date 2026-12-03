# contacto.chargergogo.com.mx — formulario de socios

Replaces the Google Form embedded at the bottom of https://chargergogo.com.mx/.

```
Visitor ──▶ contacto.chargergogo.com.mx (GitHub Pages, docs/index.html)
              │  POST JSON
              ▼
        Supabase Edge Function "contact"  ──▶ table public.leads
              │
              └── SMTP (port 465) ──▶ contacto@chargergogo.com.mx
```

| Path | What |
|---|---|
| `docs/index.html` | The form page (Spanish, self-contained, no build step) |
| `docs/CNAME` | Custom domain for GitHub Pages |
| `supabase/migrations/…_leads.sql` | `leads` table, RLS on, no public access |
| `supabase/functions/contact/index.ts` | Validates, rate-limits, stores, emails |

## 1. Supabase

1. Apply the migration and deploy the `contact` function with **Verify JWT off** (it's a public form; the function does its own validation, honeypot, and per-IP rate limiting).
2. In **Project Settings → Edge Functions → Secrets**, add:

   | Secret | Example |
   |---|---|
   | `SMTP_HOST` | `mail.privateemail.com` (Namecheap) / `smtp.gmail.com` |
   | `SMTP_PORT` | `465` — Supabase blocks 25 and 587 |
   | `SMTP_USER` | the SMTP login |
   | `SMTP_PASS` | password / Gmail app password |
   | `MAIL_FROM` | `ChargerGoGo Web <no-reply@chargergogo.com.mx>` (must be a sender your SMTP account may use) |
   | `MAIL_TO` | `contacto@chargergogo.com.mx` |

3. Put the function URL (`https://<project-ref>.supabase.co/functions/v1/contact`) in `ENDPOINT` in `docs/index.html`.

If email ever fails, the lead is still saved with `notified = false`.

## 2. GitHub Pages

Repo → Settings → Pages → *Deploy from a branch* → `main` / `/docs`. Custom domain `contacto.chargergogo.com.mx`, then tick **Enforce HTTPS** once the certificate is issued.

## 3. DNS (Namecheap → Domain List → chargergogo.com.mx → Advanced DNS)

| Type | Host | Value |
|---|---|---|
| CNAME | `contacto` | `<github-username>.github.io.` |

Nothing else changes — the main site and the email forwarding stay as they are.

## 4. Swap the embed in Figma Sites

Select the embed at the bottom of the page and replace the Google Forms URL with:

```
https://contacto.chargergogo.com.mx/
```

Republish. ~620 px tall is enough on desktop; the page has a transparent background so it sits on the lime section as a white card.

## Viewing leads

Supabase dashboard → Table Editor → `leads`. Use the `status` column (`nuevo`, `contactado`, `en_proceso`, `cerrado`, `descartado`) and `notes` to track follow-up; export to CSV from the same screen.
