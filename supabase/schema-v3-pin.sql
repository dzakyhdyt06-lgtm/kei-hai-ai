-- KEI HAI AI v3: kunci PIN + sapaan nama.
-- PIN disimpan sebagai hash bcrypt (pgcrypto). Hash tidak pernah keluar dari database:
-- aplikasi hanya memanggil fungsi di bawah ini.
-- Status "sudah buka kunci" dicatat per sesi login (session_id di token), jadi
-- buka kunci di laptop tidak ikut membuka kunci di HP.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.user_pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,
  display_name text,
  failed_attempts int not null default 0,
  locked_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.user_pins add column if not exists locked_at timestamptz;
alter table public.user_pins add column if not exists pin_length int not null default 4;

create table if not exists public.pin_unlocks (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  unlocked_until timestamptz not null
);

alter table public.user_pins enable row level security;
alter table public.pin_unlocks enable row level security;
-- Tanpa policy dan tanpa grant: hanya bisa disentuh lewat fungsi security definer.
revoke all on public.user_pins, public.pin_unlocks from anon, authenticated;

-- Berapa lama aplikasi tetap terbuka tanpa dipakai sebelum minta PIN lagi.
create or replace function public.pin_idle_minutes() returns int
language sql immutable as $$ select 30 $$;

create or replace function public.current_session_id() returns uuid
language sql stable as $$ select nullif(auth.jwt() ->> 'session_id', '')::uuid $$;

-- Sesi "segar" = baru saja login pakai email + password (maks. 10 menit lalu).
create or replace function public.session_is_fresh() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select s.created_at > now() - interval '10 minutes'
                     from auth.sessions s
                    where s.id = public.current_session_id() and s.user_id = auth.uid()), false)
$$;

create or replace function public.session_is_unlocked() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pin_unlocks
                  where session_id = public.current_session_id() and user_id = auth.uid() and unlocked_until > now())
$$;

-- Dipanggil middleware tiap halaman dibuka. Kalau masih terbuka, waktunya diperpanjang.
create or replace function public.pin_status() returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  sid uuid := public.current_session_id();
  p public.user_pins;
  ok boolean := false;
begin
  if uid is null then return json_build_object('has_pin', false, 'unlocked', false, 'display_name', null); end if;
  select * into p from public.user_pins where user_id = uid;
  if not found then return json_build_object('has_pin', false, 'unlocked', true, 'display_name', null); end if;
  if sid is not null then
    update public.pin_unlocks
       set unlocked_until = now() + make_interval(mins => public.pin_idle_minutes())
     where session_id = sid and user_id = uid and unlocked_until > now();
    ok := found;
  end if;
  return json_build_object('has_pin', true, 'unlocked', ok, 'display_name', p.display_name, 'pin_length', p.pin_length);
end $$;

create or replace function public.set_pin(p_pin text, p_name text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); sid uuid := public.current_session_id();
begin
  if uid is null then raise exception 'Belum login'; end if;
  if p_pin !~ '^[0-9]{4,6}$' then raise exception 'PIN harus 4 sampai 6 angka'; end if;
  -- Mengganti PIN yang sudah ada: harus sedang terbuka, atau baru login pakai password.
  if exists (select 1 from public.user_pins where user_id = uid)
     and not (public.session_is_unlocked() or public.session_is_fresh()) then
    raise exception 'Buka kunci dulu dengan PIN, atau login ulang pakai password';
  end if;
  insert into public.user_pins (user_id, pin_hash, pin_length, display_name, failed_attempts, updated_at)
  values (uid, crypt(p_pin, gen_salt('bf', 8)), length(p_pin), nullif(left(trim(coalesce(p_name, '')), 40), ''), 0, now())
  on conflict (user_id) do update
    set pin_hash = excluded.pin_hash, pin_length = excluded.pin_length,
        display_name = coalesce(excluded.display_name, public.user_pins.display_name),
        failed_attempts = 0, locked_at = null, updated_at = now();
  if sid is not null then
    insert into public.pin_unlocks values (sid, uid, now() + make_interval(mins => public.pin_idle_minutes()))
    on conflict (session_id) do update set unlocked_until = excluded.unlocked_until, user_id = excluded.user_id;
  end if;
end $$;

create or replace function public.set_display_name(p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Belum login'; end if;
  update public.user_pins set display_name = nullif(left(trim(coalesce(p_name, '')), 40), ''), updated_at = now()
   where user_id = auth.uid();
end $$;

-- Hasil: 'ok', 'wrong:<sisa percobaan>', 'locked' (5x salah: harus login ulang pakai password), 'nopin'.
-- Setelah terkunci, hanya sesi login BARU (dibuat sesudah terkunci, artinya pakai password)
-- yang bisa memakai PIN lagi; sesi lama tidak bisa terus menebak PIN.
create or replace function public.verify_pin(p_pin text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  sid uuid := public.current_session_id();
  p public.user_pins;
  max_tries constant int := 5;
begin
  if uid is null or sid is null then raise exception 'Belum login'; end if;
  select * into p from public.user_pins where user_id = uid for update;
  if not found then return 'nopin'; end if;
  if p.locked_at is not null and coalesce(
       (select s.created_at from auth.sessions s where s.id = sid), '-infinity'::timestamptz) <= p.locked_at then
    return 'locked';
  end if;
  if coalesce(p_pin, '') ~ '^[0-9]{4,6}$' and p.pin_hash = crypt(p_pin, p.pin_hash) then
    update public.user_pins set failed_attempts = 0, locked_at = null where user_id = uid;
    insert into public.pin_unlocks values (sid, uid, now() + make_interval(mins => public.pin_idle_minutes()))
    on conflict (session_id) do update set unlocked_until = excluded.unlocked_until, user_id = excluded.user_id;
    return 'ok';
  end if;
  if p.failed_attempts + 1 >= max_tries then
    update public.user_pins set failed_attempts = 0, locked_at = now() where user_id = uid;
    delete from public.pin_unlocks where user_id = uid;
    return 'locked';
  end if;
  update public.user_pins set failed_attempts = p.failed_attempts + 1 where user_id = uid;
  return 'wrong:' || (max_tries - p.failed_attempts - 1);
end $$;

-- Kunci lagi sekarang (tombol "Kunci aplikasi").
create or replace function public.lock_session() returns void
language sql security definer set search_path = public as $$
  delete from public.pin_unlocks where session_id = public.current_session_id() and user_id = auth.uid();
$$;

create or replace function public.remove_pin() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.session_is_unlocked() or public.session_is_fresh()) then
    raise exception 'Buka kunci dulu dengan PIN, atau login ulang pakai password';
  end if;
  delete from public.user_pins where user_id = auth.uid();
  delete from public.pin_unlocks where user_id = auth.uid();
end $$;

-- Dipanggil tepat setelah login pakai password: sesi itu langsung terbuka tanpa PIN.
create or replace function public.unlock_fresh_session() returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); sid uuid := public.current_session_id();
begin
  if uid is null or sid is null or not public.session_is_fresh() then return false; end if;
  update public.user_pins set failed_attempts = 0, locked_at = null where user_id = uid;
  insert into public.pin_unlocks values (sid, uid, now() + make_interval(mins => public.pin_idle_minutes()))
  on conflict (session_id) do update set unlocked_until = excluded.unlocked_until, user_id = excluded.user_id;
  return true;
end $$;

revoke all on function public.pin_status(), public.set_pin(text, text), public.set_display_name(text),
  public.verify_pin(text), public.lock_session(), public.remove_pin(), public.unlock_fresh_session(),
  public.session_is_fresh(), public.session_is_unlocked() from public, anon;
grant execute on function public.pin_status(), public.set_pin(text, text), public.set_display_name(text),
  public.verify_pin(text), public.lock_session(), public.remove_pin(), public.unlock_fresh_session(),
  public.session_is_fresh(), public.session_is_unlocked(), public.current_session_id(), public.pin_idle_minutes()
  to authenticated;
