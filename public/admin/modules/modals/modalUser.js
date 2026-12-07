// [NOTE: FILE] ADMIN | Modal Tambah & Edit Akun Siswa/Guru/Petugas (Validasi Form, Upload Foto, Reset Password)
// [NOTE: CARI] #admin #modal #tambah #edit #user #validasi #password #foto #supabase

/**
 * CAKRAWALA Digital Library - Modul Form User (Tambah & Edit Pengguna)
 * File: public/admin/modules/modals/modalUser.js
 * 
 * Tanggung Jawab:
 * - Menampilkan form dialog tambah pengguna baru / edit data & reset password
 * - Mode dinamis: Menyesuaikan field form berdasarkan role aktif (Siswa, Guru, Petugas)
 * - Pendaftaran akun baru dengan kredensial & password default (123456)
 * - Penanganan transaksi database Supabase (data_user + data_siswa/data_guru/data_petugas)
 * - Otomatis refresh tabel dan metrik KPI ringkasan setelah penyimpanan
 */

import { db } from '../../../assets/js/supabaseClient.js';
import { showToast, escapeHtml, normalizePhoneNumber } from '../../../assets/js/sharedUtils.js';
import { state, TAB_CONFIGS, DOM } from '../core/state.js';
import { loadData, refreshAllBadges, generateUserId } from '../core/data.js';
import { loadKpiStats } from '../0-overview/kpiMetrics.js';

let modalListenersAttached = false;

// [NOTE: FUNGSI] showModalFormError — Menampilkan atau menyembunyikan pesan error validasi di dalam modal tambah/edit akun
export function showModalFormError(msg) {
  const errorEl = DOM.modalFormError || document.getElementById('modalFormError');
  const errorTextEl = DOM.modalFormErrorText || document.getElementById('modalFormErrorText');
  if (errorTextEl) errorTextEl.textContent = msg;
  if (errorEl) {
    errorEl.classList.remove('hidden');
    errorEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  showToast(msg, 'error');
}

// [NOTE: FUNGSI] setModalSubmitLoading — Mengatur status tombol simpan modal saat sedang mengirim data (loading/normal)
export function setModalSubmitLoading(isLoading) {
  const btn = DOM.btnSubmitAddUser || document.getElementById('btnSubmitAddUser');
  const icon = DOM.iconSubmitSpinner || document.getElementById('iconSubmitSpinner');
  const text = DOM.textBtnSubmit || document.getElementById('textBtnSubmit');

  if (isLoading) {
    if (btn) btn.disabled = true;
    if (icon) icon.className = 'ph ph-circle-notch animate-spin text-lg';
    if (text) text.textContent = 'Menyimpan...';
  } else {
    if (btn) btn.disabled = false;
    if (icon) icon.className = 'ph ph-check-circle text-lg';
    if (text) text.textContent = 'Simpan Pengguna';
  }
}

// [NOTE: FUNGSI] formatPhoneDisplay62 — Memformat tampilan nomor telepon agar seragam menggunakan awalan +62
function formatPhoneDisplay62(num) {
  if (!num) return '+62';
  const s = String(num).trim();
  if (s.startsWith('+62')) return s;
  if (s.startsWith('08')) return '+62' + s.slice(1);
  if (s.startsWith('8')) return '+62' + s;
  return s;
}

// [NOTE: FUNGSI] openAddModal — Buka modal form tambah user baru
/**
 * Buka modal form tambah user baru
 */
export function openAddModal() {
  state.modalMode = 'add';
  state.editingRecord = null;

  const config = TAB_CONFIGS[state.activeTab];
  if (!config) return;

  const modalTitle = DOM.modalAddTitle || document.getElementById('modalAddTitle');
  const modalSubtitle = DOM.modalAddSubtitle || document.getElementById('modalAddSubtitle');
  const modalError = DOM.modalFormError || document.getElementById('modalFormError');
  const formEl = DOM.formAddUser || document.getElementById('formAddUser');
  const modalIcon = DOM.modalAddIcon || document.getElementById('modalAddIcon');
  const dynamicFields = DOM.dynamicFormFields || document.getElementById('dynamicFormFields');
  const starPassword = DOM.passwordRequiredStar || document.getElementById('passwordRequiredStar');
  const inputPass = DOM.inputPassword || document.getElementById('inputPassword');
  const passHelp = DOM.passwordHelpText || document.getElementById('passwordHelpText');
  const btnSubmitText = DOM.textBtnSubmit || document.getElementById('textBtnSubmit');

  if (modalTitle) modalTitle.textContent = config.modalTitle;
  if (modalSubtitle) modalSubtitle.textContent = config.modalSubtitle;
  if (modalError) modalError.classList.add('hidden');
  if (formEl) formEl.reset();

  if (starPassword) starPassword.classList.remove('hidden');
  if (inputPass) {
    inputPass.required = true;
    inputPass.value = 'password123';
    inputPass.placeholder = 'Default: password123';
    inputPass.type = 'password';
  }
  const iconTogglePass = DOM.iconToggleModalPassword || document.getElementById('iconToggleModalPassword');
  if (iconTogglePass) iconTogglePass.className = 'ph ph-eye';
  if (passHelp) {
    passHelp.textContent = 'Password default diset: password123 (Pengguna dapat mengubahnya saat login).';
  }
  if (btnSubmitText) {
    btnSubmitText.textContent = 'Simpan Pengguna';
  }

  // Render Form Fields Dinamis Berdasarkan Tab Aktif
  if (state.activeTab === 'siswa') {
    if (modalIcon) modalIcon.className = 'ph ph-student';
    if (dynamicFields) {
      dynamicFields.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputNisn" class="block text-xs font-bold text-slate-700 mb-1">
              NISN Siswa <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputNisn" 
              name="nisn_siswa" 
              required 
              minlength="10"
              maxlength="10" 
              pattern="[0-9]{10}"
              placeholder="10 digit, contoh: 0051234567" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
          </div>
          <div>
            <label for="inputKelas" class="block text-xs font-bold text-slate-700 mb-1">
              Kelas <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputKelas" 
              name="kelas" 
              required 
              maxlength="20" 
              placeholder="Contoh: XII MIPA 1" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
        </div>

        <div>
          <label for="inputNamaSiswa" class="block text-xs font-bold text-slate-700 mb-1">
            Nama Lengkap Siswa <span class="text-rose-500">*</span>
          </label>
          <input 
            type="text" 
            id="inputNamaSiswa" 
            name="nama_siswa" 
            required 
            maxlength="50" 
            placeholder="Masukkan nama lengkap siswa" 
            class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputEmailSiswa" class="block text-xs font-bold text-slate-700 mb-1">
              Email Siswa <span class="text-rose-500">*</span>
            </label>
            <input 
              type="email" 
              id="inputEmailSiswa" 
              name="email_siswa" 
              required 
              maxlength="50" 
              placeholder="siswa@sekolah.sch.id" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
          <div>
            <label for="inputKontakSiswa" class="block text-xs font-bold text-slate-700 mb-1">
              No. Kontak / WA <span class="text-rose-500">*</span>
            </label>
            <input 
              type="tel" 
              id="inputKontakSiswa" 
              name="kontak_siswa" 
              required 
              maxlength="15" 
              value="+62" 
              placeholder="+628123456789" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
            <span class="text-[10px] text-slate-400 mt-1 block">Wajib diawali +62 tanpa angka 0 (contoh: +628123456789)</span>
          </div>
        </div>
      `;
    }
  } else if (state.activeTab === 'guru') {
    if (modalIcon) modalIcon.className = 'ph ph-chalkboard-teacher';
    if (dynamicFields) {
      dynamicFields.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputNip" class="block text-xs font-bold text-slate-700 mb-1">
              NIP Guru <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputNip" 
              name="nip_guru" 
              required 
              maxlength="20" 
              placeholder="Contoh: 198501012010011001" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
          </div>
          <div>
            <label for="inputMapel" class="block text-xs font-bold text-slate-700 mb-1">
              Mata Pelajaran <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputMapel" 
              name="mata_pelajaran" 
              required 
              maxlength="50" 
              placeholder="Contoh: Bahasa Indonesia" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
        </div>

        <div>
          <label for="inputNamaGuru" class="block text-xs font-bold text-slate-700 mb-1">
            Nama Lengkap Guru & Gelar <span class="text-rose-500">*</span>
          </label>
          <input 
            type="text" 
            id="inputNamaGuru" 
            name="nama_guru" 
            required 
            maxlength="50" 
            placeholder="Contoh: Dr. Budi Santoso, M.Pd." 
            class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputEmailGuru" class="block text-xs font-bold text-slate-700 mb-1">
              Email Guru <span class="text-rose-500">*</span>
            </label>
            <input 
              type="email" 
              id="inputEmailGuru" 
              name="email_guru" 
              required 
              maxlength="50" 
              placeholder="guru@sekolah.sch.id" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
          <div>
            <label for="inputKontakGuru" class="block text-xs font-bold text-slate-700 mb-1">
              No. Kontak / WA <span class="text-rose-500">*</span>
            </label>
            <input 
              type="tel" 
              id="inputKontakGuru" 
              name="kontak_guru" 
              required 
              maxlength="15" 
              value="+62" 
              placeholder="+628123456789" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
            <span class="text-[10px] text-slate-400 mt-1 block">Wajib diawali +62 tanpa angka 0 (contoh: +628123456789)</span>
          </div>
        </div>
      `;
    }
  } else if (state.activeTab === 'petugas') {
    if (modalIcon) modalIcon.className = 'ph ph-user-gear';
    const autoId = 'PTG' + Math.floor(100 + Math.random() * 900);
    if (dynamicFields) {
      dynamicFields.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputIdPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              ID Petugas <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputIdPetugas" 
              name="id_petugas" 
              required 
              maxlength="10" 
              value="${autoId}" 
              placeholder="Contoh: PTG001" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
          </div>
          <div>
            <label for="inputNamaPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              Nama Lengkap Petugas <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputNamaPetugas" 
              name="nama_petugas" 
              required 
              maxlength="50" 
              placeholder="Contoh: Siti Rahmawati, S.I.Pust." 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputEmailPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              Email Petugas <span class="text-rose-500">*</span>
            </label>
            <input 
              type="email" 
              id="inputEmailPetugas" 
              name="email_petugas" 
              required 
              maxlength="50" 
              placeholder="petugas@cakrawala.id" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
          <div>
            <label for="inputKontakPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              No. Kontak / WA <span class="text-rose-500">*</span>
            </label>
            <input 
              type="tel" 
              id="inputKontakPetugas" 
              name="kontak_petugas" 
              required 
              maxlength="15" 
              value="+62" 
              placeholder="+628123456789" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
            <span class="text-[10px] text-slate-400 mt-1 block">Wajib diawali +62 tanpa angka 0 (contoh: +628123456789)</span>
          </div>
        </div>
      `;
    }
  }

  // Tampilkan Modal
  const modalEl = DOM.modalAddUser || document.getElementById('modalAddUser');
  const modalContent = DOM.modalAddContent || document.getElementById('modalAddContent');
  if (modalEl) modalEl.classList.remove('hidden');
  requestAnimationFrame(() => {
    if (modalEl) modalEl.classList.remove('opacity-0');
    if (modalContent) modalContent.classList.remove('scale-95');
  });

  // Focus ke input pertama
  setTimeout(() => {
    if (dynamicFields) {
      const firstInput = dynamicFields.querySelector('input');
      if (firstInput) firstInput.focus();
    }
  }, 150);
}

// [NOTE: FUNGSI] openEditModal — Buka modal form edit data pengguna & reset password
/**
 * Buka modal form edit data pengguna & reset password
 */
export function openEditModal(item) {
  state.modalMode = 'edit';
  state.editingRecord = item;

  const modalTitle = DOM.modalAddTitle || document.getElementById('modalAddTitle');
  const modalSubtitle = DOM.modalAddSubtitle || document.getElementById('modalAddSubtitle');
  const modalError = DOM.modalFormError || document.getElementById('modalFormError');
  const formEl = DOM.formAddUser || document.getElementById('formAddUser');
  const modalIcon = DOM.modalAddIcon || document.getElementById('modalAddIcon');
  const dynamicFields = DOM.dynamicFormFields || document.getElementById('dynamicFormFields');
  const inputUser = DOM.inputUsername || document.getElementById('inputUsername');
  const starPassword = DOM.passwordRequiredStar || document.getElementById('passwordRequiredStar');
  const inputPass = DOM.inputPassword || document.getElementById('inputPassword');
  const passHelp = DOM.passwordHelpText || document.getElementById('passwordHelpText');
  const btnSubmitText = DOM.textBtnSubmit || document.getElementById('textBtnSubmit');

  if (modalError) modalError.classList.add('hidden');
  if (formEl) formEl.reset();

  const titlePrefix = state.activeTab === 'siswa' ? 'Siswa' : state.activeTab === 'guru' ? 'Guru' : 'Petugas';
  if (modalTitle) modalTitle.textContent = `Edit Data ${titlePrefix}`;
  if (modalSubtitle) modalSubtitle.textContent = `Perbarui informasi profil dan kata sandi akun ${titlePrefix.toLowerCase()}.`;

  if (inputUser) {
    inputUser.value = (item.data_user && item.data_user.username) ? item.data_user.username : '';
  }

  if (starPassword) starPassword.classList.add('hidden');
  if (inputPass) {
    inputPass.required = false;
    inputPass.value = '';
    inputPass.placeholder = 'Kosongkan jika tidak ingin mengubah password';
    inputPass.type = 'password';
  }
  const iconTogglePassEdit = DOM.iconToggleModalPassword || document.getElementById('iconToggleModalPassword');
  if (iconTogglePassEdit) iconTogglePassEdit.className = 'ph ph-eye';
  if (passHelp) {
    passHelp.textContent = 'Biarkan kosong untuk mempertahankan password lama.';
  }
  if (btnSubmitText) {
    btnSubmitText.textContent = 'Simpan Perubahan';
  }

  // Render Field Sesuai Tab
  if (state.activeTab === 'siswa') {
    if (modalIcon) modalIcon.className = 'ph ph-note-pencil';
    if (dynamicFields) {
      dynamicFields.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputNisn" class="block text-xs font-bold text-slate-700 mb-1">
              NISN Siswa <span class="text-[10px] text-slate-400 font-normal">(Kunci Primer)</span>
            </label>
            <input 
              type="text" 
              id="inputNisn" 
              name="nisn_siswa" 
              readonly 
              value="${escapeHtml(item.nisn_siswa)}" 
              class="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 outline-none font-mono cursor-not-allowed" 
            />
          </div>
          <div>
            <label for="inputKelas" class="block text-xs font-bold text-slate-700 mb-1">
              Kelas <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputKelas" 
              name="kelas" 
              required 
              maxlength="20" 
              value="${escapeHtml(item.kelas)}" 
              placeholder="Contoh: XII MIPA 1" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
        </div>

        <div>
          <label for="inputNamaSiswa" class="block text-xs font-bold text-slate-700 mb-1">
            Nama Lengkap Siswa <span class="text-rose-500">*</span>
          </label>
          <input 
            type="text" 
            id="inputNamaSiswa" 
            name="nama_siswa" 
            required 
            maxlength="50" 
            value="${escapeHtml(item.nama_siswa)}" 
            placeholder="Masukkan nama lengkap siswa" 
            class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputEmailSiswa" class="block text-xs font-bold text-slate-700 mb-1">
              Email Siswa <span class="text-rose-500">*</span>
            </label>
            <input 
              type="email" 
              id="inputEmailSiswa" 
              name="email_siswa" 
              required 
              maxlength="50" 
              value="${escapeHtml(item.email_siswa)}" 
              placeholder="siswa@sekolah.sch.id" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
          <div>
            <label for="inputKontakSiswa" class="block text-xs font-bold text-slate-700 mb-1">
              No. Kontak / WA <span class="text-rose-500">*</span>
            </label>
            <input 
              type="tel" 
              id="inputKontakSiswa" 
              name="kontak_siswa" 
              required 
              maxlength="15" 
              value="${escapeHtml(formatPhoneDisplay62(item.kontak_siswa))}" 
              placeholder="+628123456789" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
            <span class="text-[10px] text-slate-400 mt-1 block">Wajib diawali +62 tanpa angka 0 (contoh: +628123456789)</span>
          </div>
        </div>
      `;
    }
  } else if (state.activeTab === 'guru') {
    if (modalIcon) modalIcon.className = 'ph ph-note-pencil';
    if (dynamicFields) {
      dynamicFields.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputNip" class="block text-xs font-bold text-slate-700 mb-1">
              NIP Guru <span class="text-[10px] text-slate-400 font-normal">(Kunci Primer)</span>
            </label>
            <input 
              type="text" 
              id="inputNip" 
              name="nip_guru" 
              readonly 
              value="${escapeHtml(item.nip_guru)}" 
              class="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 outline-none font-mono cursor-not-allowed" 
            />
          </div>
          <div>
            <label for="inputMapel" class="block text-xs font-bold text-slate-700 mb-1">
              Mata Pelajaran <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputMapel" 
              name="mata_pelajaran" 
              required 
              maxlength="50" 
              value="${escapeHtml(item.mata_pelajaran)}" 
              placeholder="Contoh: Bahasa Indonesia" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
        </div>

        <div>
          <label for="inputNamaGuru" class="block text-xs font-bold text-slate-700 mb-1">
            Nama Lengkap Guru & Gelar <span class="text-rose-500">*</span>
          </label>
          <input 
            type="text" 
            id="inputNamaGuru" 
            name="nama_guru" 
            required 
            maxlength="50" 
            value="${escapeHtml(item.nama_guru)}" 
            placeholder="Contoh: Dr. Budi Santoso, M.Pd." 
            class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputEmailGuru" class="block text-xs font-bold text-slate-700 mb-1">
              Email Guru <span class="text-rose-500">*</span>
            </label>
            <input 
              type="email" 
              id="inputEmailGuru" 
              name="email_guru" 
              required 
              maxlength="50" 
              value="${escapeHtml(item.email_guru)}" 
              placeholder="guru@sekolah.sch.id" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
          <div>
            <label for="inputKontakGuru" class="block text-xs font-bold text-slate-700 mb-1">
              No. Kontak / WA <span class="text-rose-500">*</span>
            </label>
            <input 
              type="tel" 
              id="inputKontakGuru" 
              name="kontak_guru" 
              required 
              maxlength="15" 
              value="${escapeHtml(formatPhoneDisplay62(item.kontak_guru))}" 
              placeholder="+628123456789" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
            <span class="text-[10px] text-slate-400 mt-1 block">Wajib diawali +62 tanpa angka 0 (contoh: +628123456789)</span>
          </div>
        </div>
      `;
    }
  } else if (state.activeTab === 'petugas') {
    if (modalIcon) modalIcon.className = 'ph ph-note-pencil';
    if (dynamicFields) {
      dynamicFields.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputIdPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              ID Petugas <span class="text-[10px] text-slate-400 font-normal">(Kunci Primer)</span>
            </label>
            <input 
              type="text" 
              id="inputIdPetugas" 
              name="id_petugas" 
              readonly 
              value="${escapeHtml(item.id_petugas)}" 
              class="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 outline-none font-mono cursor-not-allowed" 
            />
          </div>
          <div>
            <label for="inputNamaPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              Nama Lengkap Petugas <span class="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              id="inputNamaPetugas" 
              name="nama_petugas" 
              required 
              maxlength="50" 
              value="${escapeHtml(item.nama_petugas)}" 
              placeholder="Masukkan nama lengkap petugas" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="inputEmailPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              Email Petugas <span class="text-rose-500">*</span>
            </label>
            <input 
              type="email" 
              id="inputEmailPetugas" 
              name="email_petugas" 
              required 
              maxlength="50" 
              value="${escapeHtml(item.email_petugas)}" 
              placeholder="petugas@cakrawala.id" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10" 
            />
          </div>
          <div>
            <label for="inputKontakPetugas" class="block text-xs font-bold text-slate-700 mb-1">
              No. Kontak / WA <span class="text-rose-500">*</span>
            </label>
            <input 
              type="tel" 
              id="inputKontakPetugas" 
              name="kontak_petugas" 
              required 
              maxlength="15" 
              value="${escapeHtml(formatPhoneDisplay62(item.kontak_petugas))}" 
              placeholder="+628123456789" 
              class="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-navy focus:ring-3 focus:ring-navy/10 font-mono" 
            />
            <span class="text-[10px] text-slate-400 mt-1 block">Wajib diawali +62 tanpa angka 0 (contoh: +628123456789)</span>
          </div>
        </div>
      `;
    }
  }

  // Tampilkan Modal
  const modalEl = DOM.modalAddUser || document.getElementById('modalAddUser');
  const modalContent = DOM.modalAddContent || document.getElementById('modalAddContent');
  if (modalEl) modalEl.classList.remove('hidden');
  requestAnimationFrame(() => {
    if (modalEl) modalEl.classList.remove('opacity-0');
    if (modalContent) modalContent.classList.remove('scale-95');
  });

  // Focus ke input pertama
  setTimeout(() => {
    if (dynamicFields) {
      const inputs = dynamicFields.querySelectorAll('input:not([readonly])');
      if (inputs.length > 0) inputs[0].focus();
    }
  }, 150);
}

// [NOTE: FUNGSI] closeAddModal — Tutup modal form tambah / edit
/**
 * Tutup modal form tambah / edit
 */
export function closeAddModal() {
  const modalEl = DOM.modalAddUser || document.getElementById('modalAddUser');
  const modalContent = DOM.modalAddContent || document.getElementById('modalAddContent');
  const formEl = DOM.formAddUser || document.getElementById('formAddUser');

  if (modalEl) modalEl.classList.add('opacity-0');
  if (modalContent) modalContent.classList.add('scale-95');
  setTimeout(() => {
    if (modalEl) modalEl.classList.add('hidden');
    if (formEl) formEl.reset();
    const inputPass = DOM.inputPassword || document.getElementById('inputPassword');
    const iconTogglePass = DOM.iconToggleModalPassword || document.getElementById('iconToggleModalPassword');
    if (inputPass) inputPass.type = 'password';
    if (iconTogglePass) iconTogglePass.className = 'ph ph-eye';
    state.modalMode = 'add';
    state.editingRecord = null;
  }, 200);
}

// [NOTE: FUNGSI] handleAddUserSubmit — Alur Transaksi Tambah & Edit Pengguna Otomatis (Termasuk Reset Password & Upload Pasfoto)
/**
 * Alur Transaksi Tambah & Edit Pengguna Otomatis (Termasuk Reset Password & Upload Pasfoto)
 */
export async function handleAddUserSubmit(event) {
  event.preventDefault();
  const formError = DOM.modalFormError || document.getElementById('modalFormError');
  const formEl = DOM.formAddUser || document.getElementById('formAddUser');
  if (formError) formError.classList.add('hidden');

  const formData = new FormData(formEl);
  const username = (formData.get('username') || '').trim();
  const password = (formData.get('password') || '').trim();

  // ========================================================
  // VALIDASI NOMOR TELEPON & REGEX
  // ========================================================
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validateAndNormalizePhone(phone, roleName) {
    const trimmed = String(phone || '').trim();
    if (!trimmed || trimmed === '+62') {
      return { error: `Nomor kontak / WhatsApp ${roleName} wajib diisi lengkap.`, normalized: null };
    }
    // Jika masih ada angka 0 setelah kode +62 (misal: +6208...)
    if (trimmed.startsWith('+620')) {
      return {
        error: `Nomor kontak tidak boleh ada angka 0 setelah kode +62. Silakan hapus angka 0 tersebut (contoh yang benar: +628123456789, bukan +6208...).`,
        normalized: null
      };
    }
    // Jika admin menginputkan nomor yang masih diawali angka 0 (misal: 08...)
    if (trimmed.startsWith('0')) {
      return {
        error: `Nomor kontak tidak boleh diawali angka 0. Silakan ganti angka 0 dengan kode negara +62 (contoh yang benar: +628123456789, bukan ${trimmed.slice(0, 4)}...).`,
        normalized: null
      };
    }
    if (!trimmed.startsWith('+62')) {
      return { error: `Nomor kontak / WhatsApp ${roleName} wajib diawali dengan kode +62 (contoh: +628123456789).`, normalized: null };
    }
    const clean = trimmed.replace(/[\s.-]/g, '');
    if (!/^\+628[0-9]{8,11}$/.test(clean)) {
      return {
        error: `Nomor kontak / WhatsApp ${roleName} tidak valid. Nomor seluler Indonesia harus diawali +628 dengan total 10-14 karakter (contoh: +628123456789).`,
        normalized: null
      };
    }
    return { error: null, normalized: clean };
  }

  if (state.modalMode === 'edit') {
    const editingRecord = state.editingRecord;
    if (!editingRecord || !editingRecord.id_user) {
      showModalFormError('Data akun pengguna tidak ditemukan.');
      return;
    }

    if (!username) {
      showModalFormError('Username wajib diisi.');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      showModalFormError('Username harus 3-20 karakter dan hanya boleh berisi huruf, angka, atau underscore (_).');
      return;
    }

    if (password && password.length < 6) {
      showModalFormError('Password baru minimal harus 6 karakter.');
      return;
    }

    let kontakVal = '';

    // Validasi data profil saat edit
    if (state.activeTab === 'siswa') {
      const namaVal = String(formData.get('nama_siswa') || '').trim();
      const kelasVal = String(formData.get('kelas') || '').trim();
      const emailVal = String(formData.get('email_siswa') || '').trim();
      const kontakRaw = String(formData.get('kontak_siswa') || '').trim();

      if (!namaVal || namaVal.length < 2) {
        showModalFormError('Nama siswa wajib diisi minimal 2 karakter.');
        return;
      }
      if (!kelasVal) {
        showModalFormError('Kelas siswa wajib dipilih/diisi.');
        return;
      }
      if (!emailVal || !emailRegex.test(emailVal)) {
        showModalFormError('Email siswa tidak valid (harus mengandung @ dan domain yang sah).');
        return;
      }
      const phoneRes = validateAndNormalizePhone(kontakRaw, 'siswa');
      if (phoneRes.error) {
        showModalFormError(phoneRes.error);
        const inputEl = document.getElementById('inputKontakSiswa');
        if (inputEl) {
          inputEl.focus();
          inputEl.classList.add('ring-2', 'ring-rose-500', 'border-rose-500');
        }
        return;
      }
      kontakVal = phoneRes.normalized;
    } else if (state.activeTab === 'guru') {
      const namaVal = String(formData.get('nama_guru') || '').trim();
      const mapelVal = String(formData.get('mata_pelajaran') || '').trim();
      const emailVal = String(formData.get('email_guru') || '').trim();
      const kontakRaw = String(formData.get('kontak_guru') || '').trim();

      if (!namaVal || namaVal.length < 2) {
        showModalFormError('Nama guru wajib diisi minimal 2 karakter.');
        return;
      }
      if (!mapelVal) {
        showModalFormError('Mata pelajaran guru wajib diisi.');
        return;
      }
      if (!emailVal || !emailRegex.test(emailVal)) {
        showModalFormError('Email guru tidak valid (harus mengandung @ dan domain yang sah).');
        return;
      }
      const phoneRes = validateAndNormalizePhone(kontakRaw, 'guru');
      if (phoneRes.error) {
        showModalFormError(phoneRes.error);
        const inputEl = document.getElementById('inputKontakGuru');
        if (inputEl) {
          inputEl.focus();
          inputEl.classList.add('ring-2', 'ring-rose-500', 'border-rose-500');
        }
        return;
      }
      kontakVal = phoneRes.normalized;
    } else if (state.activeTab === 'petugas') {
      const namaVal = String(formData.get('nama_petugas') || '').trim();
      const emailVal = String(formData.get('email_petugas') || '').trim();
      const kontakRaw = String(formData.get('kontak_petugas') || '').trim();

      if (!namaVal || namaVal.length < 2) {
        showModalFormError('Nama petugas wajib diisi minimal 2 karakter.');
        return;
      }
      if (!emailVal || !emailRegex.test(emailVal)) {
        showModalFormError('Email petugas tidak valid (harus mengandung @ dan domain yang sah).');
        return;
      }
      const phoneRes = validateAndNormalizePhone(kontakRaw, 'petugas');
      if (phoneRes.error) {
        showModalFormError(phoneRes.error);
        const inputEl = document.getElementById('inputKontakPetugas');
        if (inputEl) {
          inputEl.focus();
          inputEl.classList.add('ring-2', 'ring-rose-500', 'border-rose-500');
        }
        return;
      }
      kontakVal = phoneRes.normalized;
    }

    setModalSubmitLoading(true);

    try {
      // 1. Update data_user
      const userUpdatePayload = { username: username };
      if (password) {
        userUpdatePayload.password = password;
      }

      // [NOTE: SUPABASE] TABEL `data_user` — Perbarui data di tabel 'data_user'
      const { error: userError } = await db
        .from('data_user')
        .update(userUpdatePayload)
        .eq('id_user', editingRecord.id_user);

      if (userError) {
        if (userError.code === '23505' || userError.message.includes('unique')) {
          throw new Error(`Username "${username}" sudah digunakan pengguna lain.`);
        }
        throw new Error(userError.message || 'Gagal memperbarui data login pengguna.');
      }

      // 2. Update tabel data_siswa / data_guru / data_petugas (Pertahankan foto_profil yang sudah ada)
      let updateError = null;
      if (state.activeTab === 'siswa') {
        const payload = {
          nama_siswa: String(formData.get('nama_siswa') || '').trim(),
          kelas: String(formData.get('kelas') || '').trim(),
          email_siswa: String(formData.get('email_siswa') || '').trim(),
          kontak_siswa: kontakVal
        };
        if (editingRecord.foto_profil) payload.foto_profil = editingRecord.foto_profil;

        // [NOTE: SUPABASE] TABEL `data_siswa` — Perbarui data di tabel 'data_siswa'
        const { error } = await db
          .from('data_siswa')
          .update(payload)
          .eq('nisn_siswa', editingRecord.nisn_siswa);
        updateError = error;

      } else if (state.activeTab === 'guru') {
        const payload = {
          nama_guru: String(formData.get('nama_guru') || '').trim(),
          mata_pelajaran: String(formData.get('mata_pelajaran') || '').trim(),
          email_guru: String(formData.get('email_guru') || '').trim(),
          kontak_guru: kontakVal
        };
        if (editingRecord.foto_profil) payload.foto_profil = editingRecord.foto_profil;

        // [NOTE: SUPABASE] TABEL `data_guru` — Perbarui data di tabel 'data_guru'
        const { error } = await db
          .from('data_guru')
          .update(payload)
          .eq('nip_guru', editingRecord.nip_guru);
        updateError = error;

      } else if (state.activeTab === 'petugas') {
        const payload = {
          nama_petugas: String(formData.get('nama_petugas') || '').trim(),
          email_petugas: String(formData.get('email_petugas') || '').trim(),
          kontak_petugas: kontakVal
        };

        // [NOTE: SUPABASE] TABEL `data_petugas` — Perbarui data di tabel 'data_petugas'
        const { error } = await db
          .from('data_petugas')
          .update(payload)
          .eq('id_petugas', editingRecord.id_petugas);
        updateError = error;
      }

      if (updateError) {
        throw new Error(updateError.message || 'Gagal memperbarui profil pengguna.');
      }

      setModalSubmitLoading(false);
      closeAddModal();
      showToast(`Data pengguna "${username}" berhasil diperbarui!`, 'success');

      // Refresh data tabel dan metrik KPI
      await loadData(state.activeTab, false);
      refreshAllBadges();
      loadKpiStats().catch(err => console.warn('[ModalUser] Refresh KPI error:', err));

    } catch (err) {
      console.error('[ModalUser] Error saat update user:', err);
      setModalSubmitLoading(false);
      showModalFormError(err.message || 'Terjadi kesalahan sistem saat memperbarui data.');
    }
    return;
  }

  // ========================================================
  // MODE TAMBAH PENGGUNA BARU
  // ========================================================
  const role = state.activeTab;

  const usernameTrim = (username || '').trim();
  if (!usernameTrim) {
    showModalFormError('Username wajib diisi.');
    return;
  }
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(usernameTrim)) {
    showModalFormError('Username harus 3-20 karakter dan hanya boleh berisi huruf, angka, atau underscore (_).');
    return;
  }

  const effectivePassword = (password && password.trim() !== '') ? password.trim() : 'password123';

  if (effectivePassword.length < 6) {
    showModalFormError('Password minimal harus 6 karakter.');
    return;
  }

  // Validasi field spesifik per entitas (Mencegah input kosong/tidak valid - BUG D1)
  let nisnVal = '', nipVal = '', idPetugasVal = '', namaVal = '', emailVal = '', kontakVal = '';

  if (role === 'siswa') {
    nisnVal = String(formData.get('nisn_siswa') || '').trim();
    namaVal = String(formData.get('nama_siswa') || '').trim();
    const kelasVal = String(formData.get('kelas') || '').trim();
    emailVal = String(formData.get('email_siswa') || '').trim();
    const kontakRaw = String(formData.get('kontak_siswa') || '').trim();

    if (!nisnVal) {
      showModalFormError('NISN siswa wajib diisi.');
      return;
    }
    if (!/^\d{10}$/.test(nisnVal)) {
      showModalFormError('NISN siswa harus berupa tepat 10 digit angka (contoh: 0051234567).');
      return;
    }
    if (!namaVal) {
      showModalFormError('Nama lengkap siswa wajib diisi.');
      return;
    }
    if (!kelasVal) {
      showModalFormError('Kelas siswa wajib dipilih/diisi.');
      return;
    }
    if (!emailVal || !emailRegex.test(emailVal)) {
      showModalFormError('Email siswa tidak valid (harus mengandung @ dan domain yang sah).');
      return;
    }
    const phoneRes = validateAndNormalizePhone(kontakRaw, 'siswa');
    if (phoneRes.error) {
      showModalFormError(phoneRes.error);
      const inputEl = document.getElementById('inputKontakSiswa');
      if (inputEl) {
        inputEl.focus();
        inputEl.classList.add('ring-2', 'ring-rose-500', 'border-rose-500');
      }
      return;
    }
    kontakVal = phoneRes.normalized;
  } else if (role === 'guru') {
    nipVal = String(formData.get('nip_guru') || '').trim();
    namaVal = String(formData.get('nama_guru') || '').trim();
    const mapelVal = String(formData.get('mata_pelajaran') || '').trim();
    emailVal = String(formData.get('email_guru') || '').trim();
    const kontakRaw = String(formData.get('kontak_guru') || '').trim();

    if (!nipVal) {
      showModalFormError('NIP guru wajib diisi.');
      return;
    }
    if (!/^\d{8,20}$/.test(nipVal)) {
      showModalFormError('NIP guru harus berupa 8-20 digit angka.');
      return;
    }
    if (!namaVal || namaVal.length < 2) {
      showModalFormError('Nama lengkap guru wajib diisi minimal 2 karakter.');
      return;
    }
    if (!mapelVal) {
      showModalFormError('Mata pelajaran guru wajib diisi.');
      return;
    }
    if (!emailVal || !emailRegex.test(emailVal)) {
      showModalFormError('Email guru tidak valid (harus mengandung @ dan domain yang sah).');
      return;
    }
    const phoneRes = validateAndNormalizePhone(kontakRaw, 'guru');
    if (phoneRes.error) {
      showModalFormError(phoneRes.error);
      const inputEl = document.getElementById('inputKontakGuru');
      if (inputEl) {
        inputEl.focus();
        inputEl.classList.add('ring-2', 'ring-rose-500', 'border-rose-500');
      }
      return;
    }
    kontakVal = phoneRes.normalized;
  } else if (role === 'petugas') {
    idPetugasVal = String(formData.get('id_petugas') || '').trim();
    namaVal = String(formData.get('nama_petugas') || '').trim();
    emailVal = String(formData.get('email_petugas') || '').trim();
    const kontakRaw = String(formData.get('kontak_petugas') || '').trim();

    if (!idPetugasVal) {
      showModalFormError('ID Petugas wajib diisi.');
      return;
    }
    if (!/^[A-Za-z0-9_-]{3,20}$/.test(idPetugasVal)) {
      showModalFormError('ID Petugas harus 3-20 karakter alfanumerik (contoh: PTG001).');
      return;
    }
    if (!namaVal || namaVal.length < 2) {
      showModalFormError('Nama petugas wajib diisi minimal 2 karakter.');
      return;
    }
    if (!emailVal || !emailRegex.test(emailVal)) {
      showModalFormError('Email petugas tidak valid (harus mengandung @ dan domain yang sah).');
      return;
    }
    const phoneRes = validateAndNormalizePhone(kontakRaw, 'petugas');
    if (phoneRes.error) {
      showModalFormError(phoneRes.error);
      const inputEl = document.getElementById('inputKontakPetugas');
      if (inputEl) {
        inputEl.focus();
        inputEl.classList.add('ring-2', 'ring-rose-500', 'border-rose-500');
      }
      return;
    }
    kontakVal = phoneRes.normalized;
  }

  setModalSubmitLoading(true);

  try {
    const idUser = generateUserId();

    const roleDb = role === 'siswa' ? 'Siswa' : role === 'guru' ? 'Guru' : 'Petugas';

    // 1. Insert data_user dengan sandi default / custom
    // [NOTE: SUPABASE] TABEL `data_user` — Simpan data baru ke tabel 'data_user'
    const { error: userError } = await db
      .from('data_user')
      .insert([
        {
          id_user: idUser,
          username: username,
          password: effectivePassword,
          role: roleDb
        }
      ]);

    if (userError) {
      if (userError.code === '23505' || userError.message.includes('unique')) {
        throw new Error(`Username "${username}" sudah digunakan. Silakan gunakan username lain.`);
      }
      throw new Error(userError.message || 'Gagal mendaftarkan akun login pengguna.');
    }

    // 2. Insert entitas profil spesifik (foto_profil null, default WhatsApp avatar)
    let profileError = null;

    if (role === 'siswa') {
      const payload = {
        nisn_siswa: nisnVal,
        nama_siswa: namaVal,
        kelas: formData.get('kelas'),
        email_siswa: emailVal,
        kontak_siswa: kontakVal,
        foto_profil: null,
        id_user: idUser
      };

      // [NOTE: SUPABASE] TABEL `data_siswa` — Simpan data baru ke tabel 'data_siswa'
      const { error } = await db.from('data_siswa').insert([payload]);
      profileError = error;

    } else if (role === 'guru') {
      const payload = {
        nip_guru: nipVal,
        nama_guru: namaVal,
        mata_pelajaran: formData.get('mata_pelajaran'),
        email_guru: emailVal,
        kontak_guru: kontakVal,
        foto_profil: null,
        id_user: idUser
      };

      // [NOTE: SUPABASE] TABEL `data_guru` — Simpan data baru ke tabel 'data_guru'
      const { error } = await db.from('data_guru').insert([payload]);
      profileError = error;

    } else if (role === 'petugas') {
      const payload = {
        id_petugas: idPetugasVal,
        nama_petugas: namaVal,
        email_petugas: emailVal,
        kontak_petugas: kontakVal,
        id_user: idUser
      };

      // [NOTE: SUPABASE] TABEL `data_petugas` — Simpan data baru ke tabel 'data_petugas'
      const { error } = await db.from('data_petugas').insert([payload]);
      profileError = error;
    }

    // Rollback akun data_user jika insert profil gagal
    if (profileError) {
      console.warn('[ModalUser] Kompensasi rollback akun data_user...', idUser);
      // [NOTE: SUPABASE] TABEL `data_user` — Hapus data di tabel 'data_user'
      await db.from('data_user').delete().eq('id_user', idUser);

      if (profileError.code === '23505' || profileError.message.includes('unique') || profileError.message.includes('primary')) {
        throw new Error('Nomor induk / ID entitas sudah terdaftar di sistem.');
      }
      throw new Error(profileError.message || 'Gagal menyimpan profil pengguna.');
    }

    setModalSubmitLoading(false);
    closeAddModal();
    showToast(`Berhasil menambahkan akun ${role} baru: ${username}`, 'success');

    // Refresh data tabel & kartu metrik
    await loadData(state.activeTab, false);
    refreshAllBadges();
    loadKpiStats().catch(err => console.warn('[ModalUser] Refresh KPI error:', err));

  } catch (err) {
    console.error('[ModalUser] Error proses simpan user:', err);
    setModalSubmitLoading(false);
    showModalFormError(err.message || 'Terjadi kesalahan sistem saat memproses data.');
  }
}

// [NOTE: FUNGSI] setupModalUserListeners — Pasang seluruh event listener untuk Modal User
/**
 * Pasang seluruh event listener untuk Modal User
 */
export function setupModalUserListeners() {
  if (modalListenersAttached) return;
  modalListenersAttached = true;

  // Tombol buka modal add
  document.querySelectorAll('.btn-open-add-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      const tabAttr = btn.dataset.tab;
      if (tabAttr && ['siswa', 'guru', 'petugas'].includes(tabAttr)) {
        state.activeTab = tabAttr;
      }
      openAddModal();
    });
  });

  const btnCancel = DOM.btnCancelAddModal || document.getElementById('btnCancelAddModal');
  const btnClose = DOM.btnCloseAddModal || document.getElementById('btnCloseAddModal');
  const formEl = DOM.formAddUser || document.getElementById('formAddUser');
  const modalEl = DOM.modalAddUser || document.getElementById('modalAddUser');
  const btnTogglePass = DOM.btnToggleModalPassword || document.getElementById('btnToggleModalPassword');
  const inputPass = DOM.inputPassword || document.getElementById('inputPassword');
  const iconTogglePass = DOM.iconToggleModalPassword || document.getElementById('iconToggleModalPassword');

  if (btnCancel) btnCancel.addEventListener('click', closeAddModal);
  if (btnClose) btnClose.addEventListener('click', closeAddModal);
  if (formEl) formEl.addEventListener('submit', handleAddUserSubmit);

  if (modalEl) {
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) closeAddModal();
    });
  }

  // Toggle Visibility Password
  if (btnTogglePass && inputPass && iconTogglePass) {
    btnTogglePass.addEventListener('click', () => {
      const isPassword = inputPass.type === 'password';
      inputPass.type = isPassword ? 'text' : 'password';
      iconTogglePass.className = isPassword ? 'ph ph-eye-slash' : 'ph ph-eye';
      btnTogglePass.setAttribute('aria-label', isPassword ? 'Sembunyikan password' : 'Tampilkan password');
    });
  }

  // Restriksi input nomor kontak / WA (hanya simbol + dan angka; tidak memodifikasi 0 otomatis saat mengetik)
  if (modalEl) {
    modalEl.addEventListener('input', (e) => {
      const target = e.target;
      if (target && (target.type === 'tel' || (target.name && target.name.startsWith('kontak_')))) {
        // Hapus penanda error visual jika ada
        target.classList.remove('ring-2', 'ring-rose-500', 'border-rose-500');

        let val = target.value;
        // Hanya izinkan angka dan simbol plus
        val = val.replace(/[^\d+]/g, '');
        // Pastikan simbol plus hanya bisa di awal string
        if (val.indexOf('+') > 0) {
          val = (val[0] === '+' ? '+' : '') + val.replace(/\+/g, '');
        }
        if (val.length > 15) {
          val = val.slice(0, 15);
        }
        if (target.value !== val) {
          target.value = val;
        }
      }
    });

    // Pastikan saat kursor masuk ke input kontak yang kosong, nilai default +62 langsung muncul
    modalEl.addEventListener('focusin', (e) => {
      const target = e.target;
      if (target && (target.type === 'tel' || (target.name && target.name.startsWith('kontak_')))) {
        if (!target.value || target.value.trim() === '') {
          target.value = '+62';
        }
      }
    });
  }
}

// [NOTE: FUNGSI] initModalUser — Inisialisasi Modul Modal User
/**
 * Inisialisasi Modul Modal User
 */
export function initModalUser() {
  setupModalUserListeners();
}

// Interoperabilitas global
if (typeof window !== 'undefined') {
  window.openAddModal = openAddModal;
  window.openEditModal = openEditModal;
  window.closeAddModal = closeAddModal;
  window.handleAddUserSubmit = handleAddUserSubmit;
}
