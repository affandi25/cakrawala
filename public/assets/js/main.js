// [NOTE: FILE] GLOBAL | Logika Halaman Utama Publik (Katalog Rak, Detail Buku, Pengumuman, Pencarian, Pra-Pinjam)
// [NOTE: CARI] #publik #landing #katalog #pengumuman #pencarian #prapinjam #modal #supabase
import { db } from './supabaseClient.js';
import { getCurrentUser } from './auth.js';

if (window.AOS) {
  AOS.init({ once: false, offset: 60 });
}

var bookData = {};
var rawBooks = [];
var rawCategories = [];
var activeBookId = null;

var modal = document.querySelector('#modal-buku');

// [NOTE: FUNGSI] escapeHtml — Sanitasi string untuk mencegah kerentanan XSS (OWASP A03)
/**
 * Sanitasi string untuk mencegah kerentanan XSS (OWASP A03)
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// [NOTE: FUNGSI] sanitizeUrl — Sanitasi URL untuk mencegah injection javascript: atau data: URI
/**
 * Sanitasi URL untuk mencegah injection javascript: atau data: URI
 */
function sanitizeUrl(url, fallback = '#') {
  if (!url || typeof url !== 'string') return fallback;
  const clean = url.trim();
  if (/^(?:https?:|\/|#|\.?\.\/|assets\/)/i.test(clean)) return clean;
  return fallback;
}

// ========================================================
// 1. MANAJEMEN MODAL & PRA-PINJAM
// ========================================================
// [NOTE: FUNGSI] showModal — Menjalankan proses showModal
function showModal() {
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.classList.add('overflow-hidden');
}

// [NOTE: FUNGSI] closeBookModal — Menutup modal detail buku atau modal konfirmasi pra-pinjam di halaman publik
function closeBookModal() {
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.body.classList.remove('overflow-hidden');
}

// [NOTE: FUNGSI] openDetailModal — Membuka modal informasi detail buku lengkap pada halaman utama publik
function openDetailModal(bukuId) {
  var book = bookData[bukuId];
  if (!book) return;
  activeBookId = bukuId;

  document.querySelector('#modalCover').src = book.cover;
  document.querySelector('#modalCover').alt = 'Cover ' + book.title;
  document.querySelector('#modalTitle').textContent = book.title;
  document.querySelector('#modalPublisher').textContent = 'Penerbit: ' + book.publisher;
  document.querySelector('#modalYear').textContent = 'Tahun: ' + book.year;
  document.querySelector('#modalCategory').textContent = 'Kategori: ' + book.category;
  document.querySelector('#modalLocation').textContent = book.location;
  document.querySelector('#modalDescription').textContent = book.description;
  document.querySelector('#modalStatus').textContent = book.status;
  document.querySelector('#modalStatus').className = book.available
    ? 'inline-flex rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-700'
    : 'inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-700';

  var borrowBtn = document.querySelector('#modalBorrowButton');
  borrowBtn.disabled = !book.available;
  borrowBtn.classList.toggle('opacity-50', !book.available);
  borrowBtn.classList.toggle('cursor-not-allowed', !book.available);

  showModal();
}

// [NOTE: FUNGSI] openPinjamModal — Membuka modal ajakan login / pra-pinjam saat pengunjung ingin meminjam buku
function openPinjamModal(bukuId) {
  var book = bookData[bukuId];
  if (!book || !book.available) return;
  activeBookId = bukuId;

  // Baca sesi terpusat (sessionStorage + localStorage) agar navigasi lintas tab
  // ke halaman katalog tidak dianggap logout.
  var user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html?buku_id=' + encodeURIComponent(bukuId);
    return;
  }

  // Jika sudah login, arahkan ke dashboard sesuai role. URL absolut dipakai agar
  // pengalihan tetap benar walau halaman katalog diakses dari sub-folder.
  var userRole = (user.role ? String(user.role) : 'siswa').trim().toLowerCase();

  if (userRole === 'petugas') {
    window.location.href = '/petugas/dashboard.html';
  } else if (userRole === 'admin') {
    window.location.href = '/admin/dashboard.html';
  } else {
    window.location.href = '/siswa-guru/dashboard.html?action=pinjam&buku_id=' + encodeURIComponent(bukuId);
  }
}

// [NOTE: FUNGSI] praPinjam — Mengarahkan pengunjung ke halaman login atau dashboard anggota dengan membawa ID buku
function praPinjam(bukuId) {
  openPinjamModal(bukuId);
}

// ========================================================
// 2. SUPABASE FETCH: PENGUMUMAN
// ========================================================
// [NOTE: FUNGSI] loadPengumuman — Menjalankan proses loadPengumuman
async function loadPengumuman() {
  var container = document.getElementById('announcementGrid');
  if (!container) return;

  try {
    // [NOTE: SUPABASE] TABEL `data_pengumuman` — Baca data dari tabel 'data_pengumuman'
    const { data, error } = await db
      .from('data_pengumuman')
      .select('*')
      .order('id_pengumuman', { ascending: true });

    if (error) throw error;

    container.innerHTML = data.map(function (item) {
      const safeGambar = sanitizeUrl(item.gambar_url, 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=600&q=80');
      const safeJudul = escapeHtml(item.judul);
      const safeKategori = escapeHtml(item.kategori);
      const safeTanggal = escapeHtml(item.tanggal_event);
      const safeLink = sanitizeUrl(item.link_detail, '#');

      return `
        <article data-aos="fade-up" class="announcement-card group relative flex-shrink-0 w-[380px] sm:w-[480px] h-[220px] snap-start flex">
          <!-- Sisi Poster -->
          <div class="relative w-40 sm:w-48 h-full flex-shrink-0 overflow-hidden bg-slate-900">
            <img 
              src="${safeGambar}" 
              alt="Poster ${safeJudul}" 
              class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=600&q=80';"
            />
            <div class="absolute top-3 left-3 pointer-events-none">
              <span class="inline-block rounded-full bg-slate-900/70 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white border border-white/20 shadow-sm">
                ${safeKategori}
              </span>
            </div>
          </div>

          <!-- Sisi Konten -->
          <div class="announcement-content flex-1 p-5 flex flex-col justify-between">
            <div>
              <p class="announcement-badge-type text-[11px] font-bold uppercase tracking-wider">Pengumuman Resmi</p>
              <h3 class="announcement-title mt-1 text-base sm:text-lg font-bold line-clamp-2 leading-snug">
                ${safeJudul}
              </h3>
              <div class="announcement-date mt-2.5 flex items-center gap-1.5 text-xs font-semibold">
                <i class="ph ph-calendar-blank text-sm"></i>
                <span>${safeTanggal}</span>
              </div>
            </div>

            <div class="announcement-divider pt-2 border-t flex items-center justify-between">
              <a 
                ${safeLink && safeLink !== '#' ? `href="${safeLink}" target="_blank" rel="noopener noreferrer"` : 'href="javascript:void(0)" onclick="return false;"'}
                class="announcement-action-link inline-flex items-center gap-1.5 text-xs font-bold"
              >
                <span>Buka Informasi</span>
                <i class="ph ph-arrow-right text-sm transition-transform group-hover:translate-x-1"></i>
              </a>
              <span class="announcement-icon-box rounded-full p-1.5">
                <i class="ph ph-megaphone-simple text-sm"></i>
              </span>
            </div>
          </div>
        </article>
      `;
    }).join('');

    if (window.AOS) AOS.refresh();
  } catch (err) {
    console.error('Error memuat pengumuman Supabase:', err);
  }
}

// [NOTE: FUNGSI] scrollAnnouncement — Menggeser daftar kartu pengumuman secara horizontal ke kiri/kanan
function scrollAnnouncement(direction) {
  var container = document.getElementById('announcementGrid');
  if (!container) return;
  var scrollAmount = 450;
  container.scrollBy({
    left: direction === 'left' ? -scrollAmount : scrollAmount,
    behavior: 'smooth'
  });
}

// ========================================================
// 3. TEMPLATE KARTU BUKU HORIZONTAL MODERN (SESUAI GAMBAR)
// ========================================================
// [NOTE: FUNGSI] createBookHorizontalCard — Menjalankan proses createBookHorizontalCard
function createBookHorizontalCard(buku) {
  var isTersedia = buku.status === 'Tersedia' && parseInt(buku.stok) > 0;
  var safeId = escapeHtml(buku.id_buku);
  var safeCover = sanitizeUrl(buku.cover_url, '');
  var safeJudul = escapeHtml(buku.judul_buku);
  var safePenulis = escapeHtml(buku.penulis);
  var safeStok = escapeHtml(buku.stok);

  return `
    <div class="book-horizontal-card flex-none w-[240px] sm:w-[270px] snap-start" data-book-id="${safeId}" onclick="openDetailModal(this.dataset.bookId)">
      <!-- Cover Buku -->
      <div class="cover-box">
        <img 
          src="${safeCover}" 
          alt="${safeJudul}" 
          class="h-full w-full object-cover"
          onerror="this.onerror=null;this.src='https://placehold.co/300x450/000C4F/FFFFFF?text=No+Cover';"
          loading="lazy"
        />
      </div>

      <!-- Keterangan Samping -->
      <div class="flex flex-1 flex-col justify-center min-w-0 pr-1">
        <h4 class="text-sm font-extrabold text-navy leading-snug line-clamp-2 hover:underline">
          ${safeJudul}
        </h4>
        <p class="mt-1 text-xs text-slate-500 line-clamp-1">
          ${safePenulis}
        </p>
        <p class="mt-1 text-xs text-slate-500 line-clamp-1">
          Stok: ${safeStok}
        </p>

        <div class="mt-2.5">
          <span class="inline-flex items-center gap-1 rounded-full ${isTersedia ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'} px-2.5 py-0.5 text-[10px] font-bold shadow-xs">
            <i class="ph-fill ${isTersedia ? 'ph-bookmark-simple' : 'ph-clock'} text-[11px]"></i>
            ${isTersedia ? 'Tersedia' : 'Dipinjam'}
          </span>
        </div>
      </div>
    </div>
  `;
}

// [NOTE: FUNGSI] scrollRow — Menggeser barisan rak buku secara horizontal ke kiri/kanan
function scrollRow(elementId, direction) {
  var container = document.getElementById(elementId);
  if (!container) return;
  var distance = 300;
  container.scrollBy({
    left: direction === 'left' ? -distance : distance,
    behavior: 'smooth'
  });
}

// [NOTE: FUNGSI] filterByCategory — Menyaring tampilan rak katalog publik berdasarkan kategori yang dipilih
function filterByCategory(namaKategori) {
  var catalogSearch = document.getElementById('catalogSearch');
  if (catalogSearch) {
    catalogSearch.value = namaKategori;
    catalogSearch.dispatchEvent(new Event('input'));
    document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth' });
  }
}

// ========================================================
// 4. SUPABASE FETCH: KATALOG BUKU & RENDERING KATEGORI
// ========================================================
// [NOTE: FUNGSI] loadKatalog — Menjalankan proses loadKatalog
async function loadKatalog() {
  try {
    // [NOTE: SUPABASE] TABEL `data_kategori` — Baca data dari tabel 'data_kategori'
    const { data: categories } = await db
      .from('data_kategori')
      .select('*')
      .order('id_kategori', { ascending: true });
    rawCategories = categories || [];

    // [NOTE: SUPABASE] TABEL `data_buku` — Baca data dari tabel 'data_buku'
    const { data: books, error } = await db
      .from('data_buku')
      .select('*, data_kategori(nama_kategori)')
      .order('judul_buku', { ascending: true });

    if (error) throw error;
    rawBooks = books || [];

    // Perbarui Statistik Header
    var totalBuku = rawBooks.length;
    var totalTersedia = rawBooks.filter(function (b) {
      return b.status === 'Tersedia' && parseInt(b.stok) > 0;
    }).length;
    var totalKat = rawCategories.length;

    var statKoleksiEl = document.getElementById('statTotalKoleksi');
    var statTersediaEl = document.getElementById('statTersedia');
    var statKategoriEl = document.getElementById('statKategori');

    if (statKoleksiEl) statKoleksiEl.textContent = totalBuku;
    if (statTersediaEl) statTersediaEl.textContent = totalTersedia;
    if (statKategoriEl) statKategoriEl.textContent = totalKat;

    bookData = {};
    rawBooks.forEach(function (buku) {
      var isTersedia = buku.status === 'Tersedia' && parseInt(buku.stok) > 0;
      var kategoriNama = buku.data_kategori ? buku.data_kategori.nama_kategori : 'Umum';

      bookData[buku.id_buku] = {
        title: buku.judul_buku,
        cover: buku.cover_url || 'https://placehold.co/300x450/000C4F/FFFFFF?text=No+Cover',
        publisher: buku.penerbit,
        year: buku.tahun_terbit,
        category: kategoriNama,
        description: buku.keterangan || 'Tidak ada deskripsi tambahan.',
        location: buku.keterangan || 'Lokasi Belum Diset',
        status: '● ' + buku.status,
        available: isTersedia
      };
    });

    renderShelfView();
    initSearchEvents();
  } catch (err) {
    console.error('Error memuat katalog Supabase:', err);
  }
}

// [NOTE: FUNGSI] renderShelfView — Merender daftar koleksi buku ke dalam tampilan rak per kategori di halaman publik
function renderShelfView() {
  var shelfContainer = document.getElementById('shelfContainer');
  var searchResultsGrid = document.getElementById('searchResultsGrid');
  var emptyState = document.getElementById('emptyState');
  var searchStatus = document.getElementById('search-status');

  if (!shelfContainer) return;

  if (searchStatus) searchStatus.classList.add('hidden');
  if (searchResultsGrid) searchResultsGrid.classList.add('hidden');
  shelfContainer.classList.remove('hidden');
  shelfContainer.innerHTML = '';

  if (rawBooks.length === 0) {
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  }
  if (emptyState) emptyState.classList.add('hidden');

  rawCategories.forEach(function (cat) {
    var booksInCat = rawBooks.filter(function (b) {
      return b.id_kategori === cat.id_kategori;
    });

    if (booksInCat.length === 0) return;

    var rowId = 'row-' + cat.id_kategori;
    var safeCatName = escapeHtml(cat.nama_kategori);
    var rowCard = document.createElement('div');
    rowCard.className = 'catalog-row-card p-5';
    rowCard.setAttribute('data-aos', 'fade-up');
    rowCard.innerHTML = `
      <!-- Header Baris Kategori -->
      <div class="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
        <div class="flex items-center gap-2.5">
          <div class="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-navy font-bold">
            <i class="ph-fill ph-book-open text-base"></i>
          </div>
          <h3 class="text-base font-extrabold text-navy tracking-tight">${safeCatName}</h3>
          <span class="text-xs text-slate-400 font-medium">(${booksInCat.length} koleksi)</span>
        </div>

        <div class="flex items-center gap-3">
          <!-- Tombol Navigasi Geser -->
          <div class="flex items-center gap-1.5">
            <button type="button" data-row-id="${rowId}" onclick="scrollRow(this.dataset.rowId, 'left')" class="cat-nav-btn text-xs active:scale-95" aria-label="Geser kiri">
              <i class="ph ph-caret-left font-bold"></i>
            </button>
            <button type="button" data-row-id="${rowId}" onclick="scrollRow(this.dataset.rowId, 'right')" class="cat-nav-btn text-xs active:scale-95" aria-label="Geser kanan">
              <i class="ph ph-caret-right font-bold"></i>
            </button>
          </div>

          <!-- Tautan Lihat Semua -->
          <button type="button" data-category-name="${safeCatName}" onclick="filterByCategory(this.dataset.categoryName)" class="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-navy hover:text-blue-700 transition">
            <span>Lihat semua</span>
            <i class="ph ph-arrow-right text-xs font-bold"></i>
          </button>
        </div>
      </div>

      <!-- Deretan Kartu Buku Horizontal -->
      <div id="${rowId}" class="flex gap-4 overflow-x-auto pb-1 pt-1 scroll-smooth snap-x snap-mandatory no-scrollbar">
        ${booksInCat.map(function (b) { return createBookHorizontalCard(b); }).join('')}
      </div>
    `;

    shelfContainer.appendChild(rowCard);
  });

  if (window.AOS) AOS.refresh();
}

// ========================================================
// 5. SEARCH & FILTERING (TOGGLE KATEGORI VS GRID HASIL)
// ========================================================
// [NOTE: FUNGSI] initSearchEvents — Menjalankan proses initSearchEvents
function initSearchEvents() {
  var heroSearch = document.getElementById('searchInput');
  var catalogSearch = document.getElementById('catalogSearch');
  var shelfContainer = document.getElementById('shelfContainer');
  var searchResultsGrid = document.getElementById('searchResultsGrid');
  var emptyState = document.getElementById('emptyState');
  var searchStatus = document.getElementById('search-status');
  var searchStatusText = document.getElementById('search-status-text');
  var resetSearchBtn = document.getElementById('reset-search');

  function executeSearch(query) {
    var term = (query || '').toLowerCase().trim();

    if (!term) {
      renderShelfView();
      return;
    }

    var filtered = rawBooks.filter(function (buku) {
      var titleMatch = (buku.judul_buku || '').toLowerCase().indexOf(term) !== -1;
      var authorMatch = (buku.penulis || '').toLowerCase().indexOf(term) !== -1;
      var catMatch = (buku.data_kategori?.nama_kategori || '').toLowerCase().indexOf(term) !== -1;
      var locMatch = (buku.keterangan || '').toLowerCase().indexOf(term) !== -1;
      return titleMatch || authorMatch || catMatch || locMatch;
    });

    if (shelfContainer) shelfContainer.classList.add('hidden');
    if (searchStatus) {
      searchStatus.classList.remove('hidden');
      searchStatus.classList.add('flex');
    }
    if (searchStatusText) {
      searchStatusText.textContent = 'Menampilkan ' + filtered.length + ' buku untuk: "' + query.trim() + '"';
    }

    if (filtered.length === 0) {
      if (searchResultsGrid) searchResultsGrid.classList.add('hidden');
      if (emptyState) {
        emptyState.classList.remove('hidden');
        emptyState.textContent = 'Buku tidak ditemukan. Coba gunakan kata kunci lain.';
      }
    } else {
      if (emptyState) emptyState.classList.add('hidden');
      if (searchResultsGrid) {
        searchResultsGrid.classList.remove('hidden');
        searchResultsGrid.innerHTML = filtered.map(function (b) { return createBookHorizontalCard(b); }).join('');
      }
    }
  }

  var clearSearchBtn = document.getElementById('btnClearCatalogSearch');

  function updateClearBtnVisibility(val) {
    if (!clearSearchBtn) return;
    if (val && val.trim().length > 0) {
      clearSearchBtn.classList.remove('hidden');
      clearSearchBtn.classList.add('flex');
    } else {
      clearSearchBtn.classList.add('hidden');
      clearSearchBtn.classList.remove('flex');
    }
  }

  function syncSearchInput(val) {
    if (heroSearch && heroSearch.value !== val) heroSearch.value = val;
    if (catalogSearch && catalogSearch.value !== val) catalogSearch.value = val;
    updateClearBtnVisibility(val);
    executeSearch(val);
  }

  if (catalogSearch) {
    catalogSearch.addEventListener('input', function (e) {
      syncSearchInput(e.target.value);
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', function () {
      syncSearchInput('');
      if (catalogSearch) catalogSearch.focus();
    });
  }

  if (heroSearch) {
    heroSearch.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        syncSearchInput(heroSearch.value);
        document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth' });
      }
    });
    heroSearch.addEventListener('input', function (e) {
      syncSearchInput(e.target.value);
    });
  }

  if (resetSearchBtn) {
    resetSearchBtn.addEventListener('click', function () {
      syncSearchInput('');
    });
  }
}

// ========================================================
// 6. EVENT LISTENER GLOBAL
// ========================================================
document.addEventListener('DOMContentLoaded', function () {
  loadPengumuman();
  loadKatalog();

  document.querySelector('#closeModal')?.addEventListener('click', closeBookModal);
  document.querySelector('#modalBorrowButton')?.addEventListener('click', function () {
    openPinjamModal(activeBookId);
  });

  modal?.addEventListener('click', function (event) {
    if (event.target === modal) closeBookModal();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !modal?.classList.contains('hidden')) {
      closeBookModal();
    }
  });

  // Inisialisasi Fitur Interaktif Responsif (Mobile Nav & Back to Top)
  initResponsiveInteractiveUI();
});

// [NOTE: FUNGSI] handleNavbarScroll — Mengubah tampilan bayangan/latar navbar publik saat halaman di-scroll
function handleNavbarScroll() {
  var navbar = document.getElementById('mainNavbar');
  var pengumumanSection = document.getElementById('pengumuman');
  if (!navbar) return;

  if (pengumumanSection) {
    var rect = pengumumanSection.getBoundingClientRect();
    if (rect.top <= 70) {
      navbar.classList.add('navbar-scrolled');
    } else {
      navbar.classList.remove('navbar-scrolled');
    }
  } else {
    if (window.scrollY > 300) {
      navbar.classList.add('navbar-scrolled');
    } else {
      navbar.classList.remove('navbar-scrolled');
    }
  }
}

// [NOTE: FUNGSI] initResponsiveInteractiveUI — Menginisialisasi tombol menu mobile dan interaksi responsif halaman publik
function initResponsiveInteractiveUI() {
  // 1. Mobile Menu Toggle & Dropdown Drawer
  var btnToggleNavMenu = document.getElementById('btnToggleNavMenu');
  var mobileNavMenu = document.getElementById('mobileNavMenu');
  var iconNavMenu = document.getElementById('iconNavMenu');

  if (btnToggleNavMenu && mobileNavMenu) {
    btnToggleNavMenu.addEventListener('click', function (e) {
      e.stopPropagation();
      var isClosed = mobileNavMenu.classList.contains('hidden');
      if (isClosed) {
        mobileNavMenu.classList.remove('hidden');
        if (iconNavMenu) iconNavMenu.className = 'ph ph-x text-xl';
      } else {
        mobileNavMenu.classList.add('hidden');
        if (iconNavMenu) iconNavMenu.className = 'ph ph-list text-xl';
      }
    });

    document.addEventListener('click', function (e) {
      if (!mobileNavMenu.contains(e.target) && !btnToggleNavMenu.contains(e.target)) {
        mobileNavMenu.classList.add('hidden');
        if (iconNavMenu) iconNavMenu.className = 'ph ph-list text-xl';
      }
    });

    var mobileLinks = mobileNavMenu.querySelectorAll('.mobile-nav-link');
    mobileLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        mobileNavMenu.classList.add('hidden');
        if (iconNavMenu) iconNavMenu.className = 'ph ph-list text-xl';
      });
    });
  }
}

window.addEventListener('scroll', handleNavbarScroll, { passive: true });
window.addEventListener('DOMContentLoaded', handleNavbarScroll);

// Window bindings agar bisa dipanggil dari HTML onclick
window.scrollAnnouncement = scrollAnnouncement;
window.scrollRow = scrollRow;
window.filterByCategory = filterByCategory;
window.openPinjamModal = openPinjamModal;
window.openDetailModal = openDetailModal;
window.praPinjam = praPinjam;
window.closeBookModal = closeBookModal;