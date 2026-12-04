-- =====================================================================
-- 0004_settings_rpc.sql — pembuatan & aktivasi skema jasa (atomik, khusus Super Admin)
-- (fn_tutup_buku menjadi migration 0005 di Bagian 6)
-- =====================================================================
create or replace function rpc_create_scheme(
  p_nama text, p_mode jasa_mode, p_persen numeric, p_kelipatan numeric,
  p_jasa_kelipatan numeric, p_ranges jsonb, p_activate boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; r jsonb;
begin
  if not is_super_admin() then raise exception 'Hanya Super Admin yang dapat membuat skema jasa'; end if;
  if coalesce(trim(p_nama), '') = '' then raise exception 'Nama skema wajib diisi'; end if;
  if p_mode = 'range' and (p_ranges is null or jsonb_array_length(p_ranges) = 0) then
    raise exception 'Isi minimal satu range nominal';
  end if;

  insert into jasa_schemes (nama, mode, persen_per_bulan, kelipatan_nominal, jasa_per_kelipatan)
  values (trim(p_nama), p_mode,
          case when p_mode = 'persen'    then p_persen end,
          case when p_mode = 'kelipatan' then p_kelipatan end,
          case when p_mode = 'kelipatan' then p_jasa_kelipatan end)
  returning id into v_id;

  if p_mode = 'range' then
    for r in select * from jsonb_array_elements(p_ranges) loop
      insert into jasa_scheme_ranges (scheme_id, min_nominal, max_nominal, jasa_per_bulan)
      values (v_id, (r->>'min')::numeric, nullif(r->>'max', '')::numeric, (r->>'jasa')::numeric);
    end loop;
  end if;
  if p_activate then perform rpc_activate_scheme(v_id); end if;
  return v_id;
end $$;

create or replace function rpc_activate_scheme(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare s jasa_schemes%rowtype;
begin
  if not is_super_admin() then raise exception 'Hanya Super Admin yang dapat mengaktifkan skema jasa'; end if;
  select * into s from jasa_schemes where id = p_id;
  if not found then raise exception 'Skema tidak ditemukan'; end if;
  if s.mode = 'range' and not exists (select 1 from jasa_scheme_ranges where scheme_id = p_id) then
    raise exception 'Skema range belum memiliki rentang nominal';
  end if;
  update jasa_schemes set is_active = false where is_active and id <> p_id;
  update jasa_schemes set is_active = true where id = p_id;
end $$;

revoke execute on function rpc_create_scheme(text, jasa_mode, numeric, numeric, numeric, jsonb, boolean) from public, anon;
revoke execute on function rpc_activate_scheme(bigint) from public, anon;
grant execute on function rpc_create_scheme(text, jasa_mode, numeric, numeric, numeric, jsonb, boolean) to authenticated;
grant execute on function rpc_activate_scheme(bigint) to authenticated;
