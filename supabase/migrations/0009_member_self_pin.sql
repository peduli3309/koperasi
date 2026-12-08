-- 0009_member_self_pin.sql: Anggota mengganti PIN sendiri secara mandiri di halaman publik /cek-saldo.

create or replace function rpc_ubah_pin_mandiri(p_nip text, p_pin_lama text, p_pin_baru text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  m members%rowtype;
  ph text;
  gagal int;
  nip_c text := left(trim(coalesce(p_nip, '')), 30);
begin
  perform pg_sleep(0.3);

  select count(*) into gagal from public_check_attempts
   where nip = nip_c and not sukses and waktu > now() - interval '15 minutes';
  if gagal >= 5 then
    return jsonb_build_object('ok', false, 'error', 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  end if;

  if coalesce(p_pin_baru, '') !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'PIN baru harus 6 digit angka.');
  end if;

  select * into m from members where nip = nip_c and status = 'aktif';
  if found then
    select pin_hash into ph from member_pins where member_id = m.id;
  end if;

  if not found or ph is null or ph <> crypt(coalesce(p_pin_lama, ''), ph) then
    insert into public_check_attempts (nip, sukses) values (nip_c, false);
    return jsonb_build_object('ok', false, 'error', 'NIP atau PIN lama salah.');
  end if;

  if p_pin_baru = p_pin_lama then
    return jsonb_build_object('ok', false, 'error', 'PIN baru tidak boleh sama dengan PIN lama.');
  end if;

  insert into public_check_attempts (nip, sukses) values (nip_c, true);

  update member_pins
     set pin_hash = crypt(p_pin_baru, gen_salt('bf')),
         updated_at = now()
   where member_id = m.id;

  return jsonb_build_object('ok', true, 'message', 'PIN berhasil diubah. Gunakan PIN baru pada pengecekan saldo berikutnya.');
end $$;

revoke all on function rpc_ubah_pin_mandiri(text, text, text) from public;
grant execute on function rpc_ubah_pin_mandiri(text, text, text) to anon, authenticated;
