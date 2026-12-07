// [NOTE: FILE] SISWA-GURU | Tab Profil — Kartu Anggota Digital QR, Kompres & Upload Foto, Edit Email/WA, dan Ganti Kata Sandi Mandiri
// [NOTE: CARI] #siswa-guru #profil #kartu-anggota #foto #ganti-sandi #password #logout #supabase
/**
 * CAKRAWALA Digital Library - Modul Profil Pengguna & Logout
 * File: public/siswa-guru/modules/4-profil/profilUser.js
 * 
 * Tanggung Jawab:
 * - Mengambil data profil pengguna yang sedang login dari sesi auth & Supabase
 * - Merender data identitas (Nama, NISN/NIP, Role) dan ringkasan aktivitas (total riwayat, sisa kuota) ke tab-profil.html
 * - Merender Kartu Anggota Digital Luxury Style dengan QR Code dinamis via QRCode.js
 * - Formulir pembaruan kontak (email, WhatsApp) & kompresi foto avatar (<50KB)
 * - Menangani logika logout aman via auth.js dan modal konfirmasi (#modalLogout)
 */

import { db } from '../../../assets/js/supabaseClient.js';
import { state } from '../core/state.js';
import { showToast, escapeHtml, normalizePhoneNumber } from '../../../assets/js/sharedUtils.js';
import { getCurrentUser, clearSession, updateMemberProfileDisplay } from '../../../assets/js/auth.js';

let tempPhotoBase64 = null;
let isProfileModuleSetup = false;

// [NOTE: FUNGSI] getTempPhotoBase64 — Mengambil data foto profil sementara (Base64) sebelum tombol simpan diklik
export function getTempPhotoBase64() {
  return tempPhotoBase64;
}

// [NOTE: FUNGSI] setTempPhotoBase64 — Menyimpan data foto profil sementara (Base64) hasil kompresi gambar
export function setTempPhotoBase64(val) {
  tempPhotoBase64 = val;
}

// [NOTE: FUNGSI] compressImage — Kompres gambar client-side (<50KB WebP/JPEG) sebelum diunggah
/**
 * Kompres gambar client-side (<50KB WebP/JPEG) sebelum diunggah
 * @param {File} file 
 * @param {number} [maxWidth=360] 
 * @param {number} [maxHeight=360] 
 * @param {number} [quality=0.85] 
 * @returns {Promise<string>} Base64 data URL
 */
export function compressImage(file, maxWidth = 360, maxHeight = 360, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl || dataUrl.indexOf('data:image/webp') !== 0) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Gagal memproses file gambar.'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

// [NOTE: FUNGSI] loadUserProfile — Mengambil dan menyinkronkan data profil pengguna yang sedang login
/**
 * Mengambil dan menyinkronkan data profil pengguna yang sedang login
 * @returns {Promise<object|null>}
 */
export async function loadUserProfile() {
  const user = getCurrentUser();
  if (!user) {
    console.warn('[4-profil] Pengguna tidak ditemukan dalam sesi.');
    return null;
  }

  const role = (user.role || '').trim().toLowerCase();
  state.currentUser = user;
  state.memberType = role;

  if (db && user.id_user) {
    try {
      if (role === 'guru') {
        // [NOTE: SUPABASE] TABEL `data_guru` — Baca data dari tabel 'data_guru'
        const { data: guruData, error } = await db
          .from('data_guru')
          .select('*')
          .eq('id_user', user.id_user)
          .maybeSingle();

        if (!error && guruData) {
          state.memberProfile = guruData;
          state.memberId = guruData.nip_guru;
        }
      } else {
        // [NOTE: SUPABASE] TABEL `data_siswa` — Baca data dari tabel 'data_siswa'
        const { data: siswaData, error } = await db
          .from('data_siswa')
          .select('*')
          .eq('id_user', user.id_user)
          .maybeSingle();

        if (!error && siswaData) {
          state.memberProfile = siswaData;
          state.memberId = siswaData.nisn_siswa;
        }
      }
    } catch (err) {
      console.error('[4-profil] Gagal fetch profil dari database:', err);
    }
  }

  // Sinkronkan tampilan nama & avatar di sidebar
  updateMemberProfileDisplay(state);
  renderProfil();

  return state.memberProfile;
}

// [NOTE: FUNGSI] renderKartuAnggota — Merender visual Kartu Anggota Digital ke dalam tab-profil
/**
 * Merender visual Kartu Anggota Digital ke dalam tab-profil
 */
export function renderKartuAnggota(profile, isGuru, foto) {
  const nama = isGuru ? (profile.nama_guru || 'Guru Pengajar') : (profile.nama_siswa || 'Siswa Cakrawala');
  const nomorId = isGuru ? (profile.nip_guru || state.memberId) : (profile.nisn_siswa || state.memberId);
  const detail = isGuru ? (profile.mata_pelajaran || 'Pengajar') : `Kelas ${profile.kelas || '-'}`;

  const cardNamaEl = document.getElementById('cardMemberNama');
  const cardIdEl = document.getElementById('cardMemberId');
  const cardDetailEl = document.getElementById('cardMemberDetail');
  const cardRoleEl = document.getElementById('cardMemberRole');
  const cardIdLabel = document.getElementById('cardMemberIdLabel');
  const cardAvatarEl = document.getElementById('cardMemberAvatar');

  if (cardNamaEl) cardNamaEl.textContent = nama;
  if (cardIdEl) cardIdEl.textContent = nomorId || '00000000';
  if (cardDetailEl) cardDetailEl.textContent = detail;
  if (cardRoleEl) cardRoleEl.textContent = isGuru ? 'GURU PENGAJAR' : 'SISWA PERPUSTAKAAN';
  if (cardIdLabel) cardIdLabel.textContent = isGuru ? 'NIP' : 'NISN';

  if (cardAvatarEl) {
    if (foto) {
      cardAvatarEl.innerHTML = `<img src="${escapeHtml(foto)}" class="h-full w-full object-cover rounded-2xl" alt="${escapeHtml(nama)}" />`;
      cardAvatarEl.className = 'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-white shadow-md border-2 border-white/40 overflow-hidden';
    } else {
      cardAvatarEl.innerHTML = `<i class="ph-fill ph-user text-3xl text-white"></i>`;
      cardAvatarEl.className = 'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-white shadow-md border-2 border-white/40 overflow-hidden';
    }
  }

  // Render QR Code Kartu Anggota Digital
  const qrContainer = document.getElementById('cardMemberQrContainer');
  if (qrContainer && window.QRCode) {
    qrContainer.innerHTML = '';
    new window.QRCode(qrContainer, {
      text: String(nomorId || 'CAKRAWALA'),
      width: 90,
      height: 90,
      colorDark: '#000C4F',
      colorLight: '#ffffff',
      correctLevel: window.QRCode.CorrectLevel.M
    });
  }
}

// [NOTE: FUNGSI] renderFormProfil — Mengisi nilai input form pengaturan profil
/**
 * Mengisi nilai input form pengaturan profil
 */
export function renderFormProfil(profile, isGuru, foto) {
  const nama = isGuru ? (profile.nama_guru || 'Guru Pengajar') : (profile.nama_siswa || 'Siswa Cakrawala');
  const nomorId = isGuru ? (profile.nip_guru || state.memberId) : (profile.nisn_siswa || state.memberId);
  const email = isGuru ? (profile.email_guru || '') : (profile.email_siswa || '');
  const kontak = isGuru ? (profile.kontak_guru || '') : (profile.kontak_siswa || '');
  const detail = isGuru ? (profile.mata_pelajaran || 'Pengajar') : (profile.kelas || '-');

  // Pratinjau Avatar Form
  const previewAvatarEl = document.getElementById('profileAvatarPreview');
  const btnRemovePhoto = document.getElementById('btnRemoveProfilePhoto');

  if (previewAvatarEl) {
    if (foto) {
      previewAvatarEl.innerHTML = `<img src="${escapeHtml(foto)}" class="h-full w-full object-cover rounded-2xl" alt="Foto Profil" />`;
      if (btnRemovePhoto) btnRemovePhoto.classList.remove('hidden');
    } else {
      previewAvatarEl.innerHTML = `<i class="ph-fill ph-user text-4xl text-slate-400"></i>`;
      previewAvatarEl.className = 'flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200 text-slate-400 shadow-md overflow-hidden border-2 border-white';
      if (btnRemovePhoto) btnRemovePhoto.classList.add('hidden');
    }
  }

  // Isi Form Input
  const inputNama = document.getElementById('inputProfileNama');
  const inputId = document.getElementById('inputProfileId');
  const inputDetail = document.getElementById('inputProfileDetail');
  const inputEmail = document.getElementById('inputProfileEmail');
  const inputKontak = document.getElementById('inputProfileKontak');
  const labelId = document.getElementById('labelProfileId');
  const labelDetail = document.getElementById('labelProfileDetail');

  if (inputNama) inputNama.value = nama;
  if (inputId) inputId.value = nomorId || '';
  if (inputDetail) inputDetail.value = isGuru ? detail : `Kelas ${detail}`;
  if (inputEmail) inputEmail.value = email;
  if (inputKontak) inputKontak.value = kontak;

  if (labelId) labelId.textContent = isGuru ? 'Nomor Identitas Pegawai (NIP)' : 'Nomor Induk Siswa Nasional (NISN)';
  if (labelDetail) labelDetail.textContent = isGuru ? 'Mata Pelajaran Diampu' : 'Kelas Terdaftar';
}

// [NOTE: FUNGSI] renderProfil — Merender seluruh tampilan tab profil: Kartu Digital, Form Input, dan Ringkasan Aktivitas
/**
 * Merender seluruh tampilan tab profil: Kartu Digital, Form Input, dan Ringkasan Aktivitas
 */
export function renderProfil() {
  const profile = state.memberProfile || {};
  const isGuru = state.memberType === 'guru';
  const foto = (tempPhotoBase64 !== null) ? tempPhotoBase64 : (profile.foto_profil || '');

  renderKartuAnggota(profile, isGuru, foto);
  renderFormProfil(profile, isGuru, foto);
}

// [NOTE: FUNGSI] handleLogout — Menangani logout pengguna secara terpusat (membuka modal konfirmasi logout)
/**
 * Menangani logout pengguna secara terpusat (membuka modal konfirmasi logout)
 */
export function handleLogout() {
  const btnLogout = document.getElementById('btnLogout');
  if (btnLogout) {
    btnLogout.click();
    return;
  }

  const modal = document.getElementById('modalLogout');
  const content = document.getElementById('modalLogoutContent');
  if (modal && content) {
    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      modal.classList.remove('opacity-0');
      content.classList.remove('scale-95');
      content.classList.add('scale-100');
    });
  } else {
    clearSession();
    window.location.replace('/login.html');
  }
}

// [NOTE: FUNGSI] setupProfileModule — Setup seluruh event listener formulir profil dan modal logout
/**
 * Setup seluruh event listener formulir profil dan modal logout
 */
export function setupProfileModule() {
  if (isProfileModuleSetup) return;
  isProfileModuleSetup = true;

  // 1. Upload & Kompresi Foto Profil
  const inputPhoto = document.getElementById('inputProfilePhoto');
  const btnRemovePhoto = document.getElementById('btnRemoveProfilePhoto');
  const formProfile = document.getElementById('formMemberProfile');
  const btnSave = document.getElementById('btnSaveProfile');
  const iconSave = document.getElementById('iconSaveProfile');
  const textSave = document.getElementById('textSaveProfile');

  if (inputPhoto) {
    inputPhoto.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;

      if (!file.type.match(/^image\/(jpeg|png|webp)$/i)) {
        showToast('Format gambar harus JPG, PNG, atau WebP.', 'warning');
        return;
      }

      if (file.size > 2 * 1024 * 1024) {
        showToast('Ukuran berkas maksimal 2MB.', 'warning');
        return;
      }

      try {
        tempPhotoBase64 = await compressImage(file, 360, 360, 0.85);
        renderProfil();

        // Perbarui pratinjau avatar sidebar juga
        const sidebarAvatar = document.getElementById('memberAvatarInitials');
        if (sidebarAvatar && tempPhotoBase64) {
          sidebarAvatar.innerHTML = `<img src="${tempPhotoBase64}" class="h-full w-full object-cover rounded-full" alt="Foto Profil" />`;
          sidebarAvatar.className = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 shadow-xs overflow-hidden border border-slate-200/60';
        }

        showToast('Foto profil dipilih! Klik "Simpan Perubahan Profil" untuk menerapkan.', 'info');
      } catch (err) {
        console.error('Error memproses gambar:', err);
        showToast('Gagal memproses gambar: ' + err.message, 'error');
      }
    });
  }

  // 2. Hapus Foto Profil
  if (btnRemovePhoto) {
    btnRemovePhoto.addEventListener('click', () => {
      tempPhotoBase64 = '';
      renderProfil();

      const sidebarAvatar = document.getElementById('memberAvatarInitials');
      if (sidebarAvatar) {
        sidebarAvatar.innerHTML = '<i class="ph-fill ph-user text-2xl text-slate-400"></i>';
        sidebarAvatar.className = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-400 shadow-xs overflow-hidden border border-slate-200/80';
      }

      showToast('Foto profil dihapus dari pratinjau. Klik "Simpan Perubahan Profil" untuk menerapkan.', 'info');
    });
  }

  // 3. Simpan Perubahan Profil ke Supabase
  if (formProfile) {
    formProfile.addEventListener('submit', async (e) => {
      e.preventDefault();

      const inputEmail = document.getElementById('inputProfileEmail');
      const inputKontak = document.getElementById('inputProfileKontak');

      const newEmail = inputEmail ? inputEmail.value.trim() : '';
      const newKontak = inputKontak ? inputKontak.value.trim() : '';

      if (!newEmail) {
        showToast('Email wajib diisi.', 'warning');
        if (inputEmail) inputEmail.focus();
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(newEmail)) {
        showToast('Format alamat email tidak valid (contoh: user@domain.com).', 'warning');
        if (inputEmail) inputEmail.focus();
        return;
      }

      if (!newKontak) {
        showToast('Nomor kontak/WhatsApp wajib diisi.', 'warning');
        if (inputKontak) inputKontak.focus();
        return;
      }

      const normalizedKontak = normalizePhoneNumber(newKontak);
      if (!normalizedKontak) {
        showToast('Format nomor kontak tidak valid. Masukkan nomor HP aktif yang sah (contoh: +628123456789 atau 08123456789).', 'warning');
        if (inputKontak) inputKontak.focus();
        return;
      }

      let newPhoto = state.memberProfile?.foto_profil || null;
      if (tempPhotoBase64 !== null) {
        newPhoto = tempPhotoBase64.length > 0 ? tempPhotoBase64 : null;
      }

      if (btnSave) btnSave.disabled = true;
      if (iconSave) iconSave.className = 'ph ph-circle-notch animate-spin text-base';
      if (textSave) textSave.textContent = 'Menyimpan...';

      try {
        const isGuru = state.memberType === 'guru';

        if (db) {
          if (isGuru) {
            const updatePayload = {
              email_guru: newEmail,
              kontak_guru: normalizedKontak,
              foto_profil: newPhoto
            };

            const query = (state.memberProfile && state.memberProfile.id_user)
              ? db.from('data_guru').update(updatePayload).eq('id_user', state.memberProfile.id_user)
              : db.from('data_guru').update(updatePayload).eq('nip_guru', state.memberProfile?.nip_guru || state.memberId);

            const { error } = await query;
            if (error) throw error;
          } else {
            const updatePayload = {
              email_siswa: newEmail,
              kontak_siswa: normalizedKontak,
              foto_profil: newPhoto
            };

            const query = (state.memberProfile && state.memberProfile.id_user)
              ? db.from('data_siswa').update(updatePayload).eq('id_user', state.memberProfile.id_user)
              : db.from('data_siswa').update(updatePayload).eq('nisn_siswa', state.memberProfile?.nisn_siswa || state.memberId);

            const { error } = await query;
            if (error) throw error;
          }
        }

        // Update State Lokal
        if (!state.memberProfile) state.memberProfile = {};
        if (isGuru) {
          state.memberProfile.email_guru = newEmail;
          state.memberProfile.kontak_guru = normalizedKontak;
          state.memberProfile.foto_profil = newPhoto;
        } else {
          state.memberProfile.email_siswa = newEmail;
          state.memberProfile.kontak_siswa = normalizedKontak;
          state.memberProfile.foto_profil = newPhoto;
        }

        // Simpan ke SessionStorage & LocalStorage agar sesi tetap konsisten lintas tab
        try {
          const rawSession = sessionStorage.getItem('cakrawala_user') || localStorage.getItem('cakrawala_user');
          if (rawSession) {
            const parsed = JSON.parse(rawSession);
            parsed.email = newEmail;
            parsed.kontak = normalizedKontak;
            parsed.foto_profil = newPhoto;
            const serialized = JSON.stringify(parsed);
            sessionStorage.setItem('cakrawala_user', serialized);
            localStorage.setItem('cakrawala_user', serialized);
          }
        } catch (_) { }

        tempPhotoBase64 = null;
        renderProfil();
        updateMemberProfileDisplay(state);

        showToast('Profil dan foto berhasil diperbarui!', 'success');
      } catch (err) {
        console.error('Gagal menyimpan profil:', err);
        showToast('Gagal menyimpan perubahan: ' + (err.message || 'Error Supabase'), 'error');
      } finally {
        if (btnSave) btnSave.disabled = false;
        if (iconSave) iconSave.className = 'ph ph-floppy-disk text-base';
        if (textSave) textSave.textContent = 'Simpan Perubahan Profil';
      }
    });
  }

  // 4. Inisialisasi Formulir Ganti Kata Sandi Mandiri
  setupChangePasswordForm();
}

// [NOTE: FUNGSI] setupChangePasswordForm — Setup formulir ganti kata sandi mandiri (validasi, toggle visibilitas, dan update Supabase)
/**
 * Setup formulir ganti kata sandi mandiri (validasi, toggle visibilitas, dan update Supabase)
 */
function setupChangePasswordForm() {
  const formChangePass = document.getElementById('formChangePassword');
  if (!formChangePass) return;

  const inputCurrentPass = document.getElementById('inputCurrentPassword');
  const inputNewPass = document.getElementById('inputNewPassword');
  const inputConfirmPass = document.getElementById('inputConfirmPassword');
  const alertEl = document.getElementById('alertPasswordMessage');
  const btnSubmit = document.getElementById('btnChangePassword');
  const iconSubmit = document.getElementById('iconChangePassword');
  const textSubmit = document.getElementById('textChangePassword');

  // Toggle visibilitas password
  const setupToggle = (btnId, inputId, iconId) => {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    const icon = document.getElementById(iconId);
    if (!btn || !input || !icon) return;

    btn.addEventListener('click', () => {
      const isPass = input.type === 'password';
      input.type = isPass ? 'text' : 'password';
      icon.className = isPass ? 'ph ph-eye-slash text-base' : 'ph ph-eye text-base';
      btn.setAttribute('aria-label', isPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    });
  };

  setupToggle('btnToggleCurrentPass', 'inputCurrentPassword', 'iconToggleCurrentPass');
  setupToggle('btnToggleNewPass', 'inputNewPassword', 'iconToggleNewPass');
  setupToggle('btnToggleConfirmPass', 'inputConfirmPassword', 'iconToggleConfirmPass');

  const showPasswordAlert = (msg, type = 'error') => {
    if (!alertEl) return;
    if (!msg) {
      alertEl.classList.add('hidden');
      alertEl.textContent = '';
      return;
    }
    alertEl.classList.remove('hidden', 'bg-rose-50', 'text-rose-700', 'border-rose-200', 'border-rose-200/80', 'bg-emerald-50', 'text-emerald-700', 'border-emerald-200', 'border-emerald-200/80');
    if (type === 'success') {
      alertEl.classList.add('bg-emerald-50', 'text-emerald-700', 'border', 'border-emerald-200/80');
      alertEl.innerHTML = `<i class="ph ph-check-circle text-base text-emerald-600 shrink-0"></i><span>${escapeHtml(msg)}</span>`;
    } else {
      alertEl.classList.add('bg-rose-50', 'text-rose-700', 'border', 'border-rose-200/80');
      alertEl.innerHTML = `<i class="ph ph-warning-circle text-base text-rose-600 shrink-0"></i><span>${escapeHtml(msg)}</span>`;
    }
  };

  // Bersihkan pesan error otomatis saat pengguna mulai mengetik ulang
  [inputCurrentPass, inputNewPass, inputConfirmPass].forEach((el) => {
    if (el) el.addEventListener('input', () => showPasswordAlert(''));
  });

  formChangePass.addEventListener('submit', async (e) => {
    e.preventDefault();
    showPasswordAlert('');

    const currentPass = inputCurrentPass ? inputCurrentPass.value.trim() : '';
    const newPass = inputNewPass ? inputNewPass.value.trim() : '';
    const confirmPass = inputConfirmPass ? inputConfirmPass.value.trim() : '';

    // 1. Validasi Kelengkapan Input
    if (!currentPass || !newPass || !confirmPass) {
      showPasswordAlert('Semua kolom kata sandi wajib diisi.', 'error');
      return;
    }

    // 2. Validasi Panjang Karakter (Min. 8 karakter)
    if (newPass.length < 8) {
      showPasswordAlert(`Kata sandi baru minimal harus 8 karakter (saat ini baru ${newPass.length} karakter).`, 'error');
      if (inputNewPass) inputNewPass.focus();
      return;
    }

    // 3. Validasi Kompleksitas Karakter (Wajib kombinasi huruf dan angka)
    const hasLetter = /[A-Za-z]/.test(newPass);
    const hasNumber = /\d/.test(newPass);
    if (!hasLetter || !hasNumber) {
      showPasswordAlert('Kata sandi baru wajib kombinasi huruf dan angka (contoh: rahasia123).', 'error');
      if (inputNewPass) inputNewPass.focus();
      return;
    }

    // 4. Validasi Anti-Duplikasi (Tidak boleh sama dengan kata sandi saat ini)
    if (newPass === currentPass) {
      showPasswordAlert('Kata sandi baru tidak boleh sama dengan kata sandi saat ini.', 'error');
      if (inputNewPass) inputNewPass.focus();
      return;
    }

    // 5. Validasi Kecocokan Konfirmasi Sandi
    if (newPass !== confirmPass) {
      showPasswordAlert('Konfirmasi kata sandi baru tidak cocok.', 'error');
      if (inputConfirmPass) inputConfirmPass.focus();
      return;
    }

    // State Loading Button
    if (btnSubmit) btnSubmit.disabled = true;
    if (iconSubmit) iconSubmit.className = 'ph ph-circle-notch animate-spin text-base';
    if (textSubmit) textSubmit.textContent = 'Memverifikasi...';

    try {
      if (!db) {
        throw new Error('Koneksi Supabase client belum siap.');
      }

      // Panggil fungsi RPC ubah_password_mandiri secara atomik (identitas diambil ketat dari token sesi server)
      // [NOTE: SUPABASE] RPC `ubah_password_mandiri()` — Panggil fungsi server PostgreSQL
      const { data: isSuccess, error: rpcErr } = await db.rpc('ubah_password_mandiri', {
        p_password_lama: currentPass,
        p_password_baru: newPass
      });

      if (rpcErr) {
        const msg = rpcErr.message || '';
        if (msg.includes('Kata sandi saat ini salah')) {
          showPasswordAlert('Kata sandi saat ini salah. Pastikan Anda memasukkan kata sandi yang benar.', 'error');
          if (inputCurrentPass) inputCurrentPass.focus();
          return;
        }
        if (msg.includes('tidak boleh sama')) {
          showPasswordAlert('Kata sandi baru tidak boleh sama dengan kata sandi saat ini.', 'error');
          if (inputNewPass) inputNewPass.focus();
          return;
        }
        throw rpcErr;
      }

      if (!isSuccess) {
        throw new Error('Gagal memperbarui kata sandi di server database.');
      }

      // Reset Formulir & Beri Notifikasi Sukses
      formChangePass.reset();
      showPasswordAlert('Kata sandi berhasil diperbarui! Silakan gunakan kata sandi baru untuk login berikutnya.', 'success');
      showToast('Kata sandi berhasil diperbarui!', 'success');
    } catch (err) {
      console.error('[profilUser] Gagal memperbarui kata sandi:', err);
      showPasswordAlert('Gagal memperbarui kata sandi: ' + (err.message || 'Terjadi kesalahan sistem.'), 'error');
    } finally {
      if (btnSubmit) btnSubmit.disabled = false;
      if (iconSubmit) iconSubmit.className = 'ph ph-key-return text-base';
      if (textSubmit) textSubmit.textContent = 'Perbarui Kata Sandi';
    }
  });
}
