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

Project: **ChargerGoGo MX** (`esqmnfokitsyjolkzmdi`). Endpoint: `https://esqmnfokitsyjolkzmdi.supabase.co/functions/v1/contact`

1. Apply the migration and deploy the `contact` function with **Verify JWT off** (it's a public form; the function does its own validation, honeypot, and per-IP rate limiting).
2. In **Project Settings → Edge Functions → Secrets**, add:

   | Secret | Value |
   |---|---|
   | `SMTP_USER` | SMTP2GO SMTP username |
   | `SMTP_PASS` | SMTP2GO SMTP password |
   | `SMTP_HOST` | optional, default `mail.smtp2go.com` |
   | `SMTP_PORT` | optional, default `465` (Supabase blocks 25 and 587) |
   | `MAIL_FROM` | optional, default `ChargerGoGo Web <no-reply@chargergogo.com.mx>` (domain must be verified in SMTP2GO) |
   | `MAIL_TO` | optional, default `contacto@chargergogo.com.mx` |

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
