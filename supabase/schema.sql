-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to re-run: it does not delete your data.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 40),
  sort_order int not null default 0
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  price numeric(12,2) not null check (price >= 0),
  category_id uuid references public.categories(id) on delete set null,
  description text,
  brand text,
  tags text[] not null default '{}',
  url text not null check (url ~* '^https?://'),
  open_new_tab boolean not null default false,
  featured boolean not null default false,
  image_url text not null,
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  site_name text not null default 'ARCHIVE',
  logo_text text not null default 'Archive',
  logo_image_url text,
  background_image_url text default '/background.svg',
  background_color text not null default '#ffffff',
  text_color text not null default '#111111',
  currency text not null default 'USD',
  grid_gap int not null default 28 check (grid_gap between 0 and 80),
  columns int not null default 5 check (columns between 2 and 7),
  announcement text not null default '',
  featured_first boolean not null default true,
  open_new_tab boolean not null default false
);

insert into public.site_settings (id) values (1) on conflict do nothing;

insert into public.categories (name, sort_order)
select v.name, v.ord from (values
  ('TOPS',1),('BOTTOMS',2),('SHOES',3),('ACCESSORIES',4),('TECH',5),('JEWELRY',6)
) as v(name, ord)
where not exists (select 1 from public.categories);

-- Who is an admin? (security definer so policies can read admin_users)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$ begin new.updated_at = now(); return new; end $$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- Row Level Security: everyone reads the shop, only admins write.
alter table public.admin_users   enable row level security;
alter table public.categories    enable row level security;
alter table public.products      enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists "own admin row" on public.admin_users;
create policy "own admin row" on public.admin_users for select using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['categories','products','site_settings'] loop
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select using (true)', t);
    execute format('drop policy if exists "admin write" on public.%I', t);
    execute format('create policy "admin write" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.site_settings to anon, authenticated;
grant insert, update, delete on public.categories, public.products, public.site_settings to authenticated;
grant select on public.admin_users to authenticated;

-- Publish settings, categories and featured products in one transaction.
create or replace function public.save_site(settings jsonb, cats jsonb, featured_ids uuid[])
returns void language plpgsql security invoker set search_path = public as $$
declare c jsonb; i int := 0; keep uuid[];
begin
  if not public.is_admin() then raise exception 'not authorised'; end if;

  update site_settings s set
    (site_name, logo_text, logo_image_url, background_image_url, background_color, text_color,
     currency, grid_gap, columns, announcement, featured_first, open_new_tab) =
    (select r.site_name, r.logo_text, r.logo_image_url, r.background_image_url, r.background_color, r.text_color,
            r.currency, r.grid_gap, r.columns, r.announcement, r.featured_first, r.open_new_tab
       from jsonb_populate_record(s, settings) r)
  where s.id = 1;

  select coalesce(array_agg((x->>'id')::uuid), '{}') into keep from jsonb_array_elements(cats) x;
  delete from categories where not (id = any(keep));
  for c in select * from jsonb_array_elements(cats) loop
    i := i + 1;
    insert into categories (id, name, sort_order) values ((c->>'id')::uuid, c->>'name', i)
    on conflict (id) do update set name = excluded.name, sort_order = excluded.sort_order;
  end loop;

  update products set featured = (id = any(featured_ids))
  where featured is distinct from (id = any(featured_ids));
end $$;

revoke execute on function public.save_site(jsonb, jsonb, uuid[]) from public, anon;
grant execute on function public.save_site(jsonb, jsonb, uuid[]) to authenticated;

-- Image storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-images', 'site-images', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admin reads images" on storage.objects;
create policy "admin reads images" on storage.objects for select to authenticated
  using (bucket_id = 'site-images' and public.is_admin());
drop policy if exists "admin uploads images" on storage.objects;
create policy "admin uploads images" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-images' and public.is_admin());
drop policy if exists "admin updates images" on storage.objects;
create policy "admin updates images" on storage.objects for update to authenticated
  using (bucket_id = 'site-images' and public.is_admin());
drop policy if exists "admin deletes images" on storage.objects;
create policy "admin deletes images" on storage.objects for delete to authenticated
  using (bucket_id = 'site-images' and public.is_admin());

-- Live updates
do $$
declare t text;
begin
  foreach t in array array['products','categories','site_settings'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
