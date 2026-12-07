// [NOTE: FILE] ADMIN | Pengambilan Data Master dari Supabase (Siswa, Guru, Petugas, Akun User) & Generator ID
// [NOTE: CARI] #admin #core #supabase #data #fetch #id-user
/**
 * CAKRAWALA Digital Library - Data Synchronization Admin Module
 * File: public/admin/modules/core/data.js
 */

import { db } from '../../../assets/js/supabaseClient.js';
import { state, DOM } from './state.js';
import { renderTable, renderTableError, updateBadge } from './table.js';
import { loadKpiStats } from '../0-overview/kpiMetrics.js';

export { loadKpiStats };

// [NOTE: FUNGSI] generateUserId — Generate ID User unik yang muat dalam VARCHAR(10)
/**
 * Generate ID User unik yang muat dalam VARCHAR(10)
 */
export function generateUserId() {
  const timestampStr = Date.now().toString(36).toUpperCase();
  const randomHex = Math.random().toString(36).substring(2, 5).toUpperCase();
  return ('U' + timestampStr + randomHex).slice(0, 10);
}

// [NOTE: FUNGSI] enrichWithUserData — Helper untuk memastikan relasi data_user terhubung dengan aman
/**
 * Helper untuk memastikan relasi data_user terhubung dengan aman
 */
export async function enrichWithUserData(rows, fkColumn = 'id_user') {
  if (!rows || rows.length === 0) return rows;

  const needsFallback = rows.some(r => r[fkColumn] && (!r.data_user || typeof r.data_user !== 'object'));
  if (!needsFallback) return rows;

  try {
    const userIds = rows.map(r => r[fkColumn]).filter(Boolean);
    if (userIds.length === 0) return rows;

    // [NOTE: SUPABASE] TABEL `data_user` — Baca data dari tabel 'data_user'
    const { data: users, error } = await db
      .from('data_user')
      .select('id_user, username, role')
      .in('id_user', userIds);

    if (!error && users) {
      const userMap = {};
      users.forEach(u => { userMap[u.id_user] = u; });

      rows.forEach(r => {
        if (!r.data_user && r[fkColumn] && userMap[r[fkColumn]]) {
          r.data_user = userMap[r[fkColumn]];
        }
      });
    }
  } catch (err) {
    console.warn('Fallback user data query error:', err);
  }

  return rows;
}

// [NOTE: FUNGSI] fetchSiswa — Mengambil data siswa dari Supabase
/**
 * Mengambil data siswa dari Supabase
 */
export async function fetchSiswa() {
  // [NOTE: SUPABASE] TABEL `data_siswa` — Baca data dari tabel 'data_siswa'
  const { data, error } = await db
    .from('data_siswa')
    .select('nisn_siswa, nama_siswa, kelas, email_siswa, kontak_siswa, foto_profil, id_user, data_user(id_user, username, role)')
    .order('nama_siswa', { ascending: true });

  if (error) throw error;
  return await enrichWithUserData(data, 'id_user');
}

// [NOTE: FUNGSI] fetchGuru — Mengambil data guru dari Supabase
/**
 * Mengambil data guru dari Supabase
 */
export async function fetchGuru() {
  // [NOTE: SUPABASE] TABEL `data_guru` — Baca data dari tabel 'data_guru'
  const { data, error } = await db
    .from('data_guru')
    .select('nip_guru, nama_guru, mata_pelajaran, email_guru, kontak_guru, foto_profil, id_user, data_user(id_user, username, role)')
    .order('nama_guru', { ascending: true });

  if (error) throw error;
  return await enrichWithUserData(data, 'id_user');
}

// [NOTE: FUNGSI] fetchPetugas — Mengambil data petugas dari Supabase
/**
 * Mengambil data petugas dari Supabase
 */
export async function fetchPetugas() {
  // [NOTE: SUPABASE] TABEL `data_petugas` — Baca data dari tabel 'data_petugas'
  const { data, error } = await db
    .from('data_petugas')
    .select('id_petugas, nama_petugas, email_petugas, kontak_petugas, id_user, data_user(id_user, username, role)')
    .order('nama_petugas', { ascending: true });

  if (error) throw error;
  return await enrichWithUserData(data, 'id_user');
}

// [NOTE: FUNGSI] loadData — Muat seluruh data untuk tab aktif dan perbarui badge hitungan
/**
 * Muat seluruh data untuk tab aktif dan perbarui badge hitungan
 */
export async function loadData(tab = state.activeTab, isSilent = false) {
  if (!isSilent) {
    state.isLoading = true;
    renderTable();
  }

  if (DOM.iconRefresh) DOM.iconRefresh.classList.add('animate-spin');

  try {
    if (tab === 'siswa') {
      const data = await fetchSiswa();
      state.cache.siswa = data || [];
      updateBadge('siswa', state.cache.siswa.length);
    } else if (tab === 'guru') {
      const data = await fetchGuru();
      state.cache.guru = data || [];
      updateBadge('guru', state.cache.guru.length);
    } else if (tab === 'petugas') {
      const data = await fetchPetugas();
      state.cache.petugas = data || [];
      updateBadge('petugas', state.cache.petugas.length);
    }
    state.isLoading = false;
    renderTable();
  } catch (err) {
    console.error('Error saat mengambil data Supabase:', err);
    state.isLoading = false;
    renderTableError(err.message || 'Gagal tersambung ke database Supabase.');
  } finally {
    if (DOM.iconRefresh) {
      setTimeout(() => DOM.iconRefresh.classList.remove('animate-spin'), 300);
    }
  }
}

// [NOTE: FUNGSI] refreshAllBadges — Refresh semua hitungan badge entitas di background
/**
 * Refresh semua hitungan badge entitas di background
 */
export async function refreshAllBadges() {
  await loadKpiStats();
}
