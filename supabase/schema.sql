-- Margilon 6-maktab (V.K. Rentgen) — Supabase PostgreSQL & Storage Schema
-- Ushbu skriptni Supabase Dashboard -> SQL Editor da to'liq nusxalab ishga tushiring (Run).

-- 1. Saytning asosiy markaziy holati (matnlar, yangiliklar, o'qituvchilar, galereya, sozlamalar)
create table if not exists public.site_state (
  id text primary key,
  version integer not null default 2,
  updated_at bigint not null default 0,
  data jsonb not null default '{}'::jsonb,
  updated_iso timestamptz not null default now()
);

-- 2. Sayt tashriflari statistikasi (alohida jadval — tashriflar asosiy kontentni ustidan yozib yubormasligi uchun)
create table if not exists public.site_analytics (
  id text primary key,
  data jsonb not null default '{"daily":{},"monthly":{},"yearly":{},"sections":{"daily":{},"monthly":{},"yearly":{}}}'::jsonb,
  updated_iso timestamptz not null default now()
);

insert into public.site_analytics (id)
values ('main')
on conflict (id) do nothing;

-- 3. Statistikani atomik ravishda oshirish funksiyasi (bir vaqtning o'zida ko'p tashriflarda ham hisob yo'qolmaydi)
create or replace function public.increment_site_analytics(
  p_day text,
  p_month text,
  p_year text,
  p_section text default 'home',
  p_is_new_visit boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_data jsonb;
  v_daily jsonb;
  v_monthly jsonb;
  v_yearly jsonb;
  v_sections jsonb;
  v_sec_daily jsonb;
  v_sec_monthly jsonb;
  v_sec_yearly jsonb;
  v_day_sec jsonb;
  v_month_sec jsonb;
  v_year_sec jsonb;
  v_sec text := coalesce(nullif(trim(p_section), ''), 'home');
begin
  insert into public.site_analytics (id)
  values ('main')
  on conflict (id) do nothing;

  select data into v_data
  from public.site_analytics
  where id = 'main'
  for update;

  v_data := coalesce(v_data, '{}'::jsonb);
  v_daily := coalesce(v_data->'daily', '{}'::jsonb);
  v_monthly := coalesce(v_data->'monthly', '{}'::jsonb);
  v_yearly := coalesce(v_data->'yearly', '{}'::jsonb);
  v_sections := coalesce(v_data->'sections', '{}'::jsonb);
  v_sec_daily := coalesce(v_sections->'daily', '{}'::jsonb);
  v_sec_monthly := coalesce(v_sections->'monthly', '{}'::jsonb);
  v_sec_yearly := coalesce(v_sections->'yearly', '{}'::jsonb);

  if p_is_new_visit then
    v_daily := jsonb_set(v_daily, array[p_day], to_jsonb(coalesce((v_daily->>p_day)::bigint, 0) + 1), true);
    v_monthly := jsonb_set(v_monthly, array[p_month], to_jsonb(coalesce((v_monthly->>p_month)::bigint, 0) + 1), true);
    v_yearly := jsonb_set(v_yearly, array[p_year], to_jsonb(coalesce((v_yearly->>p_year)::bigint, 0) + 1), true);
  end if;

  v_day_sec := coalesce(v_sec_daily->p_day, '{}'::jsonb);
  v_day_sec := jsonb_set(v_day_sec, array[v_sec], to_jsonb(coalesce((v_day_sec->>v_sec)::bigint, 0) + 1), true);
  v_sec_daily := jsonb_set(v_sec_daily, array[p_day], v_day_sec, true);

  v_month_sec := coalesce(v_sec_monthly->p_month, '{}'::jsonb);
  v_month_sec := jsonb_set(v_month_sec, array[v_sec], to_jsonb(coalesce((v_month_sec->>v_sec)::bigint, 0) + 1), true);
  v_sec_monthly := jsonb_set(v_sec_monthly, array[p_month], v_month_sec, true);

  v_year_sec := coalesce(v_sec_yearly->p_year, '{}'::jsonb);
  v_year_sec := jsonb_set(v_year_sec, array[v_sec], to_jsonb(coalesce((v_year_sec->>v_sec)::bigint, 0) + 1), true);
  v_sec_yearly := jsonb_set(v_sec_yearly, array[p_year], v_year_sec, true);

  v_data := jsonb_build_object(
    'daily', v_daily,
    'monthly', v_monthly,
    'yearly', v_yearly,
    'sections', jsonb_build_object(
      'daily', v_sec_daily,
      'monthly', v_sec_monthly,
      'yearly', v_sec_yearly
    )
  );

  update public.site_analytics
  set data = v_data,
      updated_iso = now()
  where id = 'main';

  return v_data;
end;
$$;

-- 4. Row Level Security (RLS) sozlamalari
-- O'qish barcha qurilmalar (shu jumladan Incognito) uchun ochiq.
-- Yozish/o'zgartirish esa faqat backend (SUPABASE_SERVICE_ROLE_KEY) orqali amalga oshiriladi.
alter table public.site_state enable row level security;
alter table public.site_analytics enable row level security;

drop policy if exists "Public read site_state" on public.site_state;
create policy "Public read site_state"
  on public.site_state
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read site_analytics" on public.site_analytics;
create policy "Public read site_analytics"
  on public.site_analytics
  for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated, service_role;
grant select on public.site_state to anon, authenticated;
grant select on public.site_analytics to anon, authenticated;
grant all on public.site_state to service_role;
grant all on public.site_analytics to service_role;
grant execute on function public.increment_site_analytics(text, text, text, text, boolean) to anon, authenticated, service_role;

-- 5. Media fayllar (rasmlar va videolar) uchun Supabase Storage bucket yaratish
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'school-media',
  'school-media',
  true,
  52428800,
  array[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/svg+xml',
    'video/mp4',
    'video/quicktime',
    'video/webm'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read school-media" on storage.objects;
create policy "Public read school-media"
  on storage.objects
  for select
  to public
  using (bucket_id = 'school-media');

-- PostgREST schema keshini yangilash
notify pgrst, 'reload schema';
