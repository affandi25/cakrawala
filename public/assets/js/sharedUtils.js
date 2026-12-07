// [NOTE: FILE] GLOBAL | Kumpulan Fungsi Bantu Bersama (Rupiah, Tanggal, Sanitasi HTML, Modal, Toast, Tarif Denda, Validasi HP/NISN)
// [NOTE: CARI] #utils #helper #rupiah #tanggal #toast #modal #denda #validasi #sanitasi #supabase
/**
 * CAKRAWALA Digital Library - Centralized Shared Utilities
 * File: public/assets/js/sharedUtils.js
 * 
 * Sentral utility helper untuk format mata uang, tanggal, modal, sanitasi HTML,
 * dan sistem notifikasi toast mengambang di seluruh dashboard.
 */

import { db } from './supabaseClient.js';

// [NOTE: FUNGSI] formatRupiah — Format angka ke mata uang Rupiah resmi Indonesia (contoh: 50000 -> "Rp 50.000")
/**
 * Format angka ke mata uang Rupiah resmi Indonesia (contoh: 50000 -> "Rp 50.000")
 * @param {number|string} amount
 * @returns {string}
 */
export function formatRupiah(amount) {
  const val = Number(amount) || 0;
  return 'Rp ' + val.toLocaleString('id-ID');
}

// [NOTE: FUNGSI] formatTanggalIndo — Format tanggal YYYY-MM-DD ke teks bahasa Indonesia (contoh: "2026-09-27" -> "27 Sep 2026")
/**
 * Format tanggal YYYY-MM-DD ke teks bahasa Indonesia (contoh: "2026-09-27" -> "27 Sep 2026")
 * @param {string} dateStr
 * @returns {string}
 */
export function formatTanggalIndo(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

// [NOTE: FUNGSI] getTodayDateString — Menghasilkan string tanggal hari ini dalam format 'YYYY-MM-DD'
/**
 * Menghasilkan string tanggal hari ini dalam format 'YYYY-MM-DD'
 * @returns {string}
 */
export function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// [NOTE: FUNGSI] addDaysToDate — Menambahkan sejumlah hari ke sebuah tanggal string 'YYYY-MM-DD'
/**
 * Menambahkan sejumlah hari ke sebuah tanggal string 'YYYY-MM-DD'
 * @param {string} dateStr
 * @param {number} days
 * @returns {string}
 */
export function addDaysToDate(dateStr, days) {
  try {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + Number(days));
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch {
    return dateStr;
  }
}

// [NOTE: FUNGSI] calculateDateDiffInDays — Menghitung selisih hari antara dua tanggal
/**
 * Menghitung selisih hari antara dua tanggal
 * @param {string} startStr
 * @param {string} endStr
 * @returns {number}
 */
export function calculateDateDiffInDays(startStr, endStr) {
  try {
    const d1 = new Date(startStr);
    const d2 = new Date(endStr);
    d1.setHours(0, 0, 0, 0);
    d2.setHours(0, 0, 0, 0);
    const diffTime = d2.getTime() - d1.getTime();
    return Math.round(diffTime / (1000 * 60 * 60 * 24));
  } catch {
    return 0;
  }
}

// [NOTE: FUNGSI] escapeHtml — Sanitasi string untuk mencegah injeksi XSS pada innerHTML
/**
 * Sanitasi string untuk mencegah injeksi XSS pada innerHTML
 * @param {string} str
 * @returns {string}
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// [NOTE: FUNGSI] showModal — Membuka jendela pop-up modal dengan transisi lembut
/**
 * Membuka jendela pop-up modal dengan transisi lembut
 * @param {HTMLElement} modalEl
 * @param {HTMLElement} contentEl
 */
export function showModal(modalEl, contentEl) {
  if (!modalEl) return;
  modalEl.classList.remove('hidden');
  setTimeout(() => {
    modalEl.classList.remove('opacity-0');
    if (contentEl) {
      contentEl.classList.remove('scale-95');
      contentEl.classList.add('scale-100');
    }
  }, 10);
}

// [NOTE: FUNGSI] hideModal — Menutup jendela pop-up modal dengan transisi lembut
/**
 * Menutup jendela pop-up modal dengan transisi lembut
 * @param {HTMLElement} modalEl
 * @param {HTMLElement} contentEl
 */
export function hideModal(modalEl, contentEl) {
  if (!modalEl) return;
  modalEl.classList.add('opacity-0');
  if (contentEl) {
    contentEl.classList.remove('scale-100');
    contentEl.classList.add('scale-95');
  }
  setTimeout(() => {
    modalEl.classList.add('hidden');
  }, 200);
}

// [NOTE: FUNGSI] showToast — Menampilkan pesan notifikasi toast mengambang di kontainer #toastContainer
/**
 * Menampilkan pesan notifikasi toast mengambang di kontainer #toastContainer
 * @param {string} message Pesan yang ingin ditampilkan
 * @param {'success'|'error'|'warning'|'info'} type Jenis notifikasi
 * @param {number} duration Durasi tayang dalam milidetik (default: 3500)
 */
export function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'pointer-events-auto flex items-center gap-3 rounded-2xl bg-white p-4 shadow-xl border animate-toast transition-all duration-300';

  let iconHtml = '<i class="ph-fill ph-info text-2xl text-navy"></i>';
  let borderColor = 'border-slate-200';

  if (type === 'success') {
    iconHtml = '<i class="ph-fill ph-check-circle text-2xl text-emerald-600"></i>';
    borderColor = 'border-emerald-200 bg-emerald-50/50 text-emerald-900';
  } else if (type === 'error') {
    iconHtml = '<i class="ph-fill ph-warning-circle text-2xl text-rose-600"></i>';
    borderColor = 'border-rose-200 bg-rose-50/50 text-rose-900';
  } else if (type === 'warning') {
    iconHtml = '<i class="ph-fill ph-warning text-2xl text-amber-600"></i>';
    borderColor = 'border-amber-200 bg-amber-50/50 text-amber-900';
  }

  toast.className += ` ${borderColor}`;
  toast.innerHTML = `
    <div class="shrink-0">${iconHtml}</div>
    <div class="flex-1 text-xs font-semibold leading-snug">${escapeHtml(message)}</div>
    <button type="button" aria-label="Tutup pesan" class="shrink-0 text-slate-400 hover:text-slate-600 p-0.5">
      <i class="ph ph-x text-base"></i>
    </button>
  `;

  const btnClose = toast.querySelector('button');
  if (btnClose) {
    btnClose.addEventListener('click', () => {
      toast.remove();
    });
  }

  container.appendChild(toast);

  setTimeout(() => {
    if (toast.parentElement) {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }
  }, duration);
}

// [NOTE: DATA] STORAGE_KEY_TARIF_DENDA — Kunci penyimpanan lokal untuk nilai tarif denda harian
/**
 * Kunci penyimpanan dan konfigurasi tarif denda harian perpustakaan
 */
export const STORAGE_KEY_TARIF_DENDA = 'cakrawala_tarif_denda_harian';
// [NOTE: DATA] DEFAULT_TARIF_DENDA — Nilai bawaan tarif denda keterlambatan harian (Rp 1.000/hari)
export const DEFAULT_TARIF_DENDA = 1000;

// In-memory cache agar pembacaan getTarifDendaHarian() tetap sinkron & 0-latency
let _cachedTarifDenda = null;

// [NOTE: FUNGSI] getTarifDendaHarian — Mengambil tarif denda harian (sinkron untuk kalkulator UI, dengan fallback memory/localStorage)
/**
 * Mengambil tarif denda harian (sinkron untuk kalkulator UI, dengan fallback memory/localStorage)
 * @returns {number}
 */
export function getTarifDendaHarian() {
  if (_cachedTarifDenda !== null && !isNaN(_cachedTarifDenda)) {
    return _cachedTarifDenda;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY_TARIF_DENDA);
    if (saved !== null && saved !== undefined && saved !== '') {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 0) {
        _cachedTarifDenda = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[sharedUtils] Gagal membaca tarif denda dari localStorage:', e);
  }
  _cachedTarifDenda = DEFAULT_TARIF_DENDA;
  return DEFAULT_TARIF_DENDA;
}

// [NOTE: FUNGSI] fetchTarifDendaFromDB — Mengunduh tarif denda harian dari tabel public.data_pengaturan di database Supabase
/**
 * Mengunduh tarif denda harian dari tabel public.data_pengaturan di database Supabase
 * dan memperbarui memory cache serta localStorage
 * @returns {Promise<number>}
 */
export async function fetchTarifDendaFromDB() {
  try {
    if (!db || !db.from) return getTarifDendaHarian();
    // [NOTE: SUPABASE] TABEL `data_pengaturan` — Baca data dari tabel 'data_pengaturan'
    const { data, error } = await db
      .from('data_pengaturan')
      .select('nilai')
      .eq('kunci', 'tarif_denda_harian')
      .maybeSingle();

    if (!error && data && data.nilai !== null && data.nilai !== undefined) {
      const parsed = parseInt(data.nilai, 10);
      if (!isNaN(parsed) && parsed >= 0) {
        _cachedTarifDenda = parsed;
        try {
          localStorage.setItem(STORAGE_KEY_TARIF_DENDA, String(parsed));
        } catch (_) {}
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[sharedUtils] Gagal sinkron tarif denda dari Supabase:', e);
  }
  return getTarifDendaHarian();
}

// [NOTE: FUNGSI] setTarifDendaHarian — Menyimpan kebijakan tarif denda harian ke database Supabase (tabel public.data_pengaturan)
/**
 * Menyimpan kebijakan tarif denda harian ke database Supabase (tabel public.data_pengaturan)
 * serta mengupdate memory cache & localStorage
 * @param {number|string} amount
 * @returns {Promise<number>}
 */
export async function setTarifDendaHarian(amount) {
  const val = Math.max(0, parseInt(amount, 10) || 0);
  _cachedTarifDenda = val;
  try {
    localStorage.setItem(STORAGE_KEY_TARIF_DENDA, String(val));
  } catch (_) {}

  try {
    if (db && db.from) {
      // [NOTE: SUPABASE] TABEL `data_pengaturan` — Simpan/perbarui data di tabel 'data_pengaturan'
      const { error } = await db
        .from('data_pengaturan')
        .upsert({
          kunci: 'tarif_denda_harian',
          nilai: String(val),
          keterangan: 'Tarif denda keterlambatan per hari (Rupiah)',
          updated_at: new Date().toISOString()
        }, { onConflict: 'kunci' });

      if (error) {
        console.warn('[sharedUtils] Gagal menyimpan tarif denda ke database Supabase:', error);
      }
    }
  } catch (e) {
    console.warn('[sharedUtils] Error upsert tarif denda ke Supabase:', e);
  }
  return val;
}

// Inisialisasi awal: sinkronkan secara non-blocking di latar belakang saat modul dimuat
if (typeof window !== 'undefined') {
  fetchTarifDendaFromDB().catch(() => {});
}

// [NOTE: FUNGSI] normalizePhoneNumber — Menstandarisasi nomor telepon/kontak Indonesia ke format resmi '+628xxxxxxxxxx'
/**
 * Menstandarisasi nomor telepon/kontak Indonesia ke format resmi '+628xxxxxxxxxx'
 * Mengoreksi otomatis awalan 08, 628, 8, atau membersihkan spasi dan strip.
 * @param {string} phone
 * @returns {string|null} String nomor baku '+628...' atau null jika format tidak valid
 */
export function normalizePhoneNumber(phone) {
  if (!phone || typeof phone !== 'string') return null;
  const str = phone.trim();
  if (str === '' || str === '-') return null;

  // Hapus karakter pemisah umum (spasi, strip, titik)
  const clean = str.replace(/[\s.-]/g, '');

  // Jika mengandung angka 0 setelah +62 (misal +6208...), anggap invalid agar tertangkap validasi
  if (clean.startsWith('+620') || clean.startsWith('620')) {
    return null;
  }

  // Jika sudah format +628...
  if (/^\+628\d{8,11}$/.test(clean)) {
    return clean;
  }

  // Jika diawali 628... (tanpa tanda plus)
  if (/^628\d{8,11}$/.test(clean)) {
    return '+' + clean;
  }

  // Jika diawali 08...
  if (/^08\d{8,11}$/.test(clean)) {
    return '+62' + clean.slice(1);
  }

  // Jika diawali 8...
  if (/^8\d{8,11}$/.test(clean)) {
    return '+62' + clean;
  }

  return null;
}

// [NOTE: FUNGSI] isValidNisn — Memvalidasi apakah string merupakan NISN 10 digit angka resmi
/**
 * Memvalidasi apakah string merupakan NISN 10 digit angka resmi
 * @param {string} nisn
 * @returns {boolean}
 */
export function isValidNisn(nisn) {
  if (!nisn) return false;
  return /^\d{10}$/.test(String(nisn).trim());
}

// [NOTE: FUNGSI] deleteStorageFileByUrl — Menghapus berkas fisik dari Supabase Storage berdasarkan URL publiknya
/**
 * Menghapus berkas fisik dari Supabase Storage berdasarkan URL publiknya
 * @param {string} url - URL lengkap berkas di Supabase Storage
 * @param {string} bucketName - Nama bucket ('buku' atau 'pengumuman')
 * @returns {Promise<boolean>}
 */
export async function deleteStorageFileByUrl(url, bucketName) {
  if (!url || typeof url !== 'string' || !db || !db.storage) return false;
  try {
    const marker = `/storage/v1/object/public/${bucketName}/`;
    const idx = url.indexOf(marker);
    if (idx === -1) return false;

    const rawPath = url.substring(idx + marker.length).split('?')[0];
    const filePath = decodeURIComponent(rawPath);
    if (!filePath) return false;

    // [NOTE: SUPABASE] STORAGE (dinamis) — Hapus file dari bucket penyimpanan Supabase
    const { error } = await db.storage.from(bucketName).remove([filePath]);
    if (error) {
      console.warn(`[sharedUtils] Gagal menghapus berkas ${filePath} dari bucket ${bucketName}:`, error);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[sharedUtils] Error saat menghapus berkas storage:`, err);
    return false;
  }
}

