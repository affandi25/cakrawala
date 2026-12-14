// [NOTE: FILE] ADMIN | Import Massal Akun Siswa/Guru/Petugas dari File Excel (Unduh Template, Validasi, Pratinjau, Batch Insert)
// [NOTE: CARI] #admin #import #excel #xlsx #validasi #batch #akun #supabase
/**
 * CAKRAWALA Digital Library - Modul Import Massal Pengguna via Excel / CSV
 * File: public/admin/modules/import/importExcel.js
 * 
 * Tanggung Jawab:
 * - Menghasilkan & mengunduh template spreadsheet resmi (.xlsx) sesuai role aktif (Siswa, Guru, Petugas)
 * - Membaca dan mem-parsing berkas spreadsheet menggunakan SheetJS (XLSX) dengan proteksi tipe data numerik
 * - Menampilkan pratinjau tabel 5 baris pertama sebelum admin melakukan konfirmasi impor
 * - Validasi kelengkapan data (kunci primer, nama, email, username max 20 char, password min 6 char)
 * - Eksekusi batch insert atomik 2-tahap ke Supabase (data_user + data_siswa/data_guru/data_petugas)
 * - Menggunakan format role kapital ('Siswa', 'Guru', 'Petugas') sesuai Postgres CHECK constraint data_user_role_check
 * - Kompensasi rollback instan jika tahap kedua (profil) mengalami kegagalan
 * - Progress bar realtime & notifikasi rekap hasil import lengkap
 * - Sinkronisasi otomatis ke tabel data dan metrik KPI
 */

import * as XLSX from 'xlsx';
import { db } from '../../../assets/js/supabaseClient.js';
import { showToast, escapeHtml } from '../../../assets/js/sharedUtils.js';
import { state } from '../core/state.js';
import { loadData, refreshAllBadges, generateUserId } from '../core/data.js';
import { loadKpiStats } from '../0-overview/kpiMetrics.js';
import { fetchExistingImportKeys, validateImportRows } from './validateImportRows.js';

let currentParsedRows = [];
let currentValidRows = [];
let selectedRole = 'siswa';
let listenersInitialized = false;

// [NOTE: DATA] TEMPLATE_CONFIGS — Konfigurasi kolom header dan contoh baris untuk template Excel Siswa, Guru, dan Petugas
/**
 * Konfigurasi kolom template per role
 */
export const TEMPLATE_CONFIGS = {
  siswa: {
    filename: 'template_import_siswa.xlsx',
    sheetName: 'Format_SISWA',
    headers: ['NISN', 'Nama Siswa', 'Kelas', 'Email', 'Kontak', 'Username', 'Password'],
    sample: [
      ['0051234570', 'Fauzan Pratama', 'XII MIPA 1', 'fauzan@sekolah.sch.id', '+6281234567890', '0051234570', 'password123'],
      ['0051234571', 'Siti Nurhaliza', 'XI IPS 2', 'siti@sekolah.sch.id', '+6281234567891', '0051234571', 'password123']
    ]
  },
  guru: {
    filename: 'template_import_guru.xlsx',
    sheetName: 'Format_GURU',
    headers: ['NIP', 'Nama Guru', 'Mata Pelajaran', 'Email', 'Kontak', 'Username', 'Password'],
    sample: [
      ['198501012010011001', 'Dr. Budi Santoso, M.Pd.', 'Bahasa Indonesia', 'budi@sekolah.sch.id', '081234567892', '198501012010011001', 'password123'],
      ['198802152012012002', 'Dewi Sartika, S.Pd.', 'Matematika', 'dewi@sekolah.sch.id', '081234567893', '198802152012012002', 'password123']
    ]
  },
  petugas: {
    filename: 'template_import_petugas.xlsx',
    sheetName: 'Format_PETUGAS',
    headers: ['ID Petugas', 'Nama Petugas', 'Email', 'Kontak', 'Username', 'Password'],
    sample: [
      ['PTG001', 'Siti Rahmawati, S.I.Pust.', 'siti@cakrawala.id', '081234567894', 'PTG001', 'password123'],
      ['PTG002', 'Rian Hidayat, S.Kom.', 'rian@cakrawala.id', '081234567895', 'PTG002', 'password123']
    ]
  }
};

// [NOTE: FUNGSI] downloadTemplateExcel — Unduh file template Excel resmi sesuai role
/**
 * Unduh file template Excel resmi sesuai role
 */
export function downloadTemplateExcel(role = selectedRole) {
  const config = TEMPLATE_CONFIGS[role] || TEMPLATE_CONFIGS.siswa;
  const data = [config.headers, ...config.sample];

  const ws = XLSX.utils.aoa_to_sheet(data);
  // Paksa seluruh sel menjadi teks murni agar angka nol di awal (NISN/NIP/No HP) tidak hilang
  for (const cell in ws) {
    if (cell[0] === '!') continue;
    ws[cell].t = 's';
    ws[cell].z = '@';
  }
  ws['!cols'] = config.headers.map(() => ({ wch: 24 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, config.sheetName || `Format_${role.toUpperCase()}`);
  XLSX.writeFile(wb, config.filename);
}

// [NOTE: FUNGSI] openImportModal — Buka modal Import Excel
/**
 * Buka modal Import Excel
 */
export function openImportModal(role = state.activeTab) {
  selectedRole = role && ['siswa', 'guru', 'petugas'].includes(role) ? role : (['siswa', 'guru', 'petugas'].includes(state.activeTab) ? state.activeTab : 'siswa');
  resetImportState();

  const modalEl = document.getElementById('modalImportExcel');
  const contentEl = document.getElementById('modalImportContent');
  const roleBadgeEl = document.getElementById('importTargetRoleBadge');
  const titleEl = document.getElementById('modalImportTitle');

  if (titleEl) {
    const roleName = selectedRole === 'siswa' ? 'Siswa' : selectedRole === 'guru' ? 'Guru' : 'Petugas';
    titleEl.textContent = `Impor Massal Data ${roleName}`;
  }

  if (roleBadgeEl) {
    roleBadgeEl.textContent = selectedRole.toUpperCase();
    if (selectedRole === 'siswa') {
      roleBadgeEl.className = 'rounded-full bg-navy/10 px-2.5 py-0.5 text-2xs font-extrabold uppercase text-navy tracking-wide';
    } else if (selectedRole === 'guru') {
      roleBadgeEl.className = 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-2xs font-extrabold uppercase text-emerald-800 tracking-wide';
    } else {
      roleBadgeEl.className = 'rounded-full bg-indigo-100 px-2.5 py-0.5 text-2xs font-extrabold uppercase text-indigo-800 tracking-wide';
    }
  }

  if (modalEl) {
    modalEl.classList.remove('hidden');
    requestAnimationFrame(() => {
      modalEl.classList.remove('opacity-0');
      if (contentEl) contentEl.classList.remove('scale-95');
    });
  }
}

// [NOTE: FUNGSI] closeImportModal — Tutup modal Import Excel
/**
 * Tutup modal Import Excel
 */
export function closeImportModal() {
  const modalEl = document.getElementById('modalImportExcel');
  const contentEl = document.getElementById('modalImportContent');

  if (modalEl) modalEl.classList.add('opacity-0');
  if (contentEl) contentEl.classList.add('scale-95');

  setTimeout(() => {
    if (modalEl) modalEl.classList.add('hidden');
    resetImportState();
  }, 200);
}

// [NOTE: FUNGSI] resetImportState — Reset seluruh UI dan state di dalam modal Import
/**
 * Reset seluruh UI dan state di dalam modal Import
 */
export function resetImportState() {
  currentParsedRows = [];
  currentValidRows = [];

  const fileInput = document.getElementById('inputImportFile');
  if (fileInput) fileInput.value = '';

  const fileInfoBox = document.getElementById('importFileInfoBox');
  if (fileInfoBox) fileInfoBox.classList.add('hidden');

  const dropZone = document.getElementById('importDropZone');
  if (dropZone) dropZone.classList.remove('hidden');

  const previewContainer = document.getElementById('importPreviewContainer');
  if (previewContainer) previewContainer.classList.add('hidden');

  const progressBox = document.getElementById('importProgressBox');
  if (progressBox) progressBox.classList.add('hidden');

  const errorBox = document.getElementById('importErrorBox');
  if (errorBox) errorBox.classList.add('hidden');

  const btnConfirm = document.getElementById('btnConfirmImportExcel');
  if (btnConfirm) {
    btnConfirm.disabled = true;
    const textBtn = document.getElementById('textBtnConfirmImport');
    const icon = document.getElementById('iconConfirmImport');
    if (textBtn) textBtn.textContent = 'Impor ke Database';
    if (icon) icon.className = 'ph ph-check-circle text-base';
  }
}

// [NOTE: FUNGSI] showImportError — Tampilkan pesan kesalahan validasi / format file
/**
 * Tampilkan pesan kesalahan validasi / format file
 */
function showImportError(msg, title = 'Gagal Memproses Data') {
  const errorBox = document.getElementById('importErrorBox');
  const errorTitle = document.getElementById('importErrorTitle');
  const errorText = document.getElementById('importErrorText');
  if (errorTitle) errorTitle.textContent = title;
  if (errorText) errorText.textContent = msg;
  if (errorBox) errorBox.classList.remove('hidden');
}

// [NOTE: FUNGSI] handleFileSelected — Parsing file Excel / CSV ke dataset JSON dengan toleransi format tinggi
/**
 * Parsing file Excel / CSV ke dataset JSON dengan toleransi format tinggi
 */
export async function handleFileSelected(file) {
  if (!file) return;

  resetImportState();
  const validExtensions = ['xlsx', 'xls', 'csv'];
  const ext = file.name.split('.').pop().toLowerCase();
  if (!validExtensions.includes(ext)) {
    showToast('Format file harus berupa Excel (.xlsx, .xls) atau CSV (.csv).', 'warning');
    showImportError('Format file harus berupa Excel (.xlsx, .xls) atau CSV (.csv).', 'Format File Salah');
    return;
  }

  // Batas file 5 MB
  if (file.size > 5 * 1024 * 1024) {
    showToast('Ukuran file maksimal 5 MB.', 'warning');
    showImportError('Ukuran file melebihi batas maksimal 5 MB.', 'File Terlalu Besar');
    return;
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    // Gunakan raw: false & cellText: true agar nomor besar seperti NIP / NISN tidak terpotong
    const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true, cellText: true });

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      showImportError('Gagal mengimpor data, periksa isi file');
      return;
    }

    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' });

    if (!rawRows || rawRows.length < 2) {
      showImportError('Gagal mengimpor data, periksa isi file');
      return;
    }

    const headers = rawRows[0].map(h => String(h || '').trim());
    const dataRows = rawRows.slice(1).filter(row => row.some(cell => String(cell || '').trim() !== ''));

    if (dataRows.length === 0) {
      showImportError('Gagal mengimpor data, periksa isi file');
      return;
    }

    // Mapping header ke field standar secara cerdas
    const normalizedRows = dataRows.map((row, idx) => {
      const obj = { _rowNum: idx + 2 };

      headers.forEach((header, colIdx) => {
        let val = String(row[colIdx] !== undefined && row[colIdx] !== null ? row[colIdx] : '').trim();
        // Bersihkan akhiran .0 akibat konversi numerik tak sengaja
        if (/^\d+\.0$/.test(val)) val = val.replace(/\.0$/, '');

        const hClean = header.toLowerCase().replace(/[^a-z0-9]/g, '');

        if (hClean.includes('nisn')) {
          obj.nisn = val;
        } else if (hClean.includes('nip')) {
          obj.nip = val;
        } else if (hClean === 'id' || hClean === 'idpetugas' || (hClean.includes('id') && hClean.includes('petugas'))) {
          obj.id_petugas = val;
        } else if (hClean.includes('nama') || hClean === 'name') {
          obj.nama = val;
        } else if (hClean.includes('kelas') || hClean.includes('class') || hClean.includes('rombel')) {
          obj.kelas = val;
        } else if (hClean.includes('matapelajaran') || hClean.includes('mapel') || hClean.includes('subject')) {
          obj.mata_pelajaran = val;
        } else if (hClean.includes('email') || hClean.includes('surel')) {
          obj.email = val;
        } else if (hClean.includes('kontak') || hClean.includes('hp') || hClean.includes('wa') || hClean.includes('telepon') || hClean.includes('phone') || hClean.includes('nohp')) {
          obj.kontak = val;
        } else if (hClean.includes('username') || hClean === 'user' || hClean === 'akun') {
          obj.username = val;
        } else if (hClean.includes('password') || hClean.includes('sandi') || hClean === 'pass') {
          obj.password = val;
        }
      });

      // Fallback pemetaan kolom berdasarkan posisi default jika header tidak bernama standar
      if (selectedRole === 'siswa' && !obj.nisn && row[0]) obj.nisn = String(row[0]).trim();
      if (selectedRole === 'guru' && !obj.nip && row[0]) obj.nip = String(row[0]).trim();
      if (selectedRole === 'petugas' && !obj.id_petugas && row[0]) obj.id_petugas = String(row[0]).trim();
      if (!obj.nama && row[1]) obj.nama = String(row[1]).trim();

      return obj;
    });

    // Validasi & deteksi duplikat langsung saat file dipilih (Database + antarbaris file)
    const existingKeys = await fetchExistingImportKeys(selectedRole);
    const validatedRows = validateImportRows(normalizedRows, selectedRole, existingKeys);
    currentParsedRows = validatedRows;
    currentValidRows = validatedRows.filter(r => r.valid);

    // Tampilkan File Info
    const fileInfoBox = document.getElementById('importFileInfoBox');
    const fileNameEl = document.getElementById('importFileName');
    const fileSizeEl = document.getElementById('importFileSize');
    const dropZone = document.getElementById('importDropZone');

    if (fileNameEl) fileNameEl.textContent = file.name;
    if (fileSizeEl) {
      const sizeKb = (file.size / 1024).toFixed(1);
      fileSizeEl.textContent = `${sizeKb} KB • ${validatedRows.length} Baris terdeteksi`;
    }

    if (dropZone) dropZone.classList.add('hidden');
    if (fileInfoBox) fileInfoBox.classList.remove('hidden');

    // Tampilkan Pratinjau Validasi Baris (Maks. 25 Baris)
    renderPreviewTable(validatedRows, selectedRole);

    // Atur Status Tombol Eksekusi & Alert jika 0 baris valid
    const btnConfirm = document.getElementById('btnConfirmImportExcel');
    const textBtn = document.getElementById('textBtnConfirmImport');
    if (currentValidRows.length === 0) {
      showImportError('Gagal mengimpor data, periksa isi file');
      if (btnConfirm) btnConfirm.disabled = true;
      if (textBtn) textBtn.textContent = 'Impor ke Database';
    } else {
      if (btnConfirm) btnConfirm.disabled = false;
      if (textBtn) textBtn.textContent = `Impor ${currentValidRows.length} Data Valid`;
    }

  } catch (err) {
    console.error('[ImportExcel] Gagal membaca spreadsheet:', err);
    showImportError('Gagal mengimpor data, periksa isi file');
  }
}

// [NOTE: FUNGSI] renderPreviewTable — Render pratinjau tabel maks. 25 baris dengan status Valid/Ditolak per baris
/**
 * Render pratinjau tabel validasi per baris (maks. 25 baris)
 */
function renderPreviewTable(validatedRows, role) {
  const container = document.getElementById('importPreviewContainer');
  const thead = document.getElementById('importPreviewThead');
  const tbody = document.getElementById('importPreviewTbody');
  const summaryBadges = document.getElementById('importSummaryBadges');
  const heading = document.getElementById('importPreviewHeading');

  if (!container || !thead || !tbody) return;

  const validCount = validatedRows.filter(r => r.valid).length;
  const rejectedCount = validatedRows.length - validCount;
  const shown = validatedRows.slice(0, 25);

  const idLabel = role === 'siswa' ? 'NISN' : role === 'guru' ? 'NIP' : 'ID Petugas';
  const extraLabel = role === 'siswa' ? 'Kelas & Kontak' : role === 'guru' ? 'Mapel & Kontak' : 'Kontak';

  if (heading) {
    heading.textContent = validatedRows.length > 25
      ? `Pratinjau Validasi (Menampilkan 25 dari ${validatedRows.length} baris)`
      : `Pratinjau & Validasi Baris (${validatedRows.length} baris)`;
  }

  if (summaryBadges) {
    summaryBadges.innerHTML = `
      <span class="rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5">${validCount} Siap Impor</span>
      <span class="rounded-md ${rejectedCount > 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-600'} px-2 py-0.5">${rejectedCount} Ditolak</span>
    `;
  }

  thead.innerHTML = `
    <tr>
      <th class="px-3 py-2 whitespace-nowrap">Baris</th>
      <th class="px-3 py-2 whitespace-nowrap">${escapeHtml(idLabel)}</th>
      <th class="px-3 py-2">Nama &amp; Email</th>
      <th class="px-3 py-2 whitespace-nowrap">${escapeHtml(extraLabel)}</th>
      <th class="px-3 py-2 whitespace-nowrap">Username</th>
      <th class="px-3 py-2">Status Validasi</th>
    </tr>
  `;

  tbody.innerHTML = shown.map(r => {
    const d = r.data;
    const statusHtml = r.valid
      ? `<span class="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800"><i class="ph ph-check-circle"></i> Valid</span>`
      : `<span class="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800"><i class="ph ph-x-circle"></i> Ditolak</span>
         <p class="text-[10px] text-rose-600 mt-0.5 leading-snug">${escapeHtml(r.errors.join('; '))}</p>`;
    const extraMain = role === 'siswa' ? (d.kelas || '-') : role === 'guru' ? (d.mata_pelajaran || '-') : (d.kontak || '-');
    const extraSub = role === 'petugas' ? '' : `<span class="block text-[10px] text-slate-400">${escapeHtml(d.kontak || '-')}</span>`;

    return `
      <tr class="${r.valid ? 'hover:bg-slate-50/70' : 'bg-rose-50/40'}">
        <td class="px-3 py-2 font-mono text-slate-500">#${r.rowNum}</td>
        <td class="px-3 py-2 font-mono font-bold text-navy whitespace-nowrap">${escapeHtml(d.primaryKey || '-')}</td>
        <td class="px-3 py-2">
          <p class="font-bold text-slate-800 line-clamp-1">${escapeHtml(d.nama || '-')}</p>
          <p class="text-[10px] text-slate-500 line-clamp-1">${escapeHtml(d.email || '-')}</p>
        </td>
        <td class="px-3 py-2 whitespace-nowrap">
          <span class="font-semibold text-slate-700">${escapeHtml(extraMain)}</span>
          ${extraSub}
        </td>
        <td class="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">${escapeHtml(d.username || '-')}</td>
        <td class="px-3 py-2 min-w-[170px]">${statusHtml}</td>
      </tr>
    `;
  }).join('');

  container.classList.remove('hidden');
}

// [NOTE: FUNGSI] executeImportBatch — Eksekusi Batch Insert Data Valid ke Supabase dengan Rollback Aman
/**
 * Eksekusi Batch Insert Data Valid ke Supabase dengan Rollback Aman (2-Tahap)
 */
export async function executeImportBatch() {
  if (!currentValidRows || currentValidRows.length === 0) {
    showImportError('Gagal mengimpor data, periksa isi file');
    showToast('Gagal mengimpor data, periksa isi file.', 'error');
    return;
  }

  const role = selectedRole;
  const roleDb = role === 'siswa' ? 'Siswa' : role === 'guru' ? 'Guru' : 'Petugas';

  const total = currentValidRows.length;
  const skippedPre = Math.max(0, currentParsedRows.length - total);
  let successCount = 0;
  let failedCount = 0;
  const failureReasons = [];

  const progressBox = document.getElementById('importProgressBox');
  const progressBar = document.getElementById('importProgressBar');
  const progressPct = document.getElementById('importProgressPercentage');
  const progressDetail = document.getElementById('importProgressDetail');
  const btnConfirm = document.getElementById('btnConfirmImportExcel');
  const btnCancel = document.getElementById('btnCloseImportModal');
  const btnCancelTop = document.getElementById('btnCancelImportModal');
  const textBtn = document.getElementById('textBtnConfirmImport');
  const iconBtn = document.getElementById('iconConfirmImport');

  document.getElementById('importErrorBox')?.classList.add('hidden');
  if (progressBox) progressBox.classList.remove('hidden');
  if (btnConfirm) btnConfirm.disabled = true;
  if (btnCancel) btnCancel.disabled = true;
  if (btnCancelTop) btnCancelTop.disabled = true;
  if (textBtn) textBtn.textContent = 'Menyimpan...';
  if (iconBtn) iconBtn.className = 'ph ph-circle-notch animate-spin text-base';

  const updateProgress = (current) => {
    const pct = Math.round((current / total) * 100);
    if (progressBar) progressBar.style.width = `${pct}%`;
    if (progressPct) progressPct.textContent = `${pct}%`;
    if (progressDetail) progressDetail.textContent = `Menyimpan baris ${current} dari ${total} data valid (${successCount} berhasil, ${failedCount} gagal)...`;
  };

  for (let i = 0; i < total; i++) {
    const item = currentValidRows[i];
    const rowNum = item.rowNum;
    const { primaryKey, nama, kelas, mata_pelajaran: mapel, email, kontak, username, password } = item.data;

    try {
      const idUser = generateUserId();

      // 1. Tahap 1: Insert ke tabel sentral 'data_user'
      // [NOTE: SUPABASE] TABEL `data_user` — Simpan data baru ke tabel 'data_user'
      const { error: userError } = await db
        .from('data_user')
        .insert([{ id_user: idUser, username, password, role: roleDb }]);

      if (userError) {
        if (userError.code === '23505' || userError.message.includes('unique')) {
          throw new Error(`Username "${username}" sudah ada di database.`);
        }
        if (userError.message?.toLowerCase().includes('row-level security')) {
          throw new Error('Sesi login tidak valid atau kedaluwarsa. Silakan logout dan login ulang.');
        }
        throw new Error(userError.message || 'Gagal membuat akun login.');
      }

      // 2. Tahap 2: Insert entitas profil spesifik
      let profileError = null;
      if (role === 'siswa') {
        // [NOTE: SUPABASE] TABEL `data_siswa` — Simpan data baru ke tabel 'data_siswa'
        const { error } = await db.from('data_siswa').insert([
          { nisn_siswa: primaryKey, nama_siswa: nama, kelas, email_siswa: email, kontak_siswa: kontak, id_user: idUser }
        ]);
        profileError = error;
      } else if (role === 'guru') {
        // [NOTE: SUPABASE] TABEL `data_guru` — Simpan data baru ke tabel 'data_guru'
        const { error } = await db.from('data_guru').insert([
          { nip_guru: primaryKey, nama_guru: nama, mata_pelajaran: mapel, email_guru: email, kontak_guru: kontak, id_user: idUser }
        ]);
        profileError = error;
      } else if (role === 'petugas') {
        // [NOTE: SUPABASE] TABEL `data_petugas` — Simpan data baru ke tabel 'data_petugas'
        const { error } = await db.from('data_petugas').insert([
          { id_petugas: primaryKey, nama_petugas: nama, email_petugas: email, kontak_petugas: kontak, id_user: idUser }
        ]);
        profileError = error;
      }

      // Kompensasi Rollback jika tahap profil gagal
      if (profileError) {
        // [NOTE: SUPABASE] TABEL `data_user` — Hapus data di tabel 'data_user'
        await db.from('data_user').delete().eq('id_user', idUser);

        if (profileError.code === '23505' || profileError.message.includes('unique') || profileError.message.includes('primary')) {
          const idLabel = role === 'siswa' ? 'NISN' : role === 'guru' ? 'NIP' : 'ID Petugas';
          throw new Error(`${idLabel} "${primaryKey}" sudah ada di database.`);
        }
        throw new Error(profileError.message || 'Gagal menyimpan data profil.');
      }

      successCount++;
    } catch (err) {
      failedCount++;
      failureReasons.push(`Baris ${rowNum}: ${err.message}`);
      console.warn(`[ImportExcel] Gagal pada baris ${rowNum}:`, err.message);
    }

    updateProgress(i + 1);
  }

  if (btnCancel) btnCancel.disabled = false;
  if (btnCancelTop) btnCancelTop.disabled = false;

  if (successCount > 0) {
    if (textBtn) textBtn.textContent = 'Selesai';
    if (iconBtn) iconBtn.className = 'ph ph-check-circle text-base';
    const totalSkipped = skippedPre + failedCount;
    const toastMsg = totalSkipped > 0
      ? `Berhasil mengimpor ${successCount} data ${role} (${totalSkipped} baris duplikat/tidak valid dilewati).`
      : `Berhasil mengimpor ${successCount} data ${role}!`;
    showToast(toastMsg, failedCount > 0 ? 'warning' : 'success');
    if (failedCount > 0) {
      showImportError(`Sebagian data gagal disimpan ke server:\n${failureReasons.join('\n')}`);
    }
  } else {
    if (progressBox) progressBox.classList.add('hidden');
    if (btnConfirm) btnConfirm.disabled = false;
    if (textBtn) textBtn.textContent = 'Coba Lagi';
    if (iconBtn) iconBtn.className = 'ph ph-arrow-clockwise text-base';
    showToast('Gagal mengimpor data, periksa isi file.', 'error');
    showImportError(`Gagal mengimpor data, periksa isi file:\n${failureReasons.join('\n')}`, 'Gagal Menyimpan ke Supabase');
  }

  await loadData(state.activeTab, false);
  refreshAllBadges();
  loadKpiStats().catch(err => console.warn('[ImportExcel] Refresh KPI error:', err));

  if (successCount > 0) {
    setTimeout(() => {
      closeImportModal();
    }, 1200);
  }
}

// [NOTE: FUNGSI] setupImportExcelListeners — Pasang seluruh event listener untuk Modal Import Excel
/**
 * Pasang seluruh event listener untuk Modal Import Excel
 */
export function setupImportExcelListeners() {
  if (listenersInitialized) return;
  listenersInitialized = true;

  // Delegated event listener untuk tombol buka modal import di semua tab
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-open-import-modal');
    if (btn) {
      const role = btn.dataset.role || state.activeTab;
      openImportModal(role);
    }
  });

  const btnCancel = document.getElementById('btnCancelImportModal');
  const btnClose = document.getElementById('btnCloseImportModal');
  const modalEl = document.getElementById('modalImportExcel');
  const btnDownloadTemplate = document.getElementById('btnDownloadTemplateExcel');
  const dropZone = document.getElementById('importDropZone');
  const fileInput = document.getElementById('inputImportFile');
  const btnRemoveFile = document.getElementById('btnRemoveImportFile');
  const btnConfirm = document.getElementById('btnConfirmImportExcel');

  if (btnCancel) btnCancel.addEventListener('click', closeImportModal);
  if (btnClose) btnClose.addEventListener('click', closeImportModal);

  if (modalEl) {
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) closeImportModal();
    });
  }

  if (btnDownloadTemplate) {
    btnDownloadTemplate.addEventListener('click', () => {
      downloadTemplateExcel(selectedRole);
      showToast(`Mengunduh template Excel untuk data ${selectedRole}...`, 'info');
    });
  }

  // Drag and Drop Events
  if (dropZone && fileInput) {
    dropZone.addEventListener('click', (e) => {
      if (e.target !== fileInput) fileInput.click();
    });

    dropZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    fileInput.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('border-emerald-500', 'bg-emerald-50/40');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/40');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/40');
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFileSelected(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFileSelected(e.target.files[0]);
      }
    });
  }

  if (btnRemoveFile) {
    btnRemoveFile.addEventListener('click', resetImportState);
  }

  if (btnConfirm) {
    btnConfirm.addEventListener('click', executeImportBatch);
  }
}

// [NOTE: FUNGSI] initImportExcel — Inisialisasi Modul Import Excel
/**
 * Inisialisasi Modul Import Excel
 */
export function initImportExcel() {
  setupImportExcelListeners();
}

// Interoperabilitas global
if (typeof window !== 'undefined') {
  window.openImportModal = openImportModal;
  window.closeImportModal = closeImportModal;
  window.downloadTemplateExcel = downloadTemplateExcel;
  window.initImportExcel = initImportExcel;
}
