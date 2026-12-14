-- E-REKON BMD: Supabase foundation
-- Safe to apply to a NEW Supabase project only. Does not touch the legacy Google Drive data.
-- Application payload remains JSONB initially to preserve the current script.js data contract.

create extension if not exists pgcrypto;

create table if not exists public.erekon_users (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  username text not null unique check (username = lower(btrim(username)) and username ~ '^[a-z0-9._-]{4,40}$'),
  role text not null check (role in ('admin', 'operator')),
  active boolean not null default true,
  password_salt text not null,
  password_hash text not null,
  password_iterations integer not null default 120000 check (password_iterations >= 120000),
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table if not exists public.erekon_sessions (
  token_hash text primary key,
  user_id uuid not null references public.erekon_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now()
);
create index if not exists erekon_sessions_user_id_idx on public.erekon_sessions(user_id);
create index if not exists erekon_sessions_expires_at_idx on public.erekon_sessions(expires_at);

create table if not exists public.erekon_application_state (
  singleton boolean primary key default true check (singleton),
  data jsonb not null,
  revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.erekon_users(id) on delete set null
);

create table if not exists public.erekon_audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  user_id uuid references public.erekon_users(id) on delete set null,
  display_name text not null default 'Tidak dikenal',
  username text,
  action text not null,
  module text not null,
  detail text not null default ''
);
create index if not exists erekon_audit_logs_occurred_at_idx on public.erekon_audit_logs(occurred_at desc);
create index if not exists erekon_audit_logs_user_id_idx on public.erekon_audit_logs(user_id);

-- All application data and account operations are server-mediated through Edge Functions.
-- Never expose the service-role key in browser code. No direct table access is granted.
alter table public.erekon_users enable row level security;
alter table public.erekon_sessions enable row level security;
alter table public.erekon_application_state enable row level security;
alter table public.erekon_audit_logs enable row level security;

revoke all on public.erekon_users from anon, authenticated;
revoke all on public.erekon_sessions from anon, authenticated;
revoke all on public.erekon_application_state from anon, authenticated;
revoke all on public.erekon_audit_logs from anon, authenticated;

-- Private PDF bucket. Upload/download will be mediated by the Edge Function using service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('erekon-pdf', 'erekon-pdf', false, 52428800, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Atomic, revision-checked snapshot save. The Edge Function must authenticate the
-- opaque session token before calling this function with the authenticated user ID.
create or replace function public.erekon_save_application_data(
  p_actor_user_id uuid,
  p_next_data jsonb,
  p_expected_revision bigint
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user public.erekon_users%rowtype;
  v_state public.erekon_application_state%rowtype;
  v_safe jsonb;
  v_skpd jsonb;
  v_key text;
  v_old_value jsonb;
  v_new_value jsonb;
  v_data_skpd jsonb;
  v_old_data_skpd jsonb;
  v_entry record;
begin
  select * into v_user
  from public.erekon_users
  where id = p_actor_user_id and active = true;

  if not found then
    raise exception 'Akun tidak aktif atau tidak ditemukan.';
  end if;
  if v_user.must_change_password then
    raise exception 'Password sementara wajib diganti sebelum menyimpan data.';
  end if;

  if p_next_data is null or jsonb_typeof(p_next_data) is distinct from 'object'
     or jsonb_typeof(p_next_data->'id') is distinct from 'object'
     or jsonb_typeof(p_next_data->'pj') is distinct from 'object'
     or jsonb_typeof(p_next_data->'skpd') is distinct from 'array' then
    raise exception 'Struktur data aplikasi tidak lengkap atau tidak valid.';
  end if;

  if p_next_data ? 'dataSkpd'
     and jsonb_typeof(p_next_data->'dataSkpd') is distinct from 'object' then
    raise exception 'Struktur data per SKPD tidak valid.';
  end if;
  if p_next_data ? 'simda' and (
       jsonb_typeof(p_next_data->'simda') is distinct from 'object'
       or (p_next_data#>'{simda,rows}' is not null
           and jsonb_typeof(p_next_data#>'{simda,rows}') is distinct from 'array')
     ) then
    raise exception 'Struktur Saldo Akhir SIMDA tidak valid.';
  end if;

  for v_skpd in select value from jsonb_array_elements(p_next_data->'skpd')
  loop
    if jsonb_typeof(v_skpd) is distinct from 'object'
       or not coalesce(jsonb_typeof(v_skpd->'id') = any(array['string','number']), false)
       or coalesce(v_skpd->>'id','') = ''
       or jsonb_typeof(v_skpd->'nama') is distinct from 'string' then
      raise exception 'Daftar Master SKPD tidak valid. Data tidak disimpan.';
    end if;
  end loop;

  select * into v_state
  from public.erekon_application_state
  where singleton = true
  for update;

  if not found then
    raise exception 'Data aplikasi belum diinisialisasi oleh administrator.';
  end if;

  if v_state.revision <> p_expected_revision then
    raise exception 'Data aplikasi telah diperbarui pengguna lain. Muat ulang sebelum menyimpan.';
  end if;

  if jsonb_typeof(v_state.data->'skpd') = 'array'
     and jsonb_array_length(v_state.data->'skpd') > 0
     and jsonb_array_length(p_next_data->'skpd') = 0 then
    raise exception 'Penyimpanan ditolak: Master SKPD di server tidak boleh ditimpa daftar kosong.';
  end if;

  if jsonb_typeof(v_state.data#>'{simda,rows}') = 'array'
     and jsonb_array_length(v_state.data#>'{simda,rows}') > 0 then
    if jsonb_typeof(p_next_data#>'{simda,rows}') is distinct from 'array'
       or jsonb_array_length(p_next_data#>'{simda,rows}') = 0 then
      raise exception 'Penyimpanan ditolak: data Saldo Akhir SIMDA tidak boleh ditimpa data kosong.';
    end if;
  end if;

  v_safe := p_next_data;

  if v_user.role <> 'admin' then
    foreach v_key in array array['skpd','pj','simda','awal']
    loop
      v_old_value := v_state.data->v_key;
      if v_old_value is null then
        v_safe := v_safe - v_key;
      else
        v_safe := jsonb_set(v_safe, array[v_key], v_old_value, true);
      end if;
    end loop;

    v_data_skpd := case when jsonb_typeof(v_safe->'dataSkpd') = 'object'
                        then v_safe->'dataSkpd' else '{}'::jsonb end;
    v_old_data_skpd := case when jsonb_typeof(v_state.data->'dataSkpd') = 'object'
                            then v_state.data->'dataSkpd' else '{}'::jsonb end;

    for v_entry in select key, value from jsonb_each(v_data_skpd)
    loop
      v_old_value := v_old_data_skpd->v_entry.key;
      v_new_value := case when jsonb_typeof(v_entry.value) = 'object'
                          then v_entry.value else '{}'::jsonb end;
      if jsonb_typeof(v_old_value) = 'object' and v_old_value ? 'awal' then
        v_new_value := jsonb_set(v_new_value, '{awal}', v_old_value->'awal', true);
      else
        v_new_value := v_new_value - 'awal';
      end if;
      v_data_skpd := jsonb_set(v_data_skpd, array[v_entry.key], v_new_value, true);
    end loop;

    for v_entry in select key, value from jsonb_each(v_old_data_skpd)
    loop
      if not (v_data_skpd ? v_entry.key)
         and jsonb_typeof(v_entry.value) = 'object'
         and v_entry.value ? 'awal' then
        v_data_skpd := jsonb_set(v_data_skpd, array[v_entry.key],
          jsonb_build_object('awal', v_entry.value->'awal'), true);
      end if;
    end loop;

    v_safe := jsonb_set(v_safe, '{dataSkpd}', v_data_skpd, true);
  end if;

  update public.erekon_application_state
  set data = v_safe,
      revision = revision + 1,
      updated_at = now(),
      updated_by = p_actor_user_id
  where singleton = true
  returning * into v_state;

  insert into public.erekon_audit_logs(user_id, display_name, username, action, module, detail)
  values (v_user.id, v_user.display_name, v_user.username,
          'application_save', 'application',
          case when v_user.role = 'admin'
               then 'Administrator menyimpan data aplikasi'
               else 'Operator menyimpan data; data yang dibatasi dipertahankan dari server' end);

  return jsonb_build_object('ok', true, 'revision', v_state.revision, 'savedAt', v_state.updated_at);
end;
$$;

revoke all on function public.erekon_save_application_data(uuid, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.erekon_save_application_data(uuid, jsonb, bigint) to service_role;
