// Edge Function: receives the contacto.chargergogo.com.mx form,
// stores the lead in public.leads and emails a notification via SMTP.
//
// Secrets (set in Supabase → Edge Functions → Secrets):
//   SMTP_HOST   optional, defaults to mail.smtp2go.com (SMTP2GO)
//   SMTP_PORT   optional, defaults to 465 (Supabase blocks outbound 25 and 587)
//   SMTP_USER   SMTP2GO SMTP username
//   SMTP_PASS   SMTP2GO SMTP password
//   MAIL_FROM   e.g. "ChargerGoGo Web <no-reply@chargergogo.com.mx>" (must be allowed by the SMTP account)
//   MAIL_TO     contacto@chargergogo.com.mx (comma-separated for several)
//   TURNSTILE_SECRET (optional) Cloudflare Turnstile secret; when set, a valid captcha token is required
//   ALLOWED_ORIGINS (optional) comma-separated; defaults below
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const DEFAULT_ORIGINS = [
  "https://contacto.chargergogo.com.mx",
  "http://contacto.chargergogo.com.mx", // until GitHub Pages enforces HTTPS (then http redirects)
  "https://chargergogo.com.mx",
  "https://www.chargergogo.com.mx",
];
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? DEFAULT_ORIGINS.join(","))
  .split(",").map((s) => s.trim()).filter(Boolean);

const RATE_LIMIT = 5; // submissions per IP per window
const RATE_WINDOW_MIN = 10;
const MIN_FILL_MS = 2500; // faster than this is almost certainly a bot

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

function cors(origin: string | null): Record<string, string> {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8" },
  });
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyCaptcha(token: string, ip: string): Promise<boolean> {
  const secret = Deno.env.get("TURNSTILE_SECRET");
  if (!secret) return true; // captcha not enabled yet
  if (!token) return false;
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const out = await res.json();
    if (!out.success) console.warn("turnstile rejected", out["error-codes"]);
    return out.success === true;
  } catch (e) {
    console.error("turnstile verify failed", e);
    return false;
  }
}

async function sendEmail(lead: { id: number; name: string; email: string | null; phone: string | null; business: string; created_at: string }) {
  const host = Deno.env.get("SMTP_HOST") || "mail.smtp2go.com";
  const user = Deno.env.get("SMTP_USER");
  const pass = Deno.env.get("SMTP_PASS");
  const to = Deno.env.get("MAIL_TO") || "contacto@chargergogo.com.mx";
  if (!user || !pass) throw new Error("SMTP secrets not configured");
  const port = Number(Deno.env.get("SMTP_PORT") || 465);
  const from = Deno.env.get("MAIL_FROM") || "ChargerGoGo Web <no-reply@chargergogo.com.mx>";

  const transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });

  const when = new Date(lead.created_at).toLocaleString("es-MX", { timeZone: "America/Tijuana" });
  const waDigits = lead.phone?.replace(/\D/g, "") ?? "";
  const wa = waDigits.length === 10 ? `52${waDigits}` : waDigits;

  const text = [
    `Nuevo prospecto #${lead.id} — ${when}`,
    ``,
    `Nombre: ${lead.name}`,
    `Correo: ${lead.email ?? "—"}`,
    `Teléfono: ${lead.phone ?? "—"}`,
    ``,
    `Información del negocio:`,
    lead.business,
  ].join("\n");

  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#5c6b61;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:6px 0">${v}</td></tr>`;

  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#123b2a;max-width:560px">
  <h2 style="margin:0 0 4px">Nuevo prospecto #${lead.id}</h2>
  <p style="margin:0 0 16px;color:#5c6b61">${esc(when)} · contacto.chargergogo.com.mx</p>
  <table style="border-collapse:collapse;font-size:15px">
    ${row("Nombre", esc(lead.name))}
    ${row("Correo", lead.email ? `<a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a>` : "—")}
    ${row("Teléfono", lead.phone ? `<a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a>${wa ? ` · <a href="https://wa.me/${wa}">WhatsApp</a>` : ""}` : "—")}
  </table>
  <h3 style="margin:20px 0 6px;font-size:15px">Información del negocio</h3>
  <div style="white-space:pre-wrap;background:#f7f9f3;border:1px solid #d1ddcf;border-radius:10px;padding:12px;font-size:15px">${esc(lead.business)}</div>
</div>`;

  await transporter.sendMail({
    from,
    to,
    replyTo: lead.email ?? undefined,
    subject: `Nuevo socio potencial: ${lead.name}`,
    text,
    html,
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405, origin);
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: "Origen no permitido" }, 403, origin);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Solicitud inválida" }, 400, origin);
  }

  // Bot checks: honeypot filled or submitted implausibly fast → pretend success, store nothing.
  const elapsed = Number(body.elapsed_ms ?? 0);
  if (str(body.website, 200) || (elapsed > 0 && elapsed < MIN_FILL_MS)) {
    return json({ ok: true }, 200, origin);
  }

  const name = str(body.name, 120);
  const email = str(body.email, 200).toLowerCase() || null;
  const phone = str(body.phone, 40) || null;
  const business = str(body.business, 2000);

  if (name.length < 2) return json({ error: "Escribe tu nombre." }, 422, origin);
  if (!email && !phone) return json({ error: "Comparte al menos un correo o teléfono." }, 422, origin);
  if (email && !EMAIL_RE.test(email)) return json({ error: "Revisa el formato del correo." }, 422, origin);
  if (phone && phone.replace(/\D/g, "").length < 7) return json({ error: "Revisa el número de teléfono." }, 422, origin);
  if (business.length < 5) return json({ error: "Cuéntanos un poco sobre tu negocio." }, 422, origin);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();

  if (!(await verifyCaptcha(str(body.captcha, 4096), ip))) {
    return json({ error: "No pudimos verificar que no eres un robot. Intenta de nuevo." }, 403, origin);
  }

  const ip_hash = ip ? await sha256(`cgg:${ip}`) : null;

  if (ip_hash) {
    const since = new Date(Date.now() - RATE_WINDOW_MIN * 60_000).toISOString();
    const { count } = await supabase
      .from("leads").select("id", { count: "exact", head: true })
      .eq("ip_hash", ip_hash).gte("created_at", since);
    if ((count ?? 0) >= RATE_LIMIT) {
      return json({ error: "Demasiados envíos. Intenta de nuevo en unos minutos." }, 429, origin);
    }
  }

  const { data: lead, error } = await supabase
    .from("leads")
    .insert({ name, email, phone, business, ip_hash, user_agent: str(req.headers.get("user-agent"), 300) || null })
    .select("id, name, email, phone, business, created_at")
    .single();

  if (error || !lead) {
    console.error("insert failed", error);
    return json({ error: "No pudimos guardar tu información. Intenta de nuevo." }, 500, origin);
  }

  // The lead is saved; an email failure must not fail the visitor's submission.
  try {
    await sendEmail(lead);
    await supabase.from("leads").update({ notified: true }).eq("id", lead.id);
  } catch (e) {
    console.error("email failed for lead", lead.id, e);
  }

  return json({ ok: true }, 200, origin);
});
