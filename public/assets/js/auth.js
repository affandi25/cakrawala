// [NOTE: FILE] GLOBAL | Sistem Login, Sesi Token, Penjaga Halaman (Route Guard), Profil Header, dan Logout
// [NOTE: CARI] #login #auth #sesi #token #guard #logout #keamanan #profil #supabase
/**
 * CAKRAWALA Digital Library - Centralized Authentication & Session Management
 * File: public/assets/js/auth.js
 * 
 * Satu file terpusat untuk mengelola seluruh siklus autentikasi:
 * 1. Login Form & Kredensial Multi-Identitas (halaman login.html)
 * 2. Proteksi Sesi & Profil Anggota (Siswa & Guru di siswa-guru/dashboard.html)
 * 3. Proteksi Sesi & Profil Petugas (Petugas di petugas/dashboard.html)
 * 4. Proteksi Sesi & Profil Admin (Admin di admin/dashboard.html)
 * 5. Pengendali Logout Universal
 */

import { db, SESSION_TOKEN_KEY, getStoredToken, revokeServerSession } from './supabaseClient.js';

/* ==========================================================================
   1. UTILITY SESI & STORAGE
   ========================================================================== */

// [NOTE: DATA] ROLE_HOME — Peta halaman dashboard tujuan untuk setiap role (siswa, guru, petugas, admin)
/**
 * Rute dashboard utama (home) untuk masing-masing role.
 * Dipakai untuk mengarahkan pengguna ke halaman sesuai hak aksesnya.
 */
export const ROLE_HOME = {
  siswa: '/siswa-guru/dashboard.html',
  guru: '/siswa-guru/dashboard.html',
  petugas: '/petugas/dashboard.html',
  admin: '/admin/dashboard.html'
};

// [NOTE: FUNGSI] getCurrentUser — Mengambil data user yang sedang login dari storage.
/**
 * Mengambil data user yang sedang login dari storage.
 * Melakukan validasi ketat agar data kosong/tidak valid tidak dianggap sudah login.
 */
export function getCurrentUser() {
  try {
    const isLoggedIn = (sessionStorage.getItem('cakrawala_logged_in') || localStorage.getItem('cakrawala_logged_in')) === 'true';
    if (!isLoggedIn) return null;

    const raw = sessionStorage.getItem('cakrawala_user') || localStorage.getItem('cakrawala_user');
    if (!raw) return null;

    const user = JSON.parse(raw);
    if (!user || typeof user !== 'object') return null;
    // Pastikan user memiliki kredensial identitas dan role yang sah
    if ((!user.id_user && !user.username) || !user.role) {
      clearSession();
      return null;
    }
    // Sesi tanpa token server atau yang sudah kedaluwarsa dianggap tidak login
    if (!getStoredToken() || !user.expires_at || Date.parse(user.expires_at) <= Date.now()) {
      clearSession();
      return null;
    }
    return user;
  } catch (_) {
    return null;
  }
}

// [NOTE: FUNGSI] getUserRole — Mengambil role pengguna yang sedang login dalam bentuk huruf kecil yang seragam
/**
 * Mengambil role pengguna yang sedang login dalam bentuk huruf kecil yang seragam
 * @returns {string} 'siswa' | 'guru' | 'petugas' | 'admin' | ''
 */
export function getUserRole() {
  const user = getCurrentUser();
  return user && user.role ? String(user.role).trim().toLowerCase() : '';
}

// [NOTE: FUNGSI] saveSession — Menyimpan data sesi ke sessionStorage dan localStorage sekaligus
/**
 * Menyimpan data sesi ke sessionStorage dan localStorage sekaligus
 */
export function saveSession(user, role, token, expiresAt) {
  const roleClean = (role || 'Siswa').trim();
  const payload = JSON.stringify({
    id_user: user.id_user,
    username: user.username,
    role: roleClean,
    expires_at: expiresAt
  });

  ['sessionStorage', 'localStorage'].forEach(storage => {
    window[storage].setItem('cakrawala_logged_in', 'true');
    window[storage].setItem('cakrawala_role', roleClean);
    window[storage].setItem('cakrawala_user', payload);
    window[storage].setItem(SESSION_TOKEN_KEY, token);
  });
}

// [NOTE: FUNGSI] clearSession — Membersihkan seluruh data sesi autentikasi
/**
 * Membersihkan seluruh data sesi autentikasi
 */
export function clearSession() {
  revokeServerSession();
  ['sessionStorage', 'localStorage'].forEach(storage => {
    ['cakrawala_user', 'cakrawala_logged_in', 'cakrawala_role', SESSION_TOKEN_KEY].forEach(key => {
      window[storage].removeItem(key);
    });
  });
}

// [NOTE: FUNGSI] redirectToLogin — Mengarahkan pengguna ke halaman login.
/**
 * Mengarahkan pengguna ke halaman login.
 * Selalu memakai URL absolut agar tidak salah resolusi saat halaman berada
 * di dalam sub-folder (mis. /petugas/ atau /siswa-guru/).
 */
function redirectToLogin() {
  window.location.replace('/login.html');
}

// [NOTE: FUNGSI] goToRoleHome — Mengarahkan pengguna ke dashboard utama sesuai role-nya.
/**
 * Mengarahkan pengguna ke dashboard utama sesuai role-nya.
 * Bila role tidak dikenali, pengguna diarahkan ke halaman login.
 */
export function goToRoleHome(role) {
  const key = (role || '').trim().toLowerCase();
  window.location.replace(ROLE_HOME[key] || '/login.html');
}

// [NOTE: FUNGSI] verifyServerSession — Meminta server memastikan token sesi masih sah dan mengembalikan identitas aslinya.
/**
 * Meminta server memastikan token sesi masih sah dan mengembalikan identitas aslinya.
 * @returns {Promise<Object|null>} { id_user, username, role, kedaluwarsa } atau null
 */
async function verifyServerSession() {
  if (!db || !db.rpc) return null;
  try {
    // [NOTE: SUPABASE] RPC `validasi_sesi()` — Panggil fungsi server PostgreSQL
    const { data, error } = await db.rpc('validasi_sesi');
    if (error || !data || !data.length) return null;
    return data[0];
  } catch (_) {
    return null;
  }
}

// [NOTE: FUNGSI] guardRoute — Route guard terpusat berbasis role. Identitas dan role diverifikasi ke server,
/**
 * Route guard terpusat berbasis role. Identitas dan role diverifikasi ke server,
 * bukan dipercaya dari penyimpanan browser (yang bisa dipalsukan).
 * - Belum login / sesi tidak sah -> dialihkan ke halaman login.
 * - Role tidak sesuai -> dialihkan ke dashboard milik role pengguna tersebut.
 * @param {string[]} allowedRoles Daftar role yang diizinkan mengakses halaman ini
 * @returns {Promise<boolean>} true bila pengguna berhak mengakses halaman
 */
export async function guardRoute(allowedRoles = []) {
  if (!getCurrentUser()) {
    redirectToLogin();
    return false;
  }

  const verified = await verifyServerSession();
  if (!verified) {
    clearSession();
    redirectToLogin();
    return false;
  }

  saveSession(verified, verified.role, getStoredToken(), verified.kedaluwarsa);

  const role = String(verified.role || '').trim().toLowerCase();
  if (allowedRoles.length > 0 && allowedRoles.indexOf(role) === -1) {
    goToRoleHome(role);
    return false;
  }

  return true;
}

// [NOTE: FUNGSI] renderAvatar — Helper perender foto avatar / ikon default petugas & admin
/**
 * Helper perender foto avatar / ikon default petugas & admin
 */
function renderAvatar(el, fotoUrl, altName = 'Pengguna') {
  if (!el) return;
  el.textContent = '';
  const safeSrc = typeof fotoUrl === 'string' && /^(https?:\/\/|\/|data:image\/)/i.test(fotoUrl.trim())
    ? fotoUrl.trim()
    : '';
  if (safeSrc) {
    const img = document.createElement('img');
    img.src = safeSrc;
    img.alt = String(altName || 'Pengguna');
    img.className = 'h-full w-full object-cover rounded-full';
    el.appendChild(img);
    el.className = 'flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 shadow-2xs overflow-hidden border border-slate-200/60';
  } else {
    el.innerHTML = '<i class="ph-fill ph-user text-base text-slate-400"></i>';
    el.className = 'flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-400 shadow-2xs border border-slate-200/80';
  }
}

// [NOTE: FUNGSI] initLoginForm — Menginisialisasi form login (toggle password, modal lupa sandi, kirim RPC login_user)
/* ==========================================================================
   2. KONTROLER HALAMAN LOGIN (login.html)
   ========================================================================== */

function initLoginForm() {
  const loginForm = document.querySelector('#loginForm');
  if (!loginForm) return;

  const usernameInput = document.querySelector('#username');
  const passwordInput = document.querySelector('#password');
  const toggleButton = document.querySelector('#togglePassword');
  const toggleIcon = document.querySelector('#toggleIcon');
  const errorMessage = document.querySelector('#error-message');
  const loginButton = document.querySelector('#loginButton');

  // Modal Lupa Password
  const btnForgotPassword = document.querySelector('#btnForgotPassword');
  const modalForgotPassword = document.querySelector('#modalForgotPassword');
  const closeForgotModal = document.querySelector('#closeForgotModal');
  const btnOkForgot = document.querySelector('#btnOkForgot');

    function showError(message) {
    if (!errorMessage) return;
    errorMessage.textContent = message;
    errorMessage.classList.remove('hidden');
  }

  // Sembunyikan pesan error otomatis saat pengguna mulai mengetik ulang
  const hideErrorOnInput = () => {
    if (errorMessage && !errorMessage.classList.contains('hidden')) {
      errorMessage.classList.add('hidden');
    }
  };
  if (usernameInput) usernameInput.addEventListener('input', hideErrorOnInput);
  if (passwordInput) passwordInput.addEventListener('input', hideErrorOnInput);

  function redirectByRole(role) {
    const r = (role || '').trim().toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const bukuId = params.get('buku_id');
    const home = ROLE_HOME[r] || ROLE_HOME.siswa;

    // URL absolut agar pengalihan tetap benar dari halaman mana pun.
    window.location.href = (bukuId && (r === 'siswa' || r === 'guru'))
      ? home + '?action=pinjam&buku_id=' + encodeURIComponent(bukuId)
      : home;
  }

  // Jika pengguna sudah memiliki sesi login aktif yang sah, langsung alihkan ke dashboard perannya
  const existingUser = getCurrentUser();
  if (existingUser && existingUser.role) {
    redirectByRole(existingUser.role);
    return;
  }

  // Toggle Lihat Password
  if (toggleButton && passwordInput && toggleIcon) {
    toggleButton.addEventListener('click', () => {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      toggleIcon.className = isPassword ? 'ph ph-eye-slash' : 'ph ph-eye';
      toggleButton.setAttribute('aria-label', isPassword ? 'Sembunyikan password' : 'Tampilkan password');
    });
  }

  // Pengendali Modal Lupa Password
  const setForgotModal = (show) => {
    if (!modalForgotPassword) return;
    modalForgotPassword.classList.toggle('hidden', !show);
    modalForgotPassword.classList.toggle('flex', show);
    if (show) {
      btnOkForgot?.focus();
    } else {
      btnForgotPassword?.focus();
    }
  };

  if (btnForgotPassword) btnForgotPassword.addEventListener('click', (e) => { e.preventDefault(); setForgotModal(true); });
  if (closeForgotModal) closeForgotModal.addEventListener('click', () => setForgotModal(false));
  if (btnOkForgot) btnOkForgot.addEventListener('click', () => setForgotModal(false));
  if (modalForgotPassword) {
    modalForgotPassword.addEventListener('click', (e) => {
      if (e.target === modalForgotPassword) setForgotModal(false);
    });
  }

  // Tutup modal dengan tombol Escape (aksesibilitas keyboard)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalForgotPassword && !modalForgotPassword.classList.contains('hidden')) {
      setForgotModal(false);
    }
  });

  // Eksekusi Submit Form Login
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (errorMessage) errorMessage.classList.add('hidden');

    const identifier = usernameInput?.value.trim() || '';
    const passwordValue = passwordInput?.value || '';

    if (!identifier || !passwordValue) {
      showError('Semua field wajib diisi.');
      return;
    }

    if (loginButton) {
      loginButton.disabled = true;
      loginButton.textContent = 'Memverifikasi...';
    }

    try {
      // Identifier (NISN/NIP/Email/username) dan password bcrypt diverifikasi di database,
      // yang juga menerbitkan token sesi dengan masa berlaku.
      // [NOTE: SUPABASE] RPC `login_user()` — Panggil fungsi server PostgreSQL
      const { data: result, error } = await db.rpc('login_user', {
        p_identifier: identifier,
        p_password: passwordValue
      });

      if (error) throw error;

      const userMatch = result?.[0] ?? null;
      if (userMatch) {
        saveSession(userMatch, userMatch.role, userMatch.token, userMatch.kedaluwarsa);
        redirectByRole(userMatch.role);
        return;
      }

      showError('NISN, NIP, Email, atau password salah.');
    } catch (err) {
      console.error('Login error:', err);
      showError('Terjadi gangguan saat memverifikasi akun.');
    } finally {
      if (loginButton) {
        loginButton.disabled = false;
        loginButton.textContent = 'Log In';
      }
    }
  });
}

// Inisialisasi form login otomatis jika ada di DOM
initLoginForm();

/* ==========================================================================
   3. KONTROLER SESI & PROFIL SISWA & GURU (siswa-guru/dashboard.html)
   ========================================================================== */

// [NOTE: FUNGSI] initSessionAndMember — Memvalidasi sesi login anggota (Siswa atau Guru) dan memuat profil data terkait
/**
 * Memvalidasi sesi login anggota (Siswa atau Guru) dan memuat profil data terkait
 * @param {Object} targetState Objek state dashboard siswa-guru
 * @returns {Promise<boolean>} true bila sesi & role valid
 */
export async function initSessionAndMember(targetState = {}) {
  // Route guard terpusat: hanya role Siswa & Guru yang boleh mengakses halaman ini
  if (!(await guardRoute(['siswa', 'guru']))) return false;

  const user = getCurrentUser();

  try {
    const role = getUserRole();

    targetState.currentUser = user;
    targetState.memberType = role;

    if (db && user.id_user) {
      const isSiswa = targetState.memberType === 'siswa';
      const table = isSiswa ? 'data_siswa' : 'data_guru';
      const keyCol = isSiswa ? 'nisn_siswa' : 'nip_guru';

      // 1. Ambil data profil dari database Supabase
      const { data: profileData } = await db
        .from(table)
        .select('*')
        .eq('id_user', user.id_user)
        .maybeSingle();

      if (profileData) {
        targetState.memberProfile = profileData;
        targetState.memberId = profileData[keyCol];
      } else {
        // Fallback cari via ID/Username
        const { data: fallbackData } = await db
          .from(table)
          .select('*')
          .eq(keyCol, user.username)
          .maybeSingle();

        targetState.memberProfile = fallbackData || {
          [isSiswa ? 'nama_siswa' : 'nama_guru']: user.username || (isSiswa ? 'Siswa Cakrawala' : 'Guru Pengajar'),
          [keyCol]: user.username || (isSiswa ? 'SISWA001' : 'GURU001'),
          [isSiswa ? 'kelas' : 'mata_pelajaran']: isSiswa ? 'Siswa' : 'Pengajar',
          [isSiswa ? 'email_siswa' : 'email_guru']: '-',
          [isSiswa ? 'kontak_siswa' : 'kontak_guru']: '-'
        };
        targetState.memberId = targetState.memberProfile[keyCol];
      }
    }

    updateMemberProfileDisplay(targetState);
    return true;
  } catch (err) {
    console.error('Gagal memverifikasi sesi siswa/guru:', err);
    redirectToLogin();
    return false;
  }
}

// [NOTE: FUNGSI] updateMemberProfileDisplay — Menampilkan nama, subteks, inisial avatar, dan badge peran pada sidebar & header dashboard siswa-guru
/**
 * Menampilkan nama, subteks, inisial avatar, dan badge peran pada sidebar & header dashboard siswa-guru
 */
export function updateMemberProfileDisplay(targetState = {}) {
  const profile = targetState.memberProfile || {};
  const isGuru = targetState.memberType === 'guru';

  const nama = isGuru ? (profile.nama_guru || 'Guru') : (profile.nama_siswa || 'Siswa');
  const sub = isGuru
    ? `Guru • ${profile.mata_pelajaran || 'Pengajar'}`
    : `Siswa • Kelas ${profile.kelas || '-'}`;

  const nameEl = document.getElementById('memberUserName');
  const subEl = document.getElementById('memberUserSub');
  const avatarEl = document.getElementById('memberAvatarInitials');
  const roleBadgeEl = document.getElementById('memberRoleBadge');
  const welcomeNameEl = document.getElementById('welcomeMemberName');
  const welcomeRoleEl = document.getElementById('welcomeMemberRole');

  if (nameEl) nameEl.textContent = nama;
  if (subEl) subEl.textContent = sub;
  if (welcomeNameEl) welcomeNameEl.textContent = nama;
  if (welcomeRoleEl) welcomeRoleEl.textContent = isGuru ? 'Guru Pengajar' : 'Siswa';

  if (avatarEl) {
    const safeFoto = typeof profile.foto_profil === 'string' && /^(https?:\/\/|\/|data:image\/)/i.test(profile.foto_profil.trim())
      ? profile.foto_profil.trim()
      : '';
    if (safeFoto) {
      avatarEl.textContent = '';
      const img = document.createElement('img');
      img.src = safeFoto;
      img.alt = 'Foto Profil';
      img.className = 'h-full w-full object-cover rounded-full';
      avatarEl.appendChild(img);
      avatarEl.className = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 shadow-xs overflow-hidden border border-slate-200/60';
    } else {
      avatarEl.innerHTML = `<i class="ph-fill ph-user text-2xl text-slate-400"></i>`;
      avatarEl.className = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-400 shadow-xs overflow-hidden border border-slate-200/80';
    }
  }

  if (roleBadgeEl) {
    roleBadgeEl.textContent = isGuru ? 'Guru' : 'Siswa';
    roleBadgeEl.className = isGuru
      ? 'rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold border border-amber-200'
      : 'rounded-full bg-blue-100 text-navy px-2 py-0.5 text-[10px] font-bold border border-blue-200';
  }
}

/* ==========================================================================
   4. KONTROLER SESI & PROFIL PETUGAS (petugas/dashboard.html)
   ========================================================================== */

// [NOTE: FUNGSI] initSessionAndOfficer — Memeriksa sesi login petugas dan mengambil data profil dari tabel 'data_petugas'
/**
 * Memeriksa sesi login petugas dan mengambil data profil dari tabel 'data_petugas'
 * @param {Object} targetState Objek state dashboard petugas
 * @returns {Promise<boolean>} true bila sesi & role valid
 */
export async function initSessionAndOfficer(targetState = {}) {
  // Route guard terpusat: hanya role Petugas yang diizinkan mengakses dashboard meja sirkulasi
  if (!(await guardRoute(['petugas']))) return false;

  const user = getCurrentUser();

  try {
    targetState.currentUser = user;

    if (user.id_user && db) {
      // [NOTE: SUPABASE] TABEL `data_petugas` — Baca data dari tabel 'data_petugas'
      const { data } = await db
        .from('data_petugas')
        .select('*')
        .eq('id_user', user.id_user)
        .maybeSingle();

      if (data) {
        targetState.officerProfile = data;
        updateOfficerProfileDisplay(data.nama_petugas, data.foto_profil);
      } else {
        updateOfficerProfileDisplay(user.username || 'Petugas');
      }
    } else {
      updateOfficerProfileDisplay(user.username || 'Petugas');
    }

    return true;
  } catch (err) {
    console.error('Gagal memverifikasi sesi petugas:', err);
    redirectToLogin();
    return false;
  }
}

// [NOTE: FUNGSI] updateOfficerProfileDisplay — Memperbarui tampilan nama, ID, dan foto avatar petugas pada header dashboard
export function updateOfficerProfileDisplay(name, fotoUrl = null) {
  const nameEl = document.getElementById('petugasUserName');
  const avatarEl = document.getElementById('petugasAvatarInitials');
  const welcomeEl = document.getElementById('welcomeOfficerName');

  if (nameEl) nameEl.textContent = name;
  if (welcomeEl) welcomeEl.textContent = name;
  renderAvatar(avatarEl, fotoUrl, name);
}

/* ==========================================================================
   5. KONTROLER SESI & PROFIL ADMIN (admin/dashboard.html)
   ========================================================================== */

// [NOTE: FUNGSI] initSessionAndAdmin — Memeriksa sesi login admin dan menginisialisasi tampilan profil
/**
 * Memeriksa sesi login admin dan menginisialisasi tampilan profil
 */
export async function initSessionAndAdmin(targetState = {}) {
  // Route guard terpusat: hanya role Admin yang diizinkan mengakses halaman ini
  if (!(await guardRoute(['admin']))) return false;

  const user = getCurrentUser();
  targetState.currentUser = user;
  const username = user.username || user.identifier || 'Administrator';
  updateAdminProfileDisplay(username);
  return true;
}

// [NOTE: FUNGSI] updateAdminProfileDisplay — Memperbarui tampilan nama dan avatar administrator pada header dashboard
export function updateAdminProfileDisplay(name, fotoUrl = null) {
  const nameEl = document.getElementById('adminUserName');
  const avatarEl = document.getElementById('adminAvatarInitials');

  if (nameEl) nameEl.textContent = name;
  renderAvatar(avatarEl, fotoUrl, name);
}

/* ==========================================================================
   6. KONTROLER MODAL LOGOUT UNIVERSAL (Siswa-Guru, Petugas, & Admin)
   ========================================================================== */

// [NOTE: FUNGSI] setupLogout — Memasang pendengar peristiwa untuk modal keluar (Logout)
/**
 * Memasang pendengar peristiwa untuk modal keluar (Logout)
 */
export function setupLogout() {
  const btnLogout = document.getElementById('btnLogout');
  const modal = document.getElementById('modalLogout');
  const content = document.getElementById('modalLogoutContent');
  const cancelBtn = document.getElementById('btnCancelLogout');
  const confirmBtn = document.getElementById('btnConfirmLogout');

  function openLogoutModal() {
    if (!modal) return;
    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      modal.classList.remove('opacity-0');
      if (content) {
        content.classList.remove('scale-95');
        content.classList.add('scale-100');
      }
    });
  }

  function closeLogoutModal() {
    if (!modal) return;
    modal.classList.add('opacity-0');
    if (content) {
      content.classList.remove('scale-100');
      content.classList.add('scale-95');
    }
    setTimeout(() => {
      modal.classList.add('hidden');
    }, 200);
  }

  if (btnLogout) btnLogout.addEventListener('click', openLogoutModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeLogoutModal);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeLogoutModal();
    });
  }

  if (confirmBtn) {
    confirmBtn.addEventListener('click', () => {
      clearSession();

      const toastContainer = document.getElementById('toastContainer');
      if (toastContainer) {
        const toast = document.createElement('div');
        toast.className = 'pointer-events-auto flex items-center gap-3 rounded-2xl bg-white p-4 shadow-xl border border-slate-200 animate-toast';
        toast.innerHTML = '<i class="ph-fill ph-info text-2xl text-navy"></i><div class="flex-1 text-xs font-semibold text-slate-800 leading-snug">Berhasil keluar. Mengalihkan ke halaman login...</div>';
        toastContainer.appendChild(toast);
      }

      setTimeout(() => {
        redirectToLogin();
      }, 700);
    });
  }
}

/* ==========================================================================
   7. NAVIGASI HALAMAN PUBLIK (index.html & login.html)
   ========================================================================== */

// [NOTE: FUNGSI] logout — Mengeluarkan pengguna dari sesi dan mengalihkannya ke halaman login
/**
 * Mengeluarkan pengguna dari sesi dan mengalihkannya ke halaman login
 */
export function logout() {
  clearSession();
  window.location.replace('/login.html');
}

// [NOTE: FUNGSI] initPublicAuthNav — Menyesuaikan navigasi halaman publik (landing page & login):
/**
 * Menyesuaikan navigasi halaman publik (landing page & login):
 * - Tamu (belum login)        : menampilkan tombol "Login"
 * - Pengguna yang sedang login: menampilkan tombol "← Kembali ke Dashboard"
 *   yang otomatis mengarah ke dashboard perannya tanpa tombol logout ganda.
 * @returns {string} role pengguna, atau string kosong bila belum login
 */
export function initPublicAuthNav() {
  const user = getCurrentUser();
  const role = getUserRole();

  const navAuthLink = document.getElementById('navAuthLink');
  const navLogoutButton = document.getElementById('navLogoutButton');

  // Tombol logout ganda selalu disembunyikan di landing page agar navigasi tetap bersih
  if (navLogoutButton) {
    navLogoutButton.classList.add('hidden');
  }

  if (navAuthLink) {
    if (user && role && ROLE_HOME[role]) {
      // Pengguna sedang login (misal membuka katalog publik dari dashboard)
      navAuthLink.innerHTML = '<span class="inline-flex items-center gap-1.5"><i class="ph ph-arrow-left text-base"></i><span class="hidden sm:inline">Kembali ke </span><span>Dashboard</span></span>';
      navAuthLink.setAttribute('href', ROLE_HOME[role]);
      navAuthLink.setAttribute('title', `Kembali ke Dashboard ${role.toUpperCase()}`);
    } else {
      // Pengunjung tamu yang belum pernah login
      navAuthLink.innerHTML = 'Login';
      navAuthLink.setAttribute('href', '/login.html');
      navAuthLink.removeAttribute('title');
    }
  }

  return user && role ? role : '';
}

// Jalankan penyesuaian navigasi publik pada halaman yang memuat modul ini
initPublicAuthNav();