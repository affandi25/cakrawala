// [NOTE: FILE] ADMIN | Modal Konfirmasi & Eksekusi Hapus Akun Siswa/Guru/Petugas di Supabase
// [NOTE: CARI] #admin #modal #hapus #delete #konfirmasi #supabase
/**
 * CAKRAWALA Digital Library - Modul Modal Konfirmasi Hapus & Logout
 * File: public/admin/modules/modals/modalKonfirmasi.js
 * 
 * Tanggung Jawab:
 * - Menampilkan dialog konfirmasi penghapusan pengguna (Cascade Delete)
 * - Menangani eksekusi penghapusan akun di Supabase (data_user)
 * - Otomatis me-refresh tabel data dan metrik KPI setelah penghapusan
 * - Interaksi keyboard accessibility (Escape / backdrop click)
 */

import { db } from '../../../assets/js/supabaseClient.js';
import { showToast } from '../../../assets/js/sharedUtils.js';
import { state, DOM } from '../core/state.js';
import { loadData, refreshAllBadges } from '../core/data.js';
import { loadKpiStats } from '../0-overview/kpiMetrics.js';

let listenersInitialized = false;

// [NOTE: FUNGSI] openDeleteModal — Buka modal konfirmasi hapus pengguna
/**
 * Buka modal konfirmasi hapus pengguna
 */
export async function openDeleteModal(idUser, name, entity) {
  if (!idUser) {
    showToast('ID Pengguna tidak valid untuk dihapus.', 'error');
    return;
  }

  state.deleteTarget = { id_user: idUser, name: name, entity: entity };

  const targetNameEl = DOM.deleteTargetName || document.getElementById('deleteTargetName');
  if (targetNameEl) {
    targetNameEl.textContent = `${name} (${entity})`;
  }

  const modalEl = DOM.modalDeleteConfirm || document.getElementById('modalDeleteConfirm');
  const contentEl = DOM.modalDeleteContent || document.getElementById('modalDeleteContent');
  const btnConfirm = DOM.btnConfirmDelete || document.getElementById('btnConfirmDelete');
  const textBtn = DOM.textBtnDelete || document.getElementById('textBtnDelete');

  // Siapkan / reset warning box proteksi hapus peminjaman aktif (BUG D2)
  let warningBox = document.getElementById('deleteWarningActiveLoan');
  if (!warningBox && contentEl) {
    warningBox = document.createElement('div');
    warningBox.id = 'deleteWarningActiveLoan';
    warningBox.className = 'mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 text-left hidden';
    const bodyText = contentEl.querySelector('p');
    if (bodyText) bodyText.after(warningBox);
  }

  if (warningBox) warningBox.classList.add('hidden');
  if (btnConfirm) btnConfirm.disabled = false;
  if (textBtn) textBtn.textContent = 'Ya, Hapus Pengguna';

  // Cek apakah anggota masih memiliki pinjaman aktif atau antrean booking
  try {
    let ident = null;
    if (entity === 'Siswa') {
      const s = (state.cache?.siswa || []).find(x => x.id_user === idUser);
      ident = s?.nisn_siswa;
      if (!ident && db) {
        // [NOTE: SUPABASE] TABEL `data_siswa` — Baca data dari tabel 'data_siswa'
        const { data } = await db.from('data_siswa').select('nisn_siswa').eq('id_user', idUser).maybeSingle();
        ident = data?.nisn_siswa;
      }
    } else if (entity === 'Guru') {
      const g = (state.cache?.guru || []).find(x => x.id_user === idUser);
      ident = g?.nip_guru;
      if (!ident && db) {
        // [NOTE: SUPABASE] TABEL `data_guru` — Baca data dari tabel 'data_guru'
        const { data } = await db.from('data_guru').select('nip_guru').eq('id_user', idUser).maybeSingle();
        ident = data?.nip_guru;
      }
    }

    if (ident && db) {
      // [NOTE: SUPABASE] TABEL `data_peminjaman` — Baca data dari tabel 'data_peminjaman'
      const { data: loans } = await db
        .from('data_peminjaman')
        .select('id_peminjaman, status')
        .eq('nisn_siswa', ident)
        .in('status', ['Menunggu', 'Dipinjam']);

      if (loans && loans.length > 0) {
        if (warningBox) {
          warningBox.innerHTML = `
            <div class="flex items-start gap-2">
              <i class="ph ph-warning-circle text-base text-rose-600 mt-0.5 flex-shrink-0"></i>
              <div>
                <p class="font-bold text-rose-900">Penghapusan Ditolak: Memiliki Pinjaman Aktif</p>
                <p class="mt-0.5">${name} masih memiliki <strong>${loans.length} transaksi peminjaman / reservasi aktif</strong>. Harap selesaikan pengembalian buku fisik sebelum menghapus akun ini.</p>
              </div>
            </div>
          `;
          warningBox.classList.remove('hidden');
        }
        if (btnConfirm) btnConfirm.disabled = true;
        if (textBtn) textBtn.textContent = 'Tidak Dapat Dihapus';
      }
    }
  } catch (err) {
    console.warn('[ModalKonfirmasi] Gagal mengecek status pinjaman:', err);
  }

  if (modalEl) {
    modalEl.classList.remove('hidden');
    requestAnimationFrame(() => {
      modalEl.classList.remove('opacity-0');
      if (contentEl) contentEl.classList.remove('scale-95');
    });
  }
}

// [NOTE: FUNGSI] closeDeleteModal — Tutup modal konfirmasi hapus pengguna
/**
 * Tutup modal konfirmasi hapus pengguna
 */
export function closeDeleteModal() {
  const modalEl = DOM.modalDeleteConfirm || document.getElementById('modalDeleteConfirm');
  const contentEl = DOM.modalDeleteContent || document.getElementById('modalDeleteContent');

  if (modalEl) modalEl.classList.add('opacity-0');
  if (contentEl) contentEl.classList.add('scale-95');

  setTimeout(() => {
    if (modalEl) modalEl.classList.add('hidden');
    state.deleteTarget = null;
  }, 200);
}

// [NOTE: FUNGSI] handleConfirmDelete — Eksekusi penghapusan pengguna (Cascade Delete via data_user)
/**
 * Eksekusi penghapusan pengguna (Cascade Delete via data_user)
 */
export async function handleConfirmDelete() {
  if (!state.deleteTarget || !state.deleteTarget.id_user) return;

  const { id_user, name, entity } = state.deleteTarget;
  const btnConfirm = DOM.btnConfirmDelete || document.getElementById('btnConfirmDelete');
  const iconSpinner = DOM.iconDeleteSpinner || document.getElementById('iconDeleteSpinner');
  const textBtn = DOM.textBtnDelete || document.getElementById('textBtnDelete');

  if (btnConfirm) btnConfirm.disabled = true;
  if (iconSpinner) iconSpinner.className = 'ph ph-circle-notch animate-spin text-base';
  if (textBtn) textBtn.textContent = 'Menghapus...';

  try {
    // [NOTE: SUPABASE] TABEL `data_user` — Hapus data di tabel 'data_user'
    const { error } = await db
      .from('data_user')
      .delete()
      .eq('id_user', id_user);

    if (error) throw error;

    if (btnConfirm) btnConfirm.disabled = false;
    if (iconSpinner) iconSpinner.className = 'ph ph-trash-simple text-base';
    if (textBtn) textBtn.textContent = 'Ya, Hapus Pengguna';

    closeDeleteModal();
    showToast(`Akun ${entity} "${name}" berhasil dihapus dari sistem.`, 'success');

    // Refresh tabel & sinkronisasi metrik KPI secara menyeluruh
    await loadData(state.activeTab, false);
    refreshAllBadges();
    loadKpiStats().catch(err => console.warn('[ModalKonfirmasi] Refresh KPI gagal:', err));

  } catch (err) {
    console.error('[ModalKonfirmasi] Error saat menghapus user:', err);
    if (btnConfirm) btnConfirm.disabled = false;
    if (iconSpinner) iconSpinner.className = 'ph ph-trash-simple text-base';
    if (textBtn) textBtn.textContent = 'Ya, Hapus Pengguna';
    showToast(`Gagal menghapus pengguna: ${err.message || 'Koneksi bermasalah'}`, 'error');
  }
}

// [NOTE: FUNGSI] setupModalKonfirmasiListeners — Pasang event listener modal konfirmasi
/**
 * Pasang event listener modal konfirmasi
 */
export function setupModalKonfirmasiListeners() {
  if (listenersInitialized) return;
  listenersInitialized = true;

  const btnCancel = DOM.btnCancelDelete || document.getElementById('btnCancelDelete');
  const btnConfirm = DOM.btnConfirmDelete || document.getElementById('btnConfirmDelete');
  const modalEl = DOM.modalDeleteConfirm || document.getElementById('modalDeleteConfirm');

  if (btnCancel) btnCancel.addEventListener('click', closeDeleteModal);
  if (btnConfirm) btnConfirm.addEventListener('click', handleConfirmDelete);

  if (modalEl) {
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) closeDeleteModal();
    });
  }
}

// [NOTE: FUNGSI] initModalKonfirmasi — Inisialisasi Modul Modal Konfirmasi
/**
 * Inisialisasi Modul Modal Konfirmasi
 */
export function initModalKonfirmasi() {
  setupModalKonfirmasiListeners();
}

// Interoperabilitas global
if (typeof window !== 'undefined') {
  window.openDeleteModal = openDeleteModal;
  window.closeDeleteModal = closeDeleteModal;
  window.handleConfirmDelete = handleConfirmDelete;
}
