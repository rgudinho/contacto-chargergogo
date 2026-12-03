-- Leads captured from contacto.chargergogo.com.mx
create table if not exists public.leads (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 2 and 120),
  email       text check (email is null or char_length(email) <= 200),
  phone       text check (phone is null or char_length(phone) <= 40),
  business    text not null check (char_length(business) between 5 and 2000),
  source      text not null default 'contacto.chargergogo.com.mx',
  status      text not null default 'nuevo' check (status in ('nuevo', 'contactado', 'en_proceso', 'cerrado', 'descartado')),
  notes       text,
  notified    boolean not null default false,
  ip_hash     text,
  user_agent  text,
  constraint leads_has_contact check (email is not null or phone is not null)
);

comment on table public.leads is 'Partner leads from the ChargerGoGo MX contact form. Written only by the "contact" Edge Function (service role).';

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_ip_hash_created_idx on public.leads (ip_hash, created_at desc);

-- RLS on with no policies: anon/authenticated roles can neither read nor write.
-- Only the service role (used by the Edge Function and the dashboard) has access.
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
