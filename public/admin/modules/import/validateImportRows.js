// [NOTE: FILE] ADMIN | Mesin Validasi Pra-Impor & Deteksi Duplikat Excel/CSV (Siswa, Guru, Petugas)
// [NOTE: CARI] #admin #import #validasi #duplikat #excel #supabase
import { db } from '../../../assets/js/supabaseClient.js';
import { normalizePhoneNumber } from '../../../assets/js/sharedUtils.js';
import { state } from '../core/state.js';

const ROLE_META = {
  siswa: { table: 'data_siswa', pkCol: 'nisn_siswa', label: 'NISN' },
  guru: { table: 'data_guru', pkCol: 'nip_guru', label: 'NIP' },
  petugas: { table: 'data_petugas', pkCol: 'id_petugas', label: 'ID Petugas' }
};

// [NOTE: FUNGSI] fetchExistingImportKeys — Mengambil daftar kunci primer & username terdaftar dari Supabase untuk cek duplikat pra-impor
export async function fetchExistingImportKeys(role) {
  const meta = ROLE_META[role] || ROLE_META.siswa;
  const primaryKeys = new Set();
  const usernames = new Set();

  // Fallback awal dari cache lokal
  (state.cache[role] || []).forEach(item => {
    const pk = String(item?.[meta.pkCol] || '').trim();
    if (pk) primaryKeys.add(role === 'petugas' ? pk.toUpperCase() : pk);
    const uname = String(item?.data_user?.username || '').trim().toLowerCase();
    if (uname) usernames.add(uname);
  });

  try {
    // [NOTE: SUPABASE] TABEL `data_user` & profil — Ambil daftar username & primary key terbaru untuk validasi duplikat
    const [userRes, roleRes] = await Promise.all([
      db.from('data_user').select('username'),
      db.from(meta.table).select(meta.pkCol)
    ]);

    if (!userRes.error && Array.isArray(userRes.data)) {
      userRes.data.forEach(u => {
        const uname = String(u?.username || '').trim().toLowerCase();
        if (uname) usernames.add(uname);
      });
    }

    if (!roleRes.error && Array.isArray(roleRes.data)) {
      roleRes.data.forEach(r => {
        const pk = String(r?.[meta.pkCol] || '').trim();
        if (pk) primaryKeys.add(role === 'petugas' ? pk.toUpperCase() : pk);
      });
    }
  } catch (err) {
    console.warn('[ImportExcel] Gagal memuat kunci terbaru dari Supabase, memakai cache lokal:', err);
  }

  return { primaryKeys, usernames };
}

// [NOTE: FUNGSI] validateImportRows — Memvalidasi seluruh baris Excel & mendeteksi duplikat (database + antarbaris file) sebelum impor
export function validateImportRows(normalizedRows, role, existingKeys) {
  const meta = ROLE_META[role] || ROLE_META.siswa;
  const dbPks = existingKeys?.primaryKeys || new Set();
  const dbUsers = existingKeys?.usernames || new Set();
  const filePks = new Set();
  const fileUsers = new Set();

  return (normalizedRows || []).map((row, idx) => {
    const rowNum = row._rowNum || (idx + 2);
    const errors = [];

    let rawPk = role === 'siswa' ? row.nisn : role === 'guru' ? row.nip : row.id_petugas;
    let primaryKey = rawPk !== undefined && rawPk !== null ? String(rawPk).replace(/\.0$/, '').trim() : '';

    if (!primaryKey) {
      errors.push(`${meta.label} wajib diisi`);
    } else if (role === 'siswa') {
      if (/^\d{8,9}$/.test(primaryKey)) primaryKey = primaryKey.padStart(10, '0');
      if (!/^\d{10}$/.test(primaryKey)) errors.push('NISN wajib tepat 10 digit angka');
    } else if (role === 'guru') {
      if (!/^\d{8,20}$/.test(primaryKey)) errors.push('NIP wajib 8–20 digit angka');
    } else if (role === 'petugas') {
      if (!/^[A-Za-z0-9_-]{3,20}$/.test(primaryKey)) errors.push('ID Petugas wajib 3–20 karakter alfanumerik');
    }

    const nama = String(row.nama || '').trim();
    if (!nama || nama.length < 2) errors.push('Nama lengkap wajib diisi (min. 2 huruf)');
    else if (/^\d+$/.test(nama)) errors.push('Nama tidak boleh hanya angka');

    const kelas = String(row.kelas || '').trim();
    if (role === 'siswa' && !kelas) errors.push('Kelas wajib diisi');

    const mata_pelajaran = String(row.mata_pelajaran || '').trim();
    if (role === 'guru' && !mata_pelajaran) errors.push('Mata pelajaran wajib diisi');

    const email = String(row.email || '').trim();
    if (!email) errors.push('Email wajib diisi');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Format email tidak valid');

    const rawKontak = String(row.kontak || '').trim();
    let kontak = '-';
    if (rawKontak && rawKontak !== '-') {
      const normalized = normalizePhoneNumber(rawKontak);
      if (!normalized) errors.push('Format nomor kontak tidak valid');
      else kontak = normalized;
    }

    const rawPassword = row.password !== undefined && row.password !== null ? String(row.password).trim() : '';
    if (!rawPassword) errors.push('Password wajib diisi');
    else if (rawPassword.length < 6) errors.push(`Password min. 6 karakter (saat ini ${rawPassword.length})`);

    let username = String(row.username || primaryKey || '').trim();
    if (!username && primaryKey) username = `${role}_${primaryKey}`;
    username = username.slice(0, 20);
    if (!username) errors.push('Username wajib diisi');

    // Cek duplikat kunci primer (Database + antarbaris file)
    if (primaryKey) {
      const pkKey = role === 'petugas' ? primaryKey.toUpperCase() : primaryKey;
      if (dbPks.has(pkKey)) errors.push(`${meta.label} sudah terdaftar di database`);
      else if (filePks.has(pkKey)) errors.push(`Duplikat ${meta.label} di file`);
    }

    // Cek duplikat username (Database + antarbaris file)
    if (username) {
      const uKey = username.toLowerCase();
      if (dbUsers.has(uKey)) errors.push(`Username "${username}" sudah terdaftar`);
      else if (fileUsers.has(uKey)) errors.push(`Duplikat username "${username}" di file`);
    }

    const valid = errors.length === 0;
    if (valid) {
      filePks.add(role === 'petugas' ? primaryKey.toUpperCase() : primaryKey);
      fileUsers.add(username.toLowerCase());
    }

    return {
      rowNum,
      valid,
      errors,
      data: {
        primaryKey,
        nama,
        kelas,
        mata_pelajaran,
        email,
        kontak,
        username,
        password: rawPassword
      }
    };
  });
}
